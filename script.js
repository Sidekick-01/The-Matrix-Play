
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

            showMessage("SYSTEM: " + username + " selected " + title);
        });
    });
}