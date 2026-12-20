// hub.js — tiny reusable multiplayer "room" layer on Firebase Realtime Database.
// Any turn-based game can use it. The game only supplies: an initial state and a
// function that turns (state, seat) into a new state.
//
// Data layout in the database:
//   rooms/<gameName>/<CODE> = { created, players: {p0, p1}, state: {...}, history: [...] }
//
// API:
//   const hub = createHub(firebaseConfig, "tictactoe");
//   const code = await hub.create(initialState);          // makes a room, you take seat 0
//   const { seat } = await hub.join(code);                // takes next free seat (or rejoins yours)
//   const stop = hub.watch(code, (room, seat) => {...});  // live updates, room=null if deleted
//   await hub.update(code, (state, seat, room) => {
//        return { state: newState, log: {type:"move", ...} };   // or null to reject the move
//   });

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase, ref, get, set, onValue, runTransaction,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I confusion
const toArray = (h) => (Array.isArray(h) ? h : Object.values(h || {}));

function getPlayerId() {
  let id = localStorage.getItem("hub-player-id");
  if (!id) {
    id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("hub-player-id", id);
  }
  return id;
}

export function createHub(firebaseConfig, gameName, { seats = 2 } = {}) {
  const db = getDatabase(initializeApp(firebaseConfig));
  const me = getPlayerId();
  const roomRef = (code) => ref(db, `rooms/${gameName}/${code}`);
  const seatKey = (i) => "p" + i;
  const normalize = (c) => (c || "").trim().toUpperCase();

  const mySeat = (room) => {
    for (let i = 0; i < seats; i++) if (room?.players?.[seatKey(i)] === me) return i;
    return -1; // spectator
  };

  async function create(initialState) {
    for (let tries = 0; tries < 5; tries++) {
      const code = Array.from({ length: 4 }, () =>
        CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
      if ((await get(roomRef(code))).exists()) continue;
      await set(roomRef(code), {
        created: Date.now(),
        players: { [seatKey(0)]: me },
        state: initialState,
      });
      return code;
    }
    throw new Error("Could not create a room, try again");
  }

  async function join(code) {
    code = normalize(code);
    const res = await runTransaction(roomRef(code), (room) => {
      if (room === null) return room; // not loaded yet / doesn't exist
      const players = room.players || {};
      for (let i = 0; i < seats; i++) if (players[seatKey(i)] === me) return; // already seated
      for (let i = 0; i < seats; i++) {
        if (!players[seatKey(i)]) {
          room.players = { ...players, [seatKey(i)]: me };
          return room;
        }
      }
      return; // full: join as spectator
    });
    const room = res.snapshot.val();
    if (!room) throw new Error("Room not found");
    return { code, seat: mySeat(room) };
  }

  // fn(state, seat, room) -> { state, log } to accept, or null/undefined to reject.
  // Runs as a transaction, so two simultaneous moves can't clobber each other.
  async function update(code, fn) {
    const res = await runTransaction(roomRef(code), (room) => {
      if (room === null) return room;
      const out = fn(room.state, mySeat(room), { ...room, history: toArray(room.history) });
      if (!out) return; // abort
      room.state = out.state;
      const entries = out.log ? [].concat(out.log) : [];
      const t = Date.now();
      room.history = [
        ...toArray(room.history),
        ...entries.map((e) => ({ ...e, seat: mySeat(room), t })),
      ];
      return room;
    });
    return res.committed;
  }

  function watch(code, cb) {
    return onValue(roomRef(code), (snap) => {
      const room = snap.val();
      if (!room) return cb(null, -1);
      room.history = toArray(room.history);
      cb(room, mySeat(room));
    });
  }

  return { create, join, update, watch, me };
}
