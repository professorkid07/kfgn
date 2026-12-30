import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, get, update, onValue, remove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { GREEN_DECK, RED_DECK } from "./decks.js";

const firebaseConfig = {
  apiKey: "AIzaSyDZLZX3wEMWktH5-0-zaeOD2m_IGt4jXpE",
  authDomain: "kelley-family-game-night.firebaseapp.com",
  databaseURL: "https://kelley-family-game-night-default-rtdb.firebaseio.com",
  projectId: "kelley-family-game-night",
  storageBucket: "kelley-family-game-night.firebasestorage.app",
  messagingSenderId: "463060506037",
  appId: "1:463060506037:web:b7d75721eb55bed7e235fc",
  measurementId: "G-Z8WRZPKW9E"
};

const MASTER_PASS = "ShadowGamesKF0216";
const INVITE_SECRET = "kfgn-invite-0216";
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const root = document.getElementById("appRoot");

let role = localStorage.getItem("kfgn_role") || null;
let roomCode = localStorage.getItem("kfgn_room") || null;
let playerId = localStorage.getItem("kfgn_pid") || ("p_" + Math.random().toString(36).slice(2, 9));
localStorage.setItem("kfgn_pid", playerId);
let roomUnsub = null;

onValue(ref(db, ".info/connected"), (s) => {
  const el = document.getElementById("connStatus");
  el.textContent = s.val() ? "Live Connected" : "Reconnecting...";
  el.style.color = s.val() ? "#22c55e" : "#f59e0b";
});

const shuffle = (a) => {
  const c = [...a];
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  return c;
};

function saveSession(r, code) {
  role = r; roomCode = code;
  if (r && code) { localStorage.setItem("kfgn_role", r); localStorage.setItem("kfgn_room", code); }
  else { localStorage.removeItem("kfgn_role"); localStorage.removeItem("kfgn_room"); }
}

function renderLocked(msg = "") {
  root.innerHTML = `<section class="card-box"><h1>Private Family Portal</h1><p>Kelley Family Game Night is private. Scan the QR code on the Host's screen to join.</p>${msg ? `<div class="error-msg">${msg}</div>` : ""}<form id="hostForm"><input type="text" name="username" value="KFGN-Host" autocomplete="username" class="hidden" /><input type="password" id="passIn" placeholder="Host Master Password" autocomplete="current-password" required /><button type="submit">Host Login & Create Room</button></form></section>`;
  document.getElementById("hostForm").onsubmit = async (e) => {
    e.preventDefault();
    if (document.getElementById("passIn").value.trim() !== MASTER_PASS) return renderLocked("Incorrect Host Master Password.");
    localStorage.setItem("kfgn_host_auth", "true");
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    let code = ""; for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    await set(ref(db, `rooms/${code}`), { code, createdAt: Date.now(), game: "lobby", players: {}, knocks: {}, a2a: null });
    saveSession("host", code);
    listenRoom(code);
  };
}

function renderPlayerJoin(prefillRoom = "", err = "") {
  const savedName = localStorage.getItem("kfgn_pname") || "";
  root.innerHTML = `<section class="card-box"><h1>Join Game Night</h1><p>Enter your first name to knock on the Host's room door.</p>${err ? `<div class="error-msg">${err}</div>` : ""}<input id="rIn" value="${prefillRoom}" placeholder="4-Letter Room Code" maxlength="4" style="text-transform:uppercase;text-align:center;font-weight:900;letter-spacing:4px" /><input id="nIn" value="${savedName}" placeholder="Your First Name" maxlength="16" /><button id="kBtn">Knock to Join</button></section>`;
  document.getElementById("kBtn").onclick = async () => {
    const code = document.getElementById("rIn").value.trim().toUpperCase();
    const name = document.getElementById("nIn").value.trim();
    if (code.length !== 4 || !name) return renderPlayerJoin(code, "Enter the 4-letter Room Code and your First Name.");
    const snap = await get(ref(db, `rooms/${code}`));
    if (!snap.exists()) return renderPlayerJoin(code, "Room not found.");
    localStorage.setItem("kfgn_pname", name);
    saveSession("player", code);
    await set(ref(db, `rooms/${code}/knocks/${playerId}`), { id: playerId, name, ts: Date.now() });
    listenRoom(code);
  };
}

