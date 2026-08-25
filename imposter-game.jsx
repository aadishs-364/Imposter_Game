import { useState, useEffect, useRef, useCallback } from "react";

// ─── Styles ────────────────────────────────────────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&family=Share+Tech+Mono&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:       #080A14;
    --surface:  #0F1323;
    --panel:    #161B30;
    --border:   #1E2640;
    --blue:     #3B82F6;
    --green:    #22C55E;
    --red:      #EF4444;
    --yellow:   #EAB308;
    --purple:   #A855F7;
    --text:     #E2E8F0;
    --muted:    #64748B;
    --impostor: #EF4444;
    --crewmate: #22C55E;
  }

  body { background: var(--bg); color: var(--text); font-family: 'Share Tech Mono', monospace; min-height: 100vh; }

  .app { min-height: 100vh; display: flex; flex-direction: column; align-items: center; padding: 20px; }

  /* Stars background */
  .stars {
    position: fixed; inset: 0; z-index: 0; overflow: hidden; pointer-events: none;
  }
  .star {
    position: absolute; border-radius: 50%; background: white; animation: twinkle var(--d) infinite;
  }
  @keyframes twinkle { 0%,100% { opacity: 0.1; } 50% { opacity: 0.8; } }

  /* Typography */
  .title {
    font-family: 'Orbitron', monospace; font-size: clamp(1.8rem, 5vw, 3rem); font-weight: 900;
    background: linear-gradient(135deg, #3B82F6, #A855F7, #EF4444);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
    text-align: center; letter-spacing: 0.05em; text-shadow: none;
  }
  .subtitle { color: var(--muted); font-size: 0.85rem; text-align: center; letter-spacing: 0.2em; }

  /* Cards & Panels */
  .card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
    padding: 24px; width: 100%; max-width: 480px;
  }
  .card-title {
    font-family: 'Orbitron', monospace; font-size: 0.9rem; font-weight: 700;
    color: var(--blue); letter-spacing: 0.15em; margin-bottom: 16px;
    text-transform: uppercase;
  }

  /* Inputs */
  .input {
    width: 100%; background: var(--panel); border: 1px solid var(--border); border-radius: 8px;
    color: var(--text); font-family: 'Share Tech Mono', monospace; font-size: 1rem;
    padding: 12px 16px; outline: none; transition: border-color 0.2s;
  }
  .input:focus { border-color: var(--blue); }
  .input::placeholder { color: var(--muted); }

  /* Buttons */
  .btn {
    cursor: pointer; border: none; border-radius: 8px; font-family: 'Orbitron', monospace;
    font-size: 0.8rem; font-weight: 700; letter-spacing: 0.1em; padding: 12px 24px;
    transition: all 0.2s; text-transform: uppercase;
  }
  .btn-primary { background: var(--blue); color: white; }
  .btn-primary:hover { background: #2563EB; transform: translateY(-1px); box-shadow: 0 4px 20px rgba(59,130,246,0.4); }
  .btn-danger { background: var(--red); color: white; }
  .btn-danger:hover { background: #DC2626; }
  .btn-success { background: var(--green); color: #0a1a0a; }
  .btn-success:hover { background: #16A34A; }
  .btn-ghost { background: transparent; border: 1px solid var(--border); color: var(--text); }
  .btn-ghost:hover { border-color: var(--blue); color: var(--blue); }
  .btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none !important; box-shadow: none !important; }
  .btn-full { width: 100%; }
  .btn-sm { padding: 8px 16px; font-size: 0.7rem; }

  /* Player list */
  .player-list { display: flex; flex-direction: column; gap: 8px; }
  .player-item {
    display: flex; align-items: center; gap: 12px; padding: 10px 14px;
    background: var(--panel); border-radius: 8px; border: 1px solid var(--border);
  }
  .player-avatar {
    width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center;
    justify-content: center; font-size: 1rem; flex-shrink: 0;
  }
  .player-name { flex: 1; font-size: 0.9rem; }
  .player-badge {
    font-size: 0.65rem; padding: 2px 8px; border-radius: 4px; letter-spacing: 0.1em;
  }
  .badge-host { background: rgba(234,179,8,0.2); color: var(--yellow); border: 1px solid rgba(234,179,8,0.3); }
  .badge-ready { background: rgba(34,197,94,0.15); color: var(--green); border: 1px solid rgba(34,197,94,0.3); }
  .badge-dead { background: rgba(239,68,68,0.15); color: var(--red); border: 1px solid rgba(239,68,68,0.3); }

  /* Room code */
  .room-code {
    font-family: 'Orbitron', monospace; font-size: 2rem; font-weight: 900; letter-spacing: 0.3em;
    color: var(--yellow); text-align: center; padding: 16px;
    background: var(--panel); border-radius: 8px; border: 1px solid rgba(234,179,8,0.3);
    cursor: pointer; transition: all 0.2s;
  }
  .room-code:hover { background: rgba(234,179,8,0.08); }

  /* Role reveal */
  .role-reveal {
    text-align: center; padding: 32px 24px;
  }
  .role-card {
    width: 180px; height: 240px; margin: 0 auto 24px; border-radius: 16px;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 12px; position: relative; overflow: hidden;
    animation: cardReveal 0.6s cubic-bezier(0.34,1.56,0.64,1) forwards;
  }
  @keyframes cardReveal { from { transform: scale(0.5) rotateY(90deg); opacity: 0; } to { transform: scale(1) rotateY(0); opacity: 1; } }
  .role-card.impostor { background: linear-gradient(135deg, #1a0505, #3d0a0a); border: 2px solid var(--red); box-shadow: 0 0 40px rgba(239,68,68,0.4); }
  .role-card.crewmate { background: linear-gradient(135deg, #020d14, #041a2e); border: 2px solid var(--green); box-shadow: 0 0 40px rgba(34,197,94,0.3); }
  .role-icon { font-size: 4rem; }
  .role-label {
    font-family: 'Orbitron', monospace; font-weight: 900; font-size: 1.1rem; letter-spacing: 0.1em;
  }
  .role-card.impostor .role-label { color: var(--red); }
  .role-card.crewmate .role-label { color: var(--green); }

  /* Voting */
  .vote-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .vote-card {
    background: var(--panel); border: 2px solid var(--border); border-radius: 10px;
    padding: 16px 12px; text-align: center; cursor: pointer; transition: all 0.2s;
    display: flex; flex-direction: column; align-items: center; gap: 8px;
  }
  .vote-card:hover:not(.dead):not(.voted) { border-color: var(--blue); transform: translateY(-2px); }
  .vote-card.selected { border-color: var(--red); background: rgba(239,68,68,0.1); }
  .vote-card.dead { opacity: 0.4; cursor: not-allowed; position: relative; }
  .vote-card.skip { border-color: var(--muted); }
  .vote-card.skip:hover { border-color: var(--yellow); }
  .vote-emoji { font-size: 1.8rem; }
  .vote-name { font-size: 0.8rem; color: var(--text); }
  .vote-count { font-size: 0.7rem; color: var(--muted); }

  /* Timer */
  .timer-ring { position: relative; width: 80px; height: 80px; margin: 0 auto; }
  .timer-svg { transform: rotate(-90deg); }
  .timer-track { fill: none; stroke: var(--border); stroke-width: 6; }
  .timer-fill { fill: none; stroke-width: 6; stroke-linecap: round; transition: stroke-dashoffset 1s linear, stroke 0.3s; }
  .timer-text {
    position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
    font-family: 'Orbitron', monospace; font-size: 1.4rem; font-weight: 900;
  }

  /* Chat / log */
  .log-box {
    background: var(--panel); border: 1px solid var(--border); border-radius: 8px;
    height: 180px; overflow-y: auto; padding: 12px; font-size: 0.8rem; line-height: 1.6;
    display: flex; flex-direction: column; gap: 4px;
  }
  .log-entry { color: var(--muted); }
  .log-entry.system { color: var(--blue); }
  .log-entry.death { color: var(--red); }
  .log-entry.vote { color: var(--yellow); }
  .log-entry.win { color: var(--green); font-weight: bold; }

  /* Phase banner */
  .phase-banner {
    text-align: center; padding: 8px 20px; border-radius: 6px; font-family: 'Orbitron', monospace;
    font-size: 0.75rem; font-weight: 700; letter-spacing: 0.15em; margin-bottom: 16px;
  }
  .phase-discuss { background: rgba(59,130,246,0.15); border: 1px solid rgba(59,130,246,0.3); color: var(--blue); }
  .phase-vote { background: rgba(239,68,68,0.12); border: 1px solid rgba(239,68,68,0.3); color: var(--red); }
  .phase-night { background: rgba(168,85,247,0.12); border: 1px solid rgba(168,85,247,0.3); color: var(--purple); }

  /* Misc */
  .divider { border: none; border-top: 1px solid var(--border); margin: 16px 0; }
  .stack { display: flex; flex-direction: column; gap: 12px; }
  .row { display: flex; gap: 10px; }
  .row > * { flex: 1; }
  .text-center { text-align: center; }
  .text-muted { color: var(--muted); font-size: 0.8rem; }
  .text-sm { font-size: 0.85rem; }
  .mb-4 { margin-bottom: 16px; }
  .mb-2 { margin-bottom: 8px; }
  .mt-2 { margin-top: 8px; }
  .pulse { animation: pulse 2s infinite; }
  @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }
  .glow-red { box-shadow: 0 0 20px rgba(239,68,68,0.5); }
  .glow-green { box-shadow: 0 0 20px rgba(34,197,94,0.4); }

  .tasks-bar {
    background: var(--panel); border: 1px solid var(--border); border-radius: 8px; padding: 12px;
  }
  .tasks-bar-label { font-size: 0.7rem; color: var(--muted); margin-bottom: 6px; }
  .tasks-bar-track { background: var(--border); border-radius: 4px; height: 8px; overflow: hidden; }
  .tasks-bar-fill { background: linear-gradient(90deg, var(--green), #86EFAC); height: 100%; border-radius: 4px; transition: width 0.5s; }

  .victory-screen {
    text-align: center; padding: 40px 24px; animation: fadeIn 0.5s ease;
  }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
  .victory-icon { font-size: 5rem; margin-bottom: 16px; }
  .victory-title {
    font-family: 'Orbitron', monospace; font-size: 1.8rem; font-weight: 900; margin-bottom: 8px;
  }
  .victory-impostor .victory-title { color: var(--red); }
  .victory-crewmate .victory-title { color: var(--green); }

  .notification {
    position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
    background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
    padding: 12px 20px; font-size: 0.85rem; z-index: 100;
    animation: slideDown 0.3s ease, fadeOut 0.3s ease 2.7s forwards;
    white-space: nowrap;
  }
  @keyframes slideDown { from { transform: translateX(-50%) translateY(-20px); opacity: 0; } to { transform: translateX(-50%) translateY(0); opacity: 1; } }
  @keyframes fadeOut { to { opacity: 0; } }
`;

// ─── Constants ──────────────────────────────────────────────────────────────
const COLORS = ["🔴","🟠","🟡","🟢","🔵","🟣","⚫","⚪","🟤","🩷"];
const AVATARS = ["👨‍🚀","👩‍🚀","🧑‍🚀","👽","🤖","🛸"];
const TASKS = [
  "Fix wiring in Electrical","Swipe card in Admin","Empty garbage chute","Calibrate distributor",
  "Clear asteroids","Submit scan in MedBay","Fuel engines","Chart course","Stabilize steering","Prime shields"
];

function genCode() { return Math.random().toString(36).slice(2,8).toUpperCase(); }
function genId() { return Math.random().toString(36).slice(2,10); }

// ─── Storage helpers (shared via localStorage key per room) ─────────────────
const STORE_KEY = (code) => `imposter_${code}`;
function readRoom(code) {
  try { return JSON.parse(localStorage.getItem(STORE_KEY(code))) || null; } catch { return null; }
}
function writeRoom(code, data) {
  localStorage.setItem(STORE_KEY(code), JSON.stringify({ ...data, _ts: Date.now() }));
}

// ─── Stars background ───────────────────────────────────────────────────────
function Stars() {
  const stars = Array.from({ length: 60 }, (_, i) => ({
    id: i,
    size: Math.random() * 2.5 + 0.5,
    top: Math.random() * 100,
    left: Math.random() * 100,
    delay: Math.random() * 5,
    duration: Math.random() * 3 + 2,
  }));
  return (
    <div className="stars">
      {stars.map(s => (
        <div key={s.id} className="star" style={{
          width: s.size, height: s.size, top: `${s.top}%`, left: `${s.left}%`,
          "--d": `${s.duration}s`, animationDelay: `${s.delay}s`,
          opacity: Math.random() * 0.6 + 0.1
        }} />
      ))}
    </div>
  );
}

// ─── Timer component ────────────────────────────────────────────────────────
function TimerRing({ seconds, total }) {
  const r = 32;
  const circ = 2 * Math.PI * r;
  const pct = seconds / total;
  const color = pct > 0.5 ? "#22C55E" : pct > 0.25 ? "#EAB308" : "#EF4444";
  return (
    <div className="timer-ring">
      <svg className="timer-svg" width="80" height="80" viewBox="0 0 80 80">
        <circle className="timer-track" cx="40" cy="40" r={r} />
        <circle className="timer-fill" cx="40" cy="40" r={r}
          stroke={color}
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)} />
      </svg>
      <div className="timer-text" style={{ color }}>{seconds}</div>
    </div>
  );
}

// ─── Main App ───────────────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen] = useState("home"); // home | lobby | role | game | victory
  const [playerName, setPlayerName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [playerId] = useState(() => genId());
  const [room, setRoom] = useState(null);
  const [myRole, setMyRole] = useState(null);
  const [showRole, setShowRole] = useState(false);
  const [notification, setNotification] = useState(null);
  const [voteTarget, setVoteTarget] = useState(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [discussTimer, setDiscussTimer] = useState(0);
  const [aiNarration, setAiNarration] = useState("");
  const [loadingAI, setLoadingAI] = useState(false);
  const [myTasks, setMyTasks] = useState([]);
  const [completedTasks, setCompletedTasks] = useState([]);
  const pollRef = useRef(null);
  const timerRef = useRef(null);

  const notify = (msg) => { setNotification(msg); setTimeout(() => setNotification(null), 3000); };

  // ── Poll room state ───────────────────────────────────────────────────────
  const refreshRoom = useCallback(() => {
    if (!roomCode) return;
    const r = readRoom(roomCode);
    if (r) setRoom(r);
  }, [roomCode]);

  useEffect(() => {
    if (roomCode && screen !== "home") {
      pollRef.current = setInterval(refreshRoom, 1000);
      return () => clearInterval(pollRef.current);
    }
  }, [roomCode, screen, refreshRoom]);

  // ── Discussion timer ──────────────────────────────────────────────────────
  useEffect(() => {
    if (room?.phase === "discuss" && room?.discussEnd) {
      const tick = () => {
        const left = Math.max(0, Math.ceil((room.discussEnd - Date.now()) / 1000));
        setDiscussTimer(left);
        if (left === 0) {
          // Move to voting phase
          const r = readRoom(roomCode);
          if (r && r.phase === "discuss") {
            writeRoom(roomCode, { ...r, phase: "vote", votes: {}, voteEnd: Date.now() + 60000 });
          }
        }
      };
      tick();
      timerRef.current = setInterval(tick, 1000);
      return () => clearInterval(timerRef.current);
    }
  }, [room?.phase, room?.discussEnd, roomCode]);

  // ── Watch for game phase changes ──────────────────────────────────────────
  useEffect(() => {
    if (!room || screen === "victory") return;

    // Check win conditions
    if (room.winner) {
      setScreen("victory");
      return;
    }

    // Transition to game after role reveal
    if (room.phase === "game" && screen === "role") {
      setScreen("game");
    }

    // Handle vote results
    if (room.phase === "game" && room._voteResult && !room._voteResultSeen?.[playerId]) {
      notify(`☠️ ${room._voteResult} was ejected!`);
      const r = readRoom(roomCode);
      if (r) {
        writeRoom(roomCode, {
          ...r,
          _voteResultSeen: { ...(r._voteResultSeen || {}), [playerId]: true }
        });
      }
    }
  }, [room, screen, playerId, roomCode]);

  // ── Create room ───────────────────────────────────────────────────────────
  function createRoom() {
    if (!playerName.trim()) { notify("Enter your name first!"); return; }
    const code = genCode();
    const me = { id: playerId, name: playerName.trim(), avatar: AVATARS[Math.floor(Math.random()*AVATARS.length)], color: COLORS[0], isHost: true, alive: true };
    const newRoom = { code, host: playerId, players: [me], phase: "lobby", log: ["🚀 Room created. Share the code!"] };
    writeRoom(code, newRoom);
    setRoomCode(code);
    setRoom(newRoom);
    setScreen("lobby");
  }

  // ── Join room ─────────────────────────────────────────────────────────────
  function joinRoom() {
    if (!playerName.trim()) { notify("Enter your name first!"); return; }
    if (!joinCode.trim()) { notify("Enter a room code!"); return; }
    const code = joinCode.trim().toUpperCase();
    const r = readRoom(code);
    if (!r) { notify("Room not found!"); return; }
    if (r.phase !== "lobby") { notify("Game already in progress!"); return; }
    if (r.players.length >= 10) { notify("Room is full!"); return; }
    if (r.players.find(p => p.id === playerId)) { notify("You're already in this room!"); setRoomCode(code); setRoom(r); setScreen("lobby"); return; }
    const me = { id: playerId, name: playerName.trim(), avatar: AVATARS[Math.floor(Math.random()*AVATARS.length)], color: COLORS[r.players.length % COLORS.length], alive: true };
    const updated = { ...r, players: [...r.players, me], log: [...r.log, `👋 ${me.name} joined`] };
    writeRoom(code, updated);
    setRoomCode(code);
    setRoom(updated);
    setScreen("lobby");
  }

  // ── Start game ────────────────────────────────────────────────────────────
  async function startGame() {
    const r = readRoom(roomCode);
    if (!r) return;
    if (r.players.length < 3) { notify("Need at least 3 players!"); return; }

    // Assign roles: 1 impostor per 5 players
    const shuffled = [...r.players].sort(() => Math.random() - 0.5);
    const impostorCount = Math.max(1, Math.floor(r.players.length / 5));
    const roles = {};
    shuffled.forEach((p, i) => { roles[p.id] = i < impostorCount ? "impostor" : "crewmate"; });

    // Assign tasks
    const taskMap = {};
    shuffled.forEach(p => {
      if (roles[p.id] === "crewmate") {
        const shuffledTasks = [...TASKS].sort(() => Math.random() - 0.5).slice(0, 4);
        taskMap[p.id] = shuffledTasks;
      }
    });

    const updated = { ...r, phase: "game", roles, taskMap, tasksCompleted: {}, killedBy: {}, votes: {}, log: [...r.log, "🎮 Game started!"] };
    writeRoom(roomCode, updated);
    setRoom(updated);
    setMyRole(roles[playerId]);
    setMyTasks(taskMap[playerId] || []);
    setCompletedTasks([]);
    setShowRole(true);
    setScreen("role");

    // AI narration
    getAINarration(r.players, impostorCount);
  }

  // ── AI Narration ──────────────────────────────────────────────────────────
  async function getAINarration(players, impostorCount) {
    setLoadingAI(true);
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 150,
          messages: [{
            role: "user",
            content: `You are the AI narrator for an Impostor space game (like Among Us). ${players.length} crewmates are aboard. ${impostorCount} of them is secretly an impostor. Write a short, dramatic, atmospheric opening narration (2-3 sentences, max 80 words). Be mysterious and tense. Don't reveal who the impostor is.`
          }]
        })
      });
      const data = await res.json();
      setAiNarration(data.content?.[0]?.text || "");
    } catch (e) {
      setAiNarration("The ship hurtles through the void. Among you walks a traitor. Trust no one.");
    }
    setLoadingAI(false);
  }

  // ── Kill player (impostor action) ─────────────────────────────────────────
  function killPlayer(targetId) {
    const r = readRoom(roomCode);
    if (!r) return;
    const target = r.players.find(p => p.id === targetId);
    if (!target || !target.alive) return;
    const updated = {
      ...r,
      players: r.players.map(p => p.id === targetId ? { ...p, alive: false } : p),
      log: [...r.log, `☠️ ${target.name} was found dead`],
    };
    // Check win: impostors >= crewmates
    const alive = updated.players.filter(p => p.alive);
    const aliveImpostors = alive.filter(p => r.roles[p.id] === "impostor");
    const aliveCrewmates = alive.filter(p => r.roles[p.id] === "crewmate");
    if (aliveImpostors.length >= aliveCrewmates.length) {
      updated.winner = "impostor";
    }
    writeRoom(roomCode, updated);
    setRoom(updated);
    notify(`💀 ${target.name} eliminated`);
  }

  // ── Report body / call meeting ────────────────────────────────────────────
  function callMeeting(reason) {
    const r = readRoom(roomCode);
    if (!r || r.phase === "discuss" || r.phase === "vote") return;
    const updated = {
      ...r, phase: "discuss",
      discussEnd: Date.now() + 45000,
      votes: {},
      log: [...r.log, `🚨 Emergency meeting called! ${reason}`]
    };
    writeRoom(roomCode, updated);
    setRoom(updated);
    setHasVoted(false);
    setVoteTarget(null);
    notify("🚨 Emergency meeting!");
  }

  // ── Vote ──────────────────────────────────────────────────────────────────
  function castVote(targetId) {
    if (hasVoted) return;
    const r = readRoom(roomCode);
    if (!r) return;
    const myPlayer = r.players.find(p => p.id === playerId);
    if (!myPlayer?.alive) return;

    const newVotes = { ...(r.votes || {}), [playerId]: targetId };
    const alivePlayers = r.players.filter(p => p.alive);
    const votedCount = Object.keys(newVotes).length;

    let updated = { ...r, votes: newVotes, log: [...r.log, `🗳️ ${myPlayer.name} voted`] };

    // Tally if all alive voted
    if (votedCount >= alivePlayers.length) {
      // Count votes
      const tally = {};
      Object.values(newVotes).forEach(v => { tally[v] = (tally[v] || 0) + 1; });
      const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
      const topId = sorted[0]?.[0];
      const topCount = sorted[0]?.[1];
      const tied = sorted.filter(([, c]) => c === topCount).length > 1;

      if (!tied && topId !== "skip") {
        const ejected = r.players.find(p => p.id === topId);
        updated.players = updated.players.map(p => p.id === topId ? { ...p, alive: false } : p);
        updated._voteResult = ejected?.name;
        updated.log = [...updated.log, `⚖️ ${ejected?.name} was ejected (${topCount} votes)`];

        // Check win after ejection
        const alive = updated.players.filter(p => p.alive);
        const aliveImpostors = alive.filter(p => r.roles[p.id] === "impostor");
        const aliveCrew = alive.filter(p => r.roles[p.id] === "crewmate");
        if (aliveImpostors.length === 0) updated.winner = "crewmate";
        else if (aliveImpostors.length >= aliveCrew.length) updated.winner = "impostor";
      } else {
        updated.log = [...updated.log, "⚖️ No majority — no one ejected"];
      }
      updated.phase = updated.winner ? "game" : "game";
      updated._voteResultSeen = {};
    }

    writeRoom(roomCode, updated);
    setRoom(updated);
    setHasVoted(true);
    setVoteTarget(targetId);
  }

  // ── Complete task ─────────────────────────────────────────────────────────
  function completeTask(task) {
    if (completedTasks.includes(task)) return;
    const newCompleted = [...completedTasks, task];
    setCompletedTasks(newCompleted);
    const r = readRoom(roomCode);
    if (!r) return;
    const allTasks = Object.values(r.taskMap || {}).flat();
    const allCompleted = Object.values(r.tasksCompleted || {}).flat();
    const updatedCompleted = [...allCompleted, task];
    const newTasksDone = { ...(r.tasksCompleted || {}), [playerId]: newCompleted };
    const updated = { ...r, tasksCompleted: newTasksDone };

    // Win by tasks
    if (updatedCompleted.length >= allTasks.length) {
      updated.winner = "crewmate";
      updated.log = [...(r.log || []), "✅ All tasks complete! Crewmates win!"];
    }
    writeRoom(roomCode, updated);
    notify(`✅ Task complete: ${task}`);
  }

  // ── Leave room ────────────────────────────────────────────────────────────
  function leaveRoom() {
    const r = readRoom(roomCode);
    if (r) {
      const updated = { ...r, players: r.players.filter(p => p.id !== playerId), log: [...r.log, `👋 Player left`] };
      if (updated.players.length === 0) localStorage.removeItem(STORE_KEY(roomCode));
      else writeRoom(roomCode, updated);
    }
    setScreen("home"); setRoom(null); setRoomCode(""); setMyRole(null); setShowRole(false);
    setHasVoted(false); setVoteTarget(null); setAiNarration(""); setMyTasks([]); setCompletedTasks([]);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  const me = room?.players?.find(p => p.id === playerId);
  const isHost = room?.host === playerId;
  const isImpostor = myRole === "impostor";
  const myAlive = me?.alive !== false;
  const allTasks = Object.values(room?.taskMap || {}).flat();
  const allCompleted = Object.values(room?.tasksCompleted || {}).flat();
  const taskProgress = allTasks.length ? (allCompleted.length / allTasks.length) * 100 : 0;

  // ─── Render ───────────────────────────────────────────────────────────────

  // HOME
  if (screen === "home") return (
    <>
      <style>{CSS}</style>
      <Stars />
      {notification && <div className="notification">{notification}</div>}
      <div className="app" style={{ position: "relative", zIndex: 1, gap: 24, paddingTop: 60, justifyContent: "center", minHeight: "100vh" }}>
        <div style={{ textAlign: "center", marginBottom: 8 }}>
          <div className="title">IMPOSTOR</div>
          <div className="subtitle" style={{ marginTop: 8 }}>AMONG THE STARS</div>
        </div>

        <div className="card" style={{ maxWidth: 420 }}>
          <div className="card-title">IDENTIFY YOURSELF</div>
          <div className="stack">
            <input className="input" placeholder="Your name, crewmate..." value={playerName} onChange={e => setPlayerName(e.target.value)} maxLength={16} />

            <button className="btn btn-primary btn-full" onClick={createRoom}>
              🚀 CREATE ROOM
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: 12, color: "var(--muted)", fontSize: "0.75rem" }}>
              <div style={{ flex: 1, borderTop: "1px solid var(--border)" }} />
              OR JOIN
              <div style={{ flex: 1, borderTop: "1px solid var(--border)" }} />
            </div>

            <div className="row">
              <input className="input" placeholder="ROOM CODE" value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())} maxLength={6}
                style={{ textTransform: "uppercase", letterSpacing: "0.2em", fontFamily: "Orbitron, monospace" }} />
              <button className="btn btn-ghost" style={{ flex: "0 0 auto", padding: "0 20px" }} onClick={joinRoom}>JOIN</button>
            </div>
          </div>
        </div>

        <div className="text-muted text-center" style={{ maxWidth: 320 }}>
          3–10 players · 1 impostor per 5 crew · Complete tasks or find the impostor
        </div>
      </div>
    </>
  );

  // LOBBY
  if (screen === "lobby") return (
    <>
      <style>{CSS}</style>
      <Stars />
      {notification && <div className="notification">{notification}</div>}
      <div className="app" style={{ position: "relative", zIndex: 1, gap: 16, paddingTop: 40 }}>
        <div className="title" style={{ fontSize: "1.5rem" }}>IMPOSTOR</div>

        <div className="card">
          <div className="card-title">ROOM CODE — SHARE THIS</div>
          <div className="room-code" onClick={() => { navigator.clipboard?.writeText(roomCode); notify("📋 Copied!"); }}>
            {roomCode}
          </div>
          <div className="text-muted text-center mt-2">Click to copy • Others open this app and enter the code</div>
        </div>

        <div className="card">
          <div className="card-title">CREW MANIFEST — {room?.players?.length || 0}/10</div>
          <div className="player-list">
            {room?.players?.map(p => (
              <div key={p.id} className="player-item">
                <div className="player-avatar">{p.avatar}</div>
                <span className="player-name">{p.name}</span>
                {p.id === room.host && <span className="player-badge badge-host">HOST</span>}
                {p.id === playerId && p.id !== room.host && <span className="player-badge badge-ready">YOU</span>}
              </div>
            ))}
          </div>

          {isHost && (
            <>
              <hr className="divider" />
              <button className="btn btn-success btn-full" onClick={startGame}
                disabled={!room?.players || room.players.length < 3}>
                🚀 LAUNCH GAME {room?.players?.length < 3 ? `(need ${3 - (room?.players?.length || 0)} more)` : ""}
              </button>
            </>
          )}
          {!isHost && <div className="text-muted text-center mt-2 pulse">Waiting for host to start...</div>}
        </div>

        <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
      </div>
    </>
  );

  // ROLE REVEAL
  if (screen === "role") return (
    <>
      <style>{CSS}</style>
      <Stars />
      <div className="app" style={{ position: "relative", zIndex: 1, justifyContent: "center", minHeight: "100vh" }}>
        <div className="card" style={{ maxWidth: 400, textAlign: "center" }}>
          {showRole && (
            <div className="role-reveal">
              <div className={`role-card ${myRole}`}>
                <div className="role-icon">{myRole === "impostor" ? "🔪" : "👨‍🚀"}</div>
                <div className="role-label">{myRole === "impostor" ? "IMPOSTOR" : "CREWMATE"}</div>
              </div>
              <div style={{ fontFamily: "Orbitron, monospace", fontSize: "1rem", marginBottom: 12 }}>
                {myRole === "impostor"
                  ? "Eliminate crewmates without being caught"
                  : "Complete tasks & find the impostor"}
              </div>
              {loadingAI
                ? <div className="text-muted pulse">AI Narrator preparing...</div>
                : aiNarration && <div className="text-muted text-sm" style={{ fontStyle: "italic", lineHeight: 1.7, marginBottom: 20 }}>"{aiNarration}"</div>
              }
              <button className="btn btn-primary btn-full" onClick={() => setScreen("game")}>
                ENTER THE SHIP →
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );

  // GAME
  if (screen === "game") {
    const alivePlayers = room?.players?.filter(p => p.alive) || [];
    const deadPlayers = room?.players?.filter(p => !p.alive) || [];
    const voteMap = room?.votes || {};
    const voteCounts = {};
    Object.values(voteMap).forEach(v => { voteCounts[v] = (voteCounts[v] || 0) + 1; });

    const isDiscuss = room?.phase === "discuss";
    const isVote = room?.phase === "vote";
    const isMeeting = isDiscuss || isVote;

    return (
      <>
        <style>{CSS}</style>
        <Stars />
        {notification && <div className="notification">{notification}</div>}
        <div className="app" style={{ position: "relative", zIndex: 1, gap: 14, paddingTop: 20, maxWidth: 520 }}>

          {/* Header */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", maxWidth: 520 }}>
            <div>
              <div className="title" style={{ fontSize: "1.2rem" }}>IMPOSTOR</div>
              <div className="text-muted" style={{ fontSize: "0.7rem" }}>ROOM: {roomCode}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{
                fontFamily: "Orbitron, monospace", fontSize: "0.8rem", fontWeight: 700, padding: "4px 12px", borderRadius: 6,
                background: isImpostor ? "rgba(239,68,68,0.15)" : "rgba(34,197,94,0.12)",
                color: isImpostor ? "var(--red)" : "var(--green)",
                border: `1px solid ${isImpostor ? "rgba(239,68,68,0.3)" : "rgba(34,197,94,0.3)"}`,
              }}>
                {isImpostor ? "🔪 IMPOSTOR" : "👨‍🚀 CREWMATE"}
              </div>
              {!myAlive && <div className="text-muted" style={{ fontSize: "0.7rem", marginTop: 4 }}>👻 SPECTATING</div>}
            </div>
          </div>

          {/* Phase banner */}
          {isDiscuss && (
            <div style={{ display: "flex", alignItems: "center", gap: 16, width: "100%", maxWidth: 520, background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "12px 16px" }}>
              <TimerRing seconds={discussTimer} total={45} />
              <div>
                <div className="phase-banner phase-discuss" style={{ marginBottom: 4 }}>💬 DISCUSSION PHASE</div>
                <div className="text-muted text-sm">Discuss who the impostor might be. Voting opens when timer ends.</div>
              </div>
            </div>
          )}
          {isVote && (
            <div className="phase-banner phase-vote" style={{ width: "100%", maxWidth: 520 }}>
              🗳️ VOTING PHASE — Cast your vote!
            </div>
          )}
          {!isMeeting && (
            <div className="phase-banner phase-night" style={{ width: "100%", maxWidth: 520 }}>
              🛸 FREE ROAM — Complete tasks or call a meeting
            </div>
          )}

          {/* Task progress */}
          {!isMeeting && (
            <div className="tasks-bar" style={{ width: "100%", maxWidth: 520 }}>
              <div className="tasks-bar-label">TASK PROGRESS — {Math.round(taskProgress)}%</div>
              <div className="tasks-bar-track"><div className="tasks-bar-fill" style={{ width: `${taskProgress}%` }} /></div>
            </div>
          )}

          {/* Voting grid */}
          {isVote && myAlive && !hasVoted && (
            <div className="card" style={{ maxWidth: 520 }}>
              <div className="card-title">VOTE — Who is the impostor?</div>
              <div className="vote-grid">
                {alivePlayers.filter(p => p.id !== playerId).map(p => (
                  <div key={p.id} className={`vote-card ${voteTarget === p.id ? "selected" : ""}`} onClick={() => castVote(p.id)}>
                    <div className="vote-emoji">{p.avatar}</div>
                    <div className="vote-name">{p.name}</div>
                    <div className="vote-count">{voteCounts[p.id] || 0} votes</div>
                  </div>
                ))}
                <div className={`vote-card skip ${voteTarget === "skip" ? "selected" : ""}`} onClick={() => castVote("skip")}>
                  <div className="vote-emoji">⏭️</div>
                  <div className="vote-name">Skip Vote</div>
                  <div className="vote-count">{voteCounts["skip"] || 0} skips</div>
                </div>
              </div>
            </div>
          )}
          {isVote && hasVoted && (
            <div className="card text-center" style={{ maxWidth: 520 }}>
              <div style={{ fontSize: "2rem", marginBottom: 8 }}>🗳️</div>
              <div style={{ fontFamily: "Orbitron, monospace", fontSize: "0.9rem", color: "var(--yellow)" }}>Vote cast!</div>
              <div className="text-muted text-sm mt-2">Waiting for others... ({Object.keys(voteMap).length}/{alivePlayers.length})</div>
            </div>
          )}

          {/* Player list */}
          <div className="card" style={{ maxWidth: 520 }}>
            <div className="card-title">CREW — {alivePlayers.length} alive, {deadPlayers.length} dead</div>
            <div className="player-list">
              {room?.players?.map(p => (
                <div key={p.id} className="player-item" style={{ opacity: p.alive ? 1 : 0.5 }}>
                  <div className="player-avatar">{p.alive ? p.avatar : "💀"}</div>
                  <span className="player-name">{p.name} {p.id === playerId ? "(you)" : ""}</span>
                  {!p.alive && <span className="player-badge badge-dead">DEAD</span>}
                  {p.alive && isVote && voteCounts[p.id] && (
                    <span className="player-badge" style={{ background: "rgba(239,68,68,0.15)", color: "var(--red)", border: "1px solid rgba(239,68,68,0.3)" }}>
                      {voteCounts[p.id]} 🗳️
                    </span>
                  )}
                  {/* Kill button for impostor */}
                  {isImpostor && myAlive && p.alive && p.id !== playerId && !isMeeting && (
                    <button className="btn btn-danger btn-sm" onClick={() => killPlayer(p.id)}>KILL</button>
                  )}
                  {/* Role reveal for impostor */}
                  {isImpostor && room?.roles && (
                    <span style={{ fontSize: "0.65rem", color: room.roles[p.id] === "impostor" ? "var(--red)" : "var(--muted)" }}>
                      {room.roles[p.id] === "impostor" ? "🔪" : ""}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* My tasks */}
          {!isImpostor && myTasks.length > 0 && (
            <div className="card" style={{ maxWidth: 520 }}>
              <div className="card-title">MY TASKS</div>
              <div className="stack">
                {myTasks.map(task => (
                  <div key={task} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{
                      width: 20, height: 20, borderRadius: 4, border: `2px solid ${completedTasks.includes(task) ? "var(--green)" : "var(--border)"}`,
                      background: completedTasks.includes(task) ? "rgba(34,197,94,0.2)" : "transparent",
                      display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                      color: "var(--green)", fontSize: "0.8rem",
                    }}>
                      {completedTasks.includes(task) ? "✓" : ""}
                    </div>
                    <span className="text-sm" style={{ color: completedTasks.includes(task) ? "var(--muted)" : "var(--text)", textDecoration: completedTasks.includes(task) ? "line-through" : "none", flex: 1 }}>
                      {task}
                    </span>
                    {!completedTasks.includes(task) && myAlive && (
                      <button className="btn btn-ghost btn-sm" onClick={() => completeTask(task)}>DO</button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          {!isMeeting && myAlive && (
            <div className="row" style={{ maxWidth: 520 }}>
              <button className="btn btn-ghost" onClick={() => callMeeting("Emergency meeting!")}>
                🚨 MEETING
              </button>
              <button className="btn btn-ghost" onClick={leaveRoom}>← Leave</button>
            </div>
          )}

          {/* Game log */}
          <div style={{ width: "100%", maxWidth: 520 }}>
            <div className="card-title" style={{ marginBottom: 8 }}>SHIP LOG</div>
            <div className="log-box">
              {[...(room?.log || [])].reverse().map((entry, i) => (
                <div key={i} className={`log-entry ${entry.startsWith("☠️") || entry.startsWith("💀") ? "death" : entry.startsWith("🚨") || entry.startsWith("⚖️") ? "vote" : entry.startsWith("🎮") || entry.startsWith("✅") ? "win" : "system"}`}>
                  {entry}
                </div>
              ))}
            </div>
          </div>

        </div>
      </>
    );
  }

  // VICTORY
  if (screen === "victory") {
    const winner = room?.winner;
    const isWinner = (winner === "impostor" && isImpostor) || (winner === "crewmate" && !isImpostor);
    return (
      <>
        <style>{CSS}</style>
        <Stars />
        <div className="app" style={{ position: "relative", zIndex: 1, justifyContent: "center", minHeight: "100vh" }}>
          <div className={`card victory-screen victory-${winner}`} style={{ maxWidth: 420 }}>
            <div className="victory-icon">{winner === "impostor" ? "🔪" : "🚀"}</div>
            <div className="victory-title">
              {winner === "impostor" ? "IMPOSTORS WIN" : "CREWMATES WIN"}
            </div>
            <div style={{ color: isWinner ? "var(--yellow)" : "var(--muted)", fontFamily: "Orbitron, monospace", fontSize: "0.9rem", marginBottom: 24 }}>
              {isWinner ? "🏆 Victory is yours!" : "💀 Better luck next time"}
            </div>

            <div className="player-list mb-4">
              {room?.players?.map(p => (
                <div key={p.id} className="player-item">
                  <div className="player-avatar">{p.avatar}</div>
                  <span className="player-name">{p.name}</span>
                  <span className="player-badge" style={{
                    background: room?.roles?.[p.id] === "impostor" ? "rgba(239,68,68,0.15)" : "rgba(34,197,94,0.12)",
                    color: room?.roles?.[p.id] === "impostor" ? "var(--red)" : "var(--green)",
                    border: `1px solid ${room?.roles?.[p.id] === "impostor" ? "rgba(239,68,68,0.3)" : "rgba(34,197,94,0.3)"}`,
                  }}>
                    {room?.roles?.[p.id] === "impostor" ? "🔪 IMPOSTOR" : "👨‍🚀 CREW"}
                  </span>
                </div>
              ))}
            </div>

            <div className="row">
              <button className="btn btn-primary" onClick={() => { leaveRoom(); }}>← Home</button>
              {isHost && <button className="btn btn-success" onClick={startGame}>Play Again</button>}
            </div>
          </div>
        </div>
      </>
    );
  }

  return null;
}
