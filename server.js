
const express = require("express")
const http = require("http")
const path = require("path")
const { Server } = require("socket.io")
const { spawn } = require("child_process")

const app = express()
const server = http.createServer(app)
const io = new Server(server, { path: "/api/socket-io/socket.io" })

app.use(express.static(__dirname))

const games = {
    "Tic-Tac-Toe": "tic_tac_toe.py",
    "Dice-Race": "dice_race.py",
    "The-Tournamnet": "The_tournamnet.py",
    "Guess_the_word": "guess_the_word.py",
    "Guess_the_number": "guess_the_number.py"
}

const GLOBAL_ROOM = "GLOBAL"

const rooms = new Map()

rooms.set(GLOBAL_ROOM, {
    code: GLOBAL_ROOM,
    players: new Map()
})

function createRoomCode() {

    let code

    do {
        code = "MATRIX-" + Math.floor(1000 + Math.random() * 9000)
    } while (rooms.has(code))

    return code
}
function updatePlayers() {

    for (const socket of io.sockets.sockets.values()) {

        if (!socket.username) continue;

        const room = rooms.get(socket.roomCode);

        if (!room) {
            socket.emit("users", []);
            continue;
        }

        const others = [...room.players.entries()]
            .filter(([id]) => id !== socket.id)
            .map(([, name]) => name);

        socket.emit("users", others);
    }
}

function sendRoomMessage(roomCode, data) {

    if (!rooms.has(roomCode)) return

    io.to(roomCode).emit("msg", data)
}


function removePlayerFromRoom(socket) {

    const room = rooms.get(socket.roomCode)

    if (!room) {
        socket.roomCode = null;
        return;
    }

    room.players.delete(socket.id);

    socket.leave(socket.roomCode);

    sendRoomMessage(socket.roomCode, {
        name: "SYSTEM",
        text: socket.username + " left the squad."
    });

    if (room.code !== GLOBAL_ROOM && room.players.size === 0) {
        rooms.delete(room.code);
    }

    socket.roomCode = null;

    updatePlayers();
}


function movePlayerToRoom(socket, roomCode) {

    const newRoom = rooms.get(roomCode);

    if (!newRoom) return false;

    if (socket.roomCode === roomCode) return true;

    if (newRoom.players.size >= 5) return false;

    removePlayerFromRoom(socket);

    socket.roomCode = roomCode;

    socket.join(roomCode);

    newRoom.players.set(socket.id, socket.username);

    sendRoomMessage(roomCode, {
        name: "SYSTEM",
        text: socket.username + " joined the squad."
    });

    updatePlayers();

    return true;
}


