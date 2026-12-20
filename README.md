# Two-player Tic Tac Toe (GitHub Pages + Firebase)

Static site, no build step. Game state and move history live in Firebase Realtime Database (free tier), and both players see updates live.

## Setup (about 5 minutes)

### 1. Create the database
1. Go to https://console.firebase.google.com and click **Add project** (skip Analytics).
2. **Build > Realtime Database > Create database**. Pick any region, start in **locked mode**.
3. Open the **Rules** tab and paste this, then **Publish**:

```json
{
  "rules": {
    "rooms": {
      "$game": {
        "$code": { ".read": true, ".write": true }
      }
    }
  }
}
```

Anyone who knows a 4-character room code can read/write that room. Rooms can't be listed or browsed, and these rules don't expire. That's fine for a casual game, not for anything private.

### 2. Get your config
1. Project settings (gear icon) > **General** > **Your apps** > click the **</>** web icon and register an app (no hosting needed).
2. Copy the `firebaseConfig` values into `config.js`. Make sure `databaseURL` is included (it's shown under Realtime Database; looks like `https://xxxx-default-rtdb.firebaseio.com`).

### 3. Deploy to GitHub Pages
1. Create a repo and push `index.html`, `hub.js`, `config.js`.
2. Repo **Settings > Pages** > deploy from branch `main`, folder `/ (root)`.
3. Open `https://<you>.github.io/<repo>/`.

To test locally, don't open the file directly (modules need http): run `python3 -m http.server` in the folder and visit http://localhost:8000.

## How to play
Player 1 clicks **New game** and shares the 4-letter code or the **Copy link** URL. Player 2 enters the code or opens the link. Refreshing the page rejoins your seat automatically. After a game, **Play again** keeps the history and alternates who starts.

## Reusing for other games
`hub.js` knows nothing about tic-tac-toe. For a new game, copy `index.html` and change three things:

1. **Initial state**: any JSON-friendly object, passed to `hub.create(initialState)`.
2. **Move function**: `(state, seat, room) => ({ state: newState, log: {type: "...", ...} })`, or `null` to reject an illegal move. It runs inside a transaction, so simultaneous moves can't conflict. `seat` is 0, 1, ... or -1 for spectators.
3. **Render function**: called with `(room, seat)` on every change. `room.state`, `room.players`, and `room.history` (every logged entry) are all there.

Use a different game name in `createHub(firebaseConfig, "connect4")` so rooms stay separate, and pass `{ seats: 4 }` for more players. All games can share the same Firebase project.

## Data layout
```
rooms/tictactoe/ABCD = {
  created, players: { p0: "<id>", p1: "<id>" },
  state:   { board: [...], turn: "X", winner: "", line: [] },
  history: [ {type:"move", cell:4, seat:0, t:...}, {type:"result", winner:"X", ...}, ... ]
}
```
You can browse and edit this live in the Firebase console, which is handy for debugging.
