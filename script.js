
const PUBLISH_KEY = "pub-c-ccba8ff1-0b20-4eb6-b515-d32ef482218a";
const SUBSCRIBE_KEY = "sub-c-616010cc-d858-479b-86b8-0b7db5a1cb46";

const CHANNEL = "matrix-play-lobby";

const username = prompt("Enter your squad username:")?.trim();

if (!username) {
    alert("A username is required.");
} else {
    startMatrix();
}


function startMatrix() {

    const pubnub = new PubNub({
        publishKey: PUBLISH_KEY,
        subscribeKey: SUBSCRIBE_KEY,
        userId: username
    });

    const socket = io();

    const input = document.querySelector(".command-inner input");
    const monitors = document.querySelectorAll(".monitor");

    if (!input || monitors.length < 5) {
        console.error("Matrix interface elements not found.");
        return;
    }

    const onlinePlayers = new Set([username]);


    function showMessage(text) {

        const chat = monitors[2].querySelector(".chat");

        if (!chat) return;

        const line = document.createElement("div");
        line.textContent = text;

        chat.appendChild(line);
        chat.scrollTop = chat.scrollHeight;
    }


    function updatePlayers() {

        const others = [...onlinePlayers].filter(
            player => player !== username
        );

        const positions = [0, 1, 3, 4];

        positions.forEach((position, index) => {

            const monitor = monitors[position];

            const status = monitor.querySelector(".status");
            const profile = monitor.querySelector(".profile");
            const chat = monitor.querySelector(".chat");

            const player = others[index];

            if (!status || !profile || !chat) return;

            status.textContent = player
                ? player + " - ONLINE"
                : "EMPTY SLOT";

            profile.textContent = player
                ? player.slice(0, 4).toUpperCase()
                : "(--)";

            chat.textContent = player
                ? "PLAYER CONNECTED\nWaiting for activity..."
                : "Waiting for player...";
        });
    }


    function makeGameWindow() {

        if (document.querySelector("#game-window")) return;

        const style = document.createElement("style");

        style.textContent = `
            #game-window {
                position: fixed;
                inset: 0;
                z-index: 9999;
                background: rgba(0, 0, 0, 0.92);
                display: flex;
                align-items: center;
                justify-content: center;
                font-family: monospace;
            }

            #game-box {
                width: 90%;
                max-width: 650px;
                background: #050505;
                border: 2px solid #00ff41;
                padding: 20px;
                color: #00ff41;
                box-shadow: 0 0 25px #00ff4155;
            }

            #game-output {
                min-height: 250px;
                max-height: 55vh;
                overflow-y: auto;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
                font-size: 15px;
                line-height: 1.6;
            }

            #game-input {
                width: 100%;
                margin-top: 15px;
                padding: 12px;
                background: #000;
                color: #00ff41;
                border: 1px solid #00ff41;
                outline: none;
                font-family: monospace;
            }

            #game-close {
                float: right;
                background: transparent;
                color: #00ff41;
                border: 1px solid #00ff41;
                padding: 6px 12px;
                cursor: pointer;
            }
        `;

        document.head.appendChild(style);

        const windowBox = document.createElement("div");

        windowBox.id = "game-window";

        windowBox.innerHTML = `
            <div id="game-box">
                <button id="game-close">CLOSE X</button>
                <h2 id="game-name">MATRIX GAME</h2>
                <hr>
                <pre id="game-output">Starting game...</pre>
                <input id="game-input" placeholder="Enter your move and press Enter">
            </div>
        `;

        document.body.appendChild(windowBox);

        document.querySelector("#game-close").addEventListener("click", () => {
            socket.emit("stop-game");
            windowBox.remove();
        });

        const gameInput = document.querySelector("#game-input");

        gameInput.addEventListener("keydown", event => {

            if (event.key !== "Enter") return;

            const value = gameInput.value.trim();

            if (!value) return;

            socket.emit("game-input", value);

            gameInput.value = "";
        });
    }


    socket.on("connect", () => {
        socket.emit("join", username);
    });


    socket.on("join-error", message => {
        alert(message);
    });


    socket.on("game-output", text => {

        const output = document.querySelector("#game-output");

        if (!output) return;

        output.textContent += text;
        output.scrollTop = output.scrollHeight;
    });


    socket.on("game-ended", () => {

        const gameInput = document.querySelector("#game-input");

        if (gameInput) {
            gameInput.disabled = true;
            gameInput.placeholder = "Game ended";
        }
    });


    socket.on("game-started", title => {

        const name = document.querySelector("#game-name");
        const output = document.querySelector("#game-output");

        if (name) name.textContent = title;
        if (output) output.textContent = "";
    });


    pubnub.addListener({

        message: event => {

            const message = event.message;

            if (!message || !message.sender || !message.text) return;
            if (message.type !== "chat") return;

            showMessage(message.sender + ": " + message.text);
        },


        presence: event => {

            if (event.action === "join") {
                onlinePlayers.add(event.uuid);
                showMessage("SYSTEM: " + event.uuid + " joined the squad.");
            }

            if (event.action === "leave" || event.action === "timeout") {
                onlinePlayers.delete(event.uuid);
                showMessage("SYSTEM: " + event.uuid + " left the squad.");
            }

            updatePlayers();
        },


        status: event => {

            if (event.category === "PNConnectedCategory") {
                showMessage("SYSTEM: Connected to the squad.");
            }

            if (event.category === "PNNetworkDownCategory") {
                showMessage("SYSTEM: Connection lost.");
            }
        }
    });


    pubnub.subscribe({
        channels: [CHANNEL],
        withPresence: true
    });


    pubnub.hereNow({
        channels: [CHANNEL],
        includeUUIDs: true
    }).then(response => {

        const occupants = response.channels[CHANNEL]?.occupants || [];

        occupants.forEach(player => {
            onlinePlayers.add(player.uuid);
        });

        updatePlayers();

    }).catch(console.error);


    updatePlayers();


    input.addEventListener("keydown", async event => {

        if (event.key !== "Enter") return;

        const text = input.value.trim();

        if (!text) return;

        try {

            await pubnub.publish({
                channel: CHANNEL,
                message: {
                    type: "chat",
                    sender: username,
                    text: text
                }
            });

            input.value = "";

        } catch (error) {

            console.error(error);
            showMessage("SYSTEM: Message failed.");
        }
    });


    document.querySelectorAll(".game-btn").forEach(button => {

        button.addEventListener("click", () => {

            const title = button.querySelector(".game-title")?.textContent;

            if (!title) return;

            makeGameWindow();

            socket.emit("play-game", title);
        });
    });
}