function listenRoom(code) {
  if (roomUnsub) roomUnsub();
  roomUnsub = onValue(ref(db, `rooms/${code}`), (snap) => {
    const room = snap.val();
    if (!room) { saveSession(null, null); return renderLocked("Room ended by Host."); }
    if (role === "host") renderHost(room);
    else renderPlayer(room);
  });
}

function renderHost(room) {
  const players = Object.values(room.players || {});
  const knocks = Object.values(room.knocks || {});
  if (room.game === "lobby") {
    const inviteUrl = `${location.origin}${location.pathname}?invite=${INVITE_SECRET}&room=${room.code}`;
    root.innerHTML = `<section class="card-box wide-box"><div class="lobby-grid"><div class="qr-panel"><div style="font-size:0.82rem;color:var(--muted);font-weight:700">SCAN TO JOIN</div><div id="qrcode"></div><div class="room-code-big">${room.code}</div><button id="cpBtn" class="secondary sm" style="margin-top:8px">Copy Invite Link</button> <button id="endBtn" class="danger sm" style="margin-top:8px">End Room</button></div><div><h2>Knock Requests</h2><div id="kList">${knocks.length ? "" : "<p>No pending knocks.</p>"}</div><h2>Admitted Players (${players.length})</h2><div class="player-list" id="pList"></div><h2>Choose a Game</h2><div class="game-select-grid"><div class="game-tile" id="startA2A"><h3>🍎 Apples to Apples</h3><span>Ready • 3–10 Players</span></div><div class="game-tile locked"><h3>🎲 Fill or Bust</h3><span>Coming Next</span></div><div class="game-tile locked"><h3>🔶 Qwirkle</h3><span>Coming Next</span></div></div></div></div></section>`;
    new QRCode(document.getElementById("qrcode"), { text: inviteUrl, width: 180, height: 180 });
    document.getElementById("cpBtn").onclick = () => { navigator.clipboard.writeText(inviteUrl); document.getElementById("cpBtn").textContent = "Copied!"; };
    document.getElementById("endBtn").onclick = async () => { await remove(ref(db, `rooms/${room.code}`)); saveSession(null, null); renderLocked(); };
    knocks.forEach(k => {
      const d = document.createElement("div"); d.className = "knock-card";
      d.innerHTML = `<span><strong>${k.name}</strong> wants to join</span><div style="display:flex;gap:8px"><button class="success sm">Admit</button><button class="danger sm">Block</button></div>`;
      const [admit, block] = d.querySelectorAll("button");
      admit.onclick = async () => { await set(ref(db, `rooms/${room.code}/players/${k.id}`), { id: k.id, name: k.name }); await remove(ref(db, `rooms/${room.code}/knocks/${k.id}`)); };
      block.onclick = () => remove(ref(db, `rooms/${room.code}/knocks/${k.id}`));
      document.getElementById("kList").appendChild(d);
    });
    players.forEach(p => {
      const c = document.createElement("div"); c.className = "player-chip";
      c.innerHTML = `🎮 ${p.name} <button class="danger sm" style="padding:2px 7px;font-size:0.75rem">Kick</button>`;
      c.querySelector("button").onclick = () => remove(ref(db, `rooms/${room.code}/players/${p.id}`));
      document.getElementById("pList").appendChild(c);
    });
    document.getElementById("startA2A").onclick = async () => {
      if (players.length < 3) return alert("Need at least 3 admitted players!");
      const greenDeck = shuffle(GREEN_DECK), redDeck = shuffle(RED_DECK), hands = {}, scores = {};
      players.forEach(p => { scores[p.id] = 0; hands[p.id] = redDeck.splice(0, 7); });
      await update(ref(db, `rooms/${room.code}`), { game: "a2a", a2a: { round: 1, phase: "picking", judgeIndex: 0, judgeId: players[0].id, activeGreen: greenDeck.pop(), greenDeck, redDeck, hands, scores, submissions: {}, roundWinner: null } });
    };
  } else if (room.game === "a2a" && room.a2a) renderA2AHost(room);
}