io.on("connection", socket => {

    socket.on("join", name => {

        if (socket.username) return;
        if (typeof name !== "string") return;

        name = name.trim().slice(0, 20);

        if (!name) return;

        const allPlayers = [...io.sockets.sockets.values()]
            .filter(player => player.username)
            .map(player => player.username);

        if (allPlayers.some(
            player => player.toLowerCase() === name.toLowerCase()
        )) {
            socket.emit("join-error", "Username already taken.");
            return;
        }

        socket.username = name;

        const room = rooms.get(GLOBAL_ROOM);

        if (room.players.size < 5) {

            movePlayerToRoom(socket, GLOBAL_ROOM);

        } else {

            socket.emit("msg", {
                name: "SYSTEM",
                text: "Global lobby is full. Use /room create or /room join ROOMCODE."
            });

            socket.emit("users", []);
        }
    });

    socket.on("msg", text => {

        if (!socket.username || typeof text !== "string") return;

        text = text.trim().slice(0, 500);
        if (!text) return;

        if (text.toLowerCase() === "/room leave") {

            const globalRoom = rooms.get(GLOBAL_ROOM);

            if (socket.roomCode === GLOBAL_ROOM) {
                socket.emit("msg", {
                    name: "SYSTEM",
                    text: "You are already in the global lobby."
                });
                return;
            }

            if (globalRoom.players.size >= 5) {
                socket.emit("msg", {
                    name: "SYSTEM",
                    text: "Global lobby is full. You cannot leave this room yet."
                });
                return;
            }

            movePlayerToRoom(socket, GLOBAL_ROOM);
            return;
        }

        if (text.toLowerCase() === "/room create") {

            const code = createRoomCode();

            rooms.set(code, {
                code: code,
                players: new Map()
            });

            if (movePlayerToRoom(socket, code)) {

                socket.emit("msg", {
                    name: "SYSTEM",
                    text: "Room created! Your room code is " + code
                });
            }

            return;
        }

        if (text.toLowerCase().startsWith("/room join ")) {

            const code = text.split(/\s+/)[2]?.toUpperCase();

            if (!code || code === GLOBAL_ROOM || !rooms.has(code)) {
                socket.emit("msg", {
                    name: "SYSTEM",
                    text: "Room not found. Check the room code."
                });
                return;
            }

            const room = rooms.get(code);

            if (room.players.size >= 5) {
                socket.emit("msg", {
                    name: "SYSTEM",
                    text: "This room is full."
                });
                return;
            }

            if (socket.roomCode === code) {
                socket.emit("msg", {
                    name: "SYSTEM",
                    text: "You are already in this room."
                });
                return;
            }

            movePlayerToRoom(socket, code);
            return;
        }
        if (text.toLowerCase() === "/room info") {

    const room = rooms.get(socket.roomCode);

    if (!room) {
        socket.emit("msg", {
            name: "SYSTEM",
            text: "You are not currently in a room."
        });
        return;
    }

    socket.emit("msg", {
        name: "SYSTEM",
        text: "Room: " + room.code + " | Players: " + room.players.size + "/5"
    });

    return;
}

        if (text.toLowerCase().startsWith("/room")) {

            socket.emit("msg", {
                name: "SYSTEM",
                text: "Use /room create, /room join ROOMCODE, /room leave or /room info"
            });
            return;
        }

        if (!socket.roomCode) {
            socket.emit("msg", {
                name: "SYSTEM",
                text: "Join or create a room before sending messages."
            });
            return;
        }

        if (text.startsWith("/")) {

            const space = text.indexOf(" ");
            if (space < 2) return;

            const targetName = text.slice(1, space).toLowerCase();
            const message = text.slice(space + 1).trim();

            const target = [...io.sockets.sockets.values()].find(
                player => player.username &&
                    player.roomCode === socket.roomCode &&
                    player.username.toLowerCase() === targetName
            );

            if (!target || !message) {
                socket.emit("msg", {
                    name: "SYSTEM",
                    text: "Player not found."
                });
                return;
            }

            const data = {
                name: socket.username,
                text: message,
                private: true
            };

            target.emit("msg", data);
            socket.emit("msg", data);
            return;
        }

        io.to(socket.roomCode).emit("msg", {
            name: socket.username,
            text
        });
    });

    socket.on("play-game", game => {

        if (!socket.username || typeof game !== "string") return;

        const file = games[game];
        if (!file) return;

        if (socket.gameProcess) {
            socket.gameProcess.kill();
            socket.gameProcess = null;
        }

        const python = process.env.PYTHON ||
            (process.platform === "win32" ? "python" : "python3");

        const gamePath = path.join(__dirname, "games", file);

        const py = spawn(python, ["-u", gamePath], {
            cwd: __dirname,
            stdio: ["pipe", "pipe", "pipe"]
        });

        socket.gameProcess = py;
        socket.emit("game-started", game);

        py.stdout.on("data", data => {
            socket.emit("game-output", data.toString());
        });

        py.stderr.on("data", data => {
            socket.emit("game-output", data.toString());
        });

        py.on("error", () => {
            socket.emit("game-output", "\nCould not start Python. Check that Python is installed.");
            socket.emit("game-ended");
            socket.gameProcess = null;
        });

        py.on("close", () => {
            socket.emit("game-output", "\nGame ended.");
            socket.emit("game-ended");

            if (socket.gameProcess === py) {
                socket.gameProcess = null;
            }
        });
    });

    socket.on("game-input", text => {

        if (typeof text !== "string") return;
        if (!socket.gameProcess || !socket.gameProcess.stdin) return;
        if (text.length > 200) return;

        socket.gameProcess.stdin.write(text + "\n");
    });

    socket.on("stop-game", () => {

        if (socket.gameProcess) {
            socket.gameProcess.kill();
            socket.gameProcess = null;
        }
    });

    socket.on("disconnect", () => {

        if (socket.username) {
            removePlayerFromRoom(socket);
        }

        if (socket.gameProcess) {
            socket.gameProcess.kill();
        }
    });
});

const PORT = process.env.PORT || 3000;

if (require.main === module) {
        server.listen(PORT, "0.0.0.0", () => {
                    console.log("Matrix Play running on port " + PORT);
        });
}

module.exports = server
