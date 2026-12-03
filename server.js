
const express = require("express")
const http = require("http")
const path = require("path")
const { Server } = require("socket.io")
const { spawn } = require("child_process")

const app = express()
const server = http.createServer(app)
const io = new Server(server)

app.use(express.static(__dirname))

const games = {
    "Tic-Tac-Toe": "tic_tac_toe.py",
    "Dice-Race": "dice_race.py",
    "The-Tournamnet": "The_tournamnet.py",
    "Guess_the_word": "guess_the_word.py",
    "Guess_the_number": "guess_the_number.py"
}

const players = new Map()

function updatePlayers() {
    for (const socket of io.sockets.sockets.values()) {
        const others = [...players.entries()]
            .filter(([id]) => id !== socket.id)
            .map(([, name]) => name)

        socket.emit("users", others)
    }
}

io.on("connection", socket => {

    socket.on("join", name => {
        if (socket.username) return
        if (typeof name !== "string") return

        name = name.trim().slice(0, 20)

        if (!name) return

        if ([...players.values()].some(
            player => player.toLowerCase() === name.toLowerCase()
        )) {
            socket.emit("join-error", "Username already taken.")
            return
        }

        if (players.size >= 5) {
            socket.emit("join-error", "The squad is full.")
            return
        }

        socket.username = name
        players.set(socket.id, name)

        updatePlayers()

        io.emit("msg", {
            name: "SYSTEM",
            text: name + " joined the squad."
        })
    })

    socket.on("msg", text => {
        if (!socket.username || typeof text !== "string") return

        text = text.trim().slice(0, 500)
        if (!text) return

        if (text.startsWith("/")) {
            const space = text.indexOf(" ")
            if (space < 2) return

            const targetName = text.slice(1, space).toLowerCase()
            const message = text.slice(space + 1).trim()

            const target = [...io.sockets.sockets.values()].find(
                player => player.username &&
                    player.username.toLowerCase() === targetName
            )

            if (!target || !message) {
                socket.emit("msg", {
                    name: "SYSTEM",
                    text: "Player not found."
                })
                return
            }

            const data = {
                name: socket.username,
                text: message,
                private: true
            }

            target.emit("msg", data)
            socket.emit("msg", data)
            return
        }

        io.emit("msg", {
            name: socket.username,
            text
        })
    })

    socket.on("play-game", game => {
        if (!socket.username || typeof game !== "string") return

        const file = games[game]
        if (!file) return

        if (socket.gameProcess) {
            socket.gameProcess.kill()
            socket.gameProcess = null
        }

        const python = process.env.PYTHON ||
            (process.platform === "win32" ? "python" : "python3")

        const gamePath = path.join(__dirname, "games", file)

        const py = spawn(python, ["-u", gamePath], {
            cwd: __dirname,
            stdio: ["pipe", "pipe", "pipe"]
        })

        socket.gameProcess = py
        socket.emit("game-started", game)

        py.stdout.on("data", data => {
            socket.emit("game-output", data.toString())
        })

        py.stderr.on("data", data => {
            socket.emit("game-output", data.toString())
        })

        py.on("error", () => {
            socket.emit("game-output", "\nCould not start Python. Check that Python is installed.")
            socket.emit("game-ended")
            socket.gameProcess = null
        })

        py.on("close", () => {
            socket.emit("game-output", "\nGame ended.")
            socket.emit("game-ended")

            if (socket.gameProcess === py) {
                socket.gameProcess = null
            }
        })
    })

    socket.on("game-input", text => {
        if (typeof text !== "string") return
        if (!socket.gameProcess || !socket.gameProcess.stdin) return
        if (text.length > 200) return

        socket.gameProcess.stdin.write(text + "\n")
    })

    socket.on("disconnect", () => {
        if (socket.username) {
            players.delete(socket.id)

            io.emit("msg", {
                name: "SYSTEM",
                text: socket.username + " left the squad."
            })

            updatePlayers()
        }

        if (socket.gameProcess) {
            socket.gameProcess.kill()
        }
    })
})

const PORT = process.env.PORT || 3000

server.listen(PORT, "0.0.0.0", () => {
    console.log("Matrix Play running on port " + PORT)
})