function renderA2AHost(room) {
  const g = room.a2a, players = Object.values(room.players || {}), nonJudges = players.filter(p => p.id !== g.judgeId), subs = Object.values(g.submissions || {});
  const judgeName = (room.players[g.judgeId] || {}).name || "Judge";
  root.innerHTML = `<section class="wide-box" style="width:100%"><div class="a2a-host-layout"><div class="scoreboard"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><h2 style="margin:0">Scores (to 5)</h2><button id="lobbyBtn" class="secondary sm">Lobby</button></div><div id="sList"></div></div><div class="table-area"><div style="font-weight:800;color:var(--primary);margin-bottom:12px">${g.phase === "picking" ? `Round ${g.round}: Waiting (${subs.length}/${nonJudges.length})...` : g.phase === "judging" ? `${judgeName} is picking the winner!` : `Round ${g.round} Complete!`}</div><div class="green-card"><div style="font-size:0.75rem;font-weight:800">GREEN APPLE</div><div class="word">${g.activeGreen.w}</div><div style="font-style:italic;font-size:0.9rem">${g.activeGreen.s}</div></div><div class="submissions-grid" id="subGrid"></div><div id="winBox" class="${g.phase === "round_end" || g.phase === "game_over" ? "" : "hidden"}" style="margin-top:20px;text-align:center"><h2 style="color:var(--success)">${g.roundWinner ? `⭐ ${g.roundWinner.playerName} wins!` : ""}</h2><button id="nextBtn" style="max-width:240px">${g.phase === "game_over" ? "Back to Lobby" : "Next Round"}</button></div></div></div></section>`;
  players.forEach(p => {
    const r = document.createElement("div"); r.className = "score-row" + (p.id === g.judgeId ? " judge" : "");
    r.innerHTML = `<span>${p.name}${p.id === g.judgeId ? '<span class="judge-tag">JUDGE</span>' : ''}</span><strong>${(g.scores && g.scores[p.id]) || 0}</strong>`;
    document.getElementById("sList").appendChild(r);
  });
  const grid = document.getElementById("subGrid");
  if (g.phase === "picking") subs.forEach(() => { grid.innerHTML += `<div class="red-card facedown"><div style="font-size:1.8rem">🍎</div><strong>Card Played</strong></div>`; });
  else subs.forEach(s => {
    const win = g.roundWinner && g.roundWinner.playerId === s.playerId;
    grid.innerHTML += `<div class="red-card" style="${win ? "border:4px solid #f59e0b" : ""}"><div><div style="font-size:1.2rem;font-weight:900">${s.card.w}</div><div style="font-size:0.82rem;margin-top:6px">${s.card.d}</div></div>${g.phase !== "judging" ? `<div style="font-size:0.8rem;color:#fde047;font-weight:800">Played by ${s.playerName}</div>` : ""}</div>`;
  });
  document.getElementById("lobbyBtn").onclick = () => update(ref(db, `rooms/${room.code}`), { game: "lobby", a2a: null });
  if (g.phase === "round_end" || g.phase === "game_over") {
    document.getElementById("nextBtn").onclick = async () => {
      if (g.phase === "game_over") return update(ref(db, `rooms/${room.code}`), { game: "lobby", a2a: null });
      let greenDeck = g.greenDeck?.length ? [...g.greenDeck] : shuffle(GREEN_DECK);
      let redDeck = (g.redDeck?.length || 0) >= players.length ? [...g.redDeck] : (g.redDeck || []).concat(shuffle(RED_DECK));
      const hands = { ...(g.hands || {}) };
      players.forEach(p => { const h = hands[p.id] || []; while (h.length < 7 && redDeck.length) h.push(redDeck.pop()); hands[p.id] = h; });
      const nextIdx = (g.judgeIndex + 1) % players.length;
      await update(ref(db, `rooms/${room.code}/a2a`), { round: g.round + 1, phase: "picking", judgeIndex: nextIdx, judgeId: players[nextIdx].id, activeGreen: greenDeck.pop(), greenDeck, redDeck, hands, submissions: {}, roundWinner: null });
    };
  }
}

