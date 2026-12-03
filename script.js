const PUBLISH_KEY = "pub-c-ccba8ff1-0b20-4eb6-b515-d32ef482218a";
const SUBSCRIBE_KEY = "sub-c-616010cc-d858-479b-86b8-0b7db5a1cb46";

const CHANNEL = "matrix-play-lobby";

const username = prompt("Enter your squad username:")?.trim();

if (!username) {
    alert("A username is required to join The Matrix Play.");
} else if (
    PUBLISH_KEY === "YOUR_PUBLISH_KEY" ||
    SUBSCRIBE_KEY === "YOUR_SUBSCRIBE_KEY"
) {
    alert("Add your PubNub keys inside script.js first.");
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
    if (!input) {
    console.log("ERROR: Command input not found!");
    return;
}
    const monitors = document.querySelectorAll(".monitor");
    const onlinePlayers = new Set([username]);

    
    
function updatePlayers() {
    monitors.forEach((monitor, index) => {
        const status = monitor.querySelector(".status");
        const profile = monitor.querySelector(".profile");

        if (index === 2) {
            status.textContent = username + " (YOU) - ACTIVE";
            status.classList.remove("dim");
            profile.textContent = "{oo}";
            return;
        }

        const players = [...onlinePlayers].filter(
            player => player !== username
        );

        const slot = index < 2 ? index : index - 1;
        const player = players[slot];

        if (player) {
            status.textContent = player + " - ONLINE";
            status.classList.remove("dim");
            profile.textContent = player.slice(0, 4).toUpperCase();
        } else {
            status.textContent = "EMPTY SLOT";
            status.classList.add("dim");
            profile.textContent = "(--)";
        }
    });
}


    
    function showMessage(text) {
        const chat = monitors[4].querySelector(".chat");
        const line = document.createElement("div");

        line.textContent = text;
        chat.appendChild(line);
        chat.scrollTop = chat.scrollHeight;
    }


    pubnub.addListener({
        message: event => {
            const message = event.message;

            if (!message || !message.sender || !message.text) return;

            
            if (
                message.to &&
                message.to !== username &&
                message.sender !== username) {
                return;
            }

            const label = message.to ? "[PRIVATE] "
                : "";

            showMessage(label + message.sender + ": " + message.text);
        },

        presence: event => {
    if (event.action === "join") {
        onlinePlayers.add(event.uuid);
    }

    if (event.action === "leave" || event.action === "timeout") {
        onlinePlayers.delete(event.uuid);
    }

    updatePlayers();
},

        

        status: event => {
            if (event.category === "PNConnectedCategory") {
                showMessage("SYSTEM: Connected to the Matrix network.");
            }

            if (event.category === "PNNetworkDownCategory") {
                showMessage("SYSTEM: Network connection lost.");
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

    const players = response.channels[CHANNEL].occupants;

    players.forEach(player => {
        onlinePlayers.add(player.uuid);
    });

    updatePlayers();

}).catch(error => {
    console.log("Could not load players:", error);
});

updatePlayers();
    
    input.addEventListener("keydown", async event => {
        if (event.key !== "Enter") return;

        const text = input.value.trim();

        if (!text) return;

        let recipient = null;
        let messageText = text;


        if (text.startsWith("/")) {
            const space = text.indexOf(" ");

            if (space === -1) {
                showMessage("SYSTEM: Use /username message");
                return;
            }

            recipient = text.slice(1, space).trim();
            messageText = text.slice(space + 1).trim();

            if (!recipient || !messageText) return;

            if (recipient.toLowerCase() === username.toLowerCase()) {
                showMessage("SYSTEM: You cannot message yourself.");
                return;
            }
        }

        try {
            await pubnub.publish({
                channel: CHANNEL,
                message: {
                    sender: username,
                    to: recipient,
                    text: messageText
                }
            });

            input.value = "";
        } catch (error) {
            console.error("Message failed:", error);
            showMessage("SYSTEM: Message failed to send.");
        }
    });


    document.querySelectorAll(".game-btn").forEach(button => {
        button.addEventListener("click", () => {
            const title = button.querySelector(".game-title").textContent;
            showMessage("SYSTEM: " + title + " selected. Game coming next.");
        });
    });
}