function renderPlayer(room) {
  const me = room.players && room.players[playerId];
  if (!me) {
    root.innerHTML = `<section class="card-box"><h1>Knocking on ${room.code}...</h1><p>Waiting for the Host to admit you.</p><div style="font-size:2.4rem">🎲</div></section>`;
    return;
  }
  if (room.game === "lobby") {
    root.innerHTML = `<section class="card-box"><h1>You're in, ${me.name}!</h1><p>Waiting for the Host to start a game...</p><div style="font-size:2.4rem">🎲</div></section>`;
    return;
  }
  const g = room.a2a, isJudge = g.judgeId === playerId, myScore = (g.scores && g.scores[playerId]) || 0;
  root.innerHTML = `<section class="card-box"><div style="display:flex;justify-content:space-between;margin-bottom:10px"><strong style="color:var(--primary)">${me.name}</strong><span style="color:var(--muted)">Points: ${myScore} / 5</span></div><div style="background:var(--green-dark);padding:12px;border-radius:12px;margin-bottom:14px"><div style="font-size:0.72rem">ACTIVE GREEN CARD</div><div style="font-size:1.3rem;font-weight:900">${g.activeGreen.w}</div><div style="font-size:0.82rem">${g.activeGreen.s}</div></div><div id="pBody"></div></section>`;
  const body = document.getElementById("pBody");
  if (isJudge) {
    if (g.phase === "picking") body.innerHTML = `<h2>⚖️ You are the Judge!</h2><p>Waiting for everyone to submit a Red card...</p>`;
    else if (g.phase === "judging") {
      body.innerHTML = `<h2>⚖️ Tap the winning card:</h2><div class="hand-grid" id="jGrid"></div>`;
      shuffle(Object.values(g.submissions || {})).forEach(s => {
        const b = document.createElement("button"); b.className = "hand-card-btn";
        b.innerHTML = `<strong>${s.card.w}</strong><div style="font-size:0.82rem;margin-top:4px">${s.card.d}</div>`;
        b.onclick = async () => {
          const ns = ((g.scores && g.scores[s.playerId]) || 0) + 1;
          await update(ref(db, `rooms/${room.code}/a2a`), { phase: ns >= 5 ? "game_over" : "round_end", [`scores/${s.playerId}`]: ns, roundWinner: { playerId: s.playerId, playerName: s.playerName, card: s.card } });
        };
        document.getElementById("jGrid").appendChild(b);
      });
    } else body.innerHTML = `<h2>Round complete!</h2><p>Watch the main screen.</p>`;
    return;
  }
  if ((g.submissions && g.submissions[playerId]) || g.phase !== "picking") {
    body.innerHTML = `<h2>Card Submitted!</h2><p>Watch the main screen for the Judge's pick.</p>`;
    return;
  }
  body.innerHTML = `<h2>Pick 1 Red Card:</h2><div class="hand-grid" id="hGrid"></div>`;
  const hand = (g.hands && g.hands[playerId]) || [];
  hand.forEach((card, idx) => {
    const b = document.createElement("button"); b.className = "hand-card-btn";
    b.innerHTML = `<strong>${card.w}</strong><div style="font-size:0.82rem;margin-top:4px">${card.d}</div>`;
    b.onclick = async () => {
      const nextHand = hand.filter((_, i) => i !== idx);
      await update(ref(db, `rooms/${room.code}/a2a`), { [`hands/${playerId}`]: nextHand, [`submissions/${playerId}`]: { playerId, playerName: me.name, card } });
      const nonJudges = Object.values(room.players || {}).filter(p => p.id !== g.judgeId);
      if (Object.keys(g.submissions || {}).length + 1 >= nonJudges.length) await update(ref(db, `rooms/${room.code}/a2a`), { phase: "judging" });
    };
    document.getElementById("hGrid").appendChild(b);
  });
}

// Startup & Auto-Reconnect
const params = new URLSearchParams(location.search);
if (params.get("invite") === INVITE_SECRET) localStorage.setItem("kfgn_invited", "true");

(async () => {
  if (role && roomCode) {
    const snap = await get(ref(db, `rooms/${roomCode}`));
    if (snap.exists()) return listenRoom(roomCode);
    saveSession(null, null);
  }
  if (localStorage.getItem("kfgn_invited") === "true" || params.get("room")) renderPlayerJoin((params.get("room") || "").toUpperCase());
  else renderLocked();
})();
