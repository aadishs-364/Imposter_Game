import { useState, useEffect, useRef, useCallback } from "react";
import {
  fetchRoom, fetchRoomResult, createRoom, mutateRoom, deleteRoom,
  subscribeRoom, describeError, configError,
} from "./supabase.js";

// ─── Styles ─────────────────────────────────────────────────────────────────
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
  }

  body { background: var(--bg); color: var(--text); font-family: 'Share Tech Mono', monospace; min-height: 100vh; }
  .app { min-height: 100vh; display: flex; flex-direction: column; align-items: center; padding: 20px; }

  .stars { position: fixed; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }
  .star  { position: absolute; border-radius: 50%; background: white; animation: twinkle var(--d) infinite; }
  @keyframes twinkle { 0%,100%{ opacity:.1 } 50%{ opacity:.8 } }

  .title {
    font-family:'Orbitron',monospace; font-size:clamp(1.8rem,5vw,3rem); font-weight:900;
    background:linear-gradient(135deg,#3B82F6,#A855F7,#EF4444);
    -webkit-background-clip:text; -webkit-text-fill-color:transparent; background-clip:text;
    text-align:center; letter-spacing:.05em;
  }
  .subtitle { color:var(--muted); font-size:.85rem; text-align:center; letter-spacing:.2em; }

  .card {
    background:var(--surface); border:1px solid var(--border); border-radius:12px;
    padding:24px; width:100%; max-width:480px;
  }
  .card-title {
    font-family:'Orbitron',monospace; font-size:.9rem; font-weight:700;
    color:var(--blue); letter-spacing:.15em; margin-bottom:16px; text-transform:uppercase;
  }

  .input {
    width:100%; background:var(--panel); border:1px solid var(--border); border-radius:8px;
    color:var(--text); font-family:'Share Tech Mono',monospace; font-size:1rem;
    padding:12px 16px; outline:none; transition:border-color .2s;
  }
  .input:focus { border-color:var(--blue); }
  .input::placeholder { color:var(--muted); }

  .btn {
    cursor:pointer; border:none; border-radius:8px; font-family:'Orbitron',monospace;
    font-size:.8rem; font-weight:700; letter-spacing:.1em; padding:12px 24px;
    transition:all .2s; text-transform:uppercase;
  }
  .btn-primary { background:var(--blue); color:white; }
  .btn-primary:hover { background:#2563EB; transform:translateY(-1px); box-shadow:0 4px 20px rgba(59,130,246,.4); }
  .btn-danger  { background:var(--red);  color:white; }
  .btn-danger:hover  { background:#DC2626; }
  .btn-success { background:var(--green); color:#0a1a0a; }
  .btn-success:hover { background:#16A34A; }
  .btn-ghost { background:transparent; border:1px solid var(--border); color:var(--text); }
  .btn-ghost:hover { border-color:var(--blue); color:var(--blue); }
  .btn:disabled { opacity:.4; cursor:not-allowed; transform:none!important; box-shadow:none!important; }
  .btn-full { width:100%; }
  .btn-sm { padding:8px 16px; font-size:.7rem; }

  .player-list { display:flex; flex-direction:column; gap:8px; }
  .player-item {
    display:flex; align-items:center; gap:12px; padding:10px 14px;
    background:var(--panel); border-radius:8px; border:1px solid var(--border);
  }
  .player-avatar { width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:1rem; flex-shrink:0; }
  .player-name { flex:1; font-size:.9rem; }
  .player-badge { font-size:.65rem; padding:2px 8px; border-radius:4px; letter-spacing:.1em; }
  .badge-host  { background:rgba(234,179,8,.2);  color:var(--yellow); border:1px solid rgba(234,179,8,.3); }
  .badge-dead  { background:rgba(239,68,68,.15); color:var(--red);    border:1px solid rgba(239,68,68,.3); }

  .room-code {
    font-family:'Orbitron',monospace; font-size:2rem; font-weight:900; letter-spacing:.3em;
    color:var(--yellow); text-align:center; padding:16px;
    background:var(--panel); border-radius:8px; border:1px solid rgba(234,179,8,.3);
    cursor:pointer; transition:all .2s;
  }
  .room-code:hover { background:rgba(234,179,8,.08); }

  .role-reveal { text-align:center; padding:32px 24px; }
  .role-card {
    width:180px; height:240px; margin:0 auto 24px; border-radius:16px;
    display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px;
    animation:cardReveal .6s cubic-bezier(.34,1.56,.64,1) forwards;
  }
  @keyframes cardReveal { from{transform:scale(.5) rotateY(90deg);opacity:0} to{transform:scale(1) rotateY(0);opacity:1} }
  .role-card.impostor { background:linear-gradient(135deg,#1a0505,#3d0a0a); border:2px solid var(--red);   box-shadow:0 0 40px rgba(239,68,68,.4); }
  .role-card.crewmate { background:linear-gradient(135deg,#020d14,#041a2e); border:2px solid var(--green); box-shadow:0 0 40px rgba(34,197,94,.3); }
  .role-icon  { font-size:4rem; }
  .role-label { font-family:'Orbitron',monospace; font-weight:900; font-size:1.1rem; letter-spacing:.1em; }
  .role-card.impostor .role-label { color:var(--red);   }
  .role-card.crewmate .role-label { color:var(--green); }

  .vote-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
  .vote-card {
    background:var(--panel); border:2px solid var(--border); border-radius:10px;
    padding:16px 12px; text-align:center; cursor:pointer; transition:all .2s;
    display:flex; flex-direction:column; align-items:center; gap:8px;
  }
  .vote-card:hover:not(.voted) { border-color:var(--blue); transform:translateY(-2px); }
  .vote-card.selected { border-color:var(--red); background:rgba(239,68,68,.1); }
  .vote-emoji { font-size:1.8rem; }
  .vote-name  { font-size:.8rem; }
  .vote-count { font-size:.7rem; color:var(--muted); }

  .timer-ring { position:relative; width:80px; height:80px; margin:0 auto; }
  .timer-svg  { transform:rotate(-90deg); }
  .timer-track { fill:none; stroke:var(--border); stroke-width:6; }
  .timer-fill  { fill:none; stroke-width:6; stroke-linecap:round; transition:stroke-dashoffset 1s linear,stroke .3s; }
  .timer-text  { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-family:'Orbitron',monospace; font-size:1.4rem; font-weight:900; }

  .log-box {
    background:var(--panel); border:1px solid var(--border); border-radius:8px;
    height:180px; overflow-y:auto; padding:12px; font-size:.8rem; line-height:1.6;
    display:flex; flex-direction:column; gap:4px;
  }
  .log-entry        { color:var(--muted); }
  .log-entry.system { color:var(--blue);  }
  .log-entry.death  { color:var(--red);   }
  .log-entry.vote   { color:var(--yellow);}
  .log-entry.win    { color:var(--green); font-weight:bold; }

  .phase-banner { text-align:center; padding:8px 20px; border-radius:6px; font-family:'Orbitron',monospace; font-size:.75rem; font-weight:700; letter-spacing:.15em; margin-bottom:16px; }
  .phase-discuss { background:rgba(59,130,246,.15); border:1px solid rgba(59,130,246,.3); color:var(--blue);   }
  .phase-vote    { background:rgba(239,68,68,.12);  border:1px solid rgba(239,68,68,.3);  color:var(--red);    }
  .phase-night   { background:rgba(168,85,247,.12); border:1px solid rgba(168,85,247,.3); color:var(--purple); }

  .tasks-bar { background:var(--panel); border:1px solid var(--border); border-radius:8px; padding:12px; }
  .tasks-bar-label { font-size:.7rem; color:var(--muted); margin-bottom:6px; }
  .tasks-bar-track { background:var(--border); border-radius:4px; height:8px; overflow:hidden; }
  .tasks-bar-fill  { background:linear-gradient(90deg,var(--green),#86EFAC); height:100%; border-radius:4px; transition:width .5s; }

  .victory-screen { text-align:center; padding:40px 24px; animation:fadeIn .5s ease; }
  @keyframes fadeIn { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
  .victory-icon  { font-size:5rem; margin-bottom:16px; }
  .victory-title { font-family:'Orbitron',monospace; font-size:1.8rem; font-weight:900; margin-bottom:8px; }
  .victory-impostor .victory-title { color:var(--red);   }
  .victory-crewmate .victory-title { color:var(--green); }

  .notification {
    position:fixed; top:20px; left:50%; transform:translateX(-50%);
    background:var(--surface); border:1px solid var(--border); border-radius:8px;
    padding:12px 20px; font-size:.85rem; z-index:100; white-space:nowrap;
    animation:slideDown .3s ease, fadeOut .3s ease 2.7s forwards;
  }
  @keyframes slideDown { from{transform:translateX(-50%) translateY(-20px);opacity:0} to{transform:translateX(-50%) translateY(0);opacity:1} }
  @keyframes fadeOut   { to{opacity:0} }

  .divider { border:none; border-top:1px solid var(--border); margin:16px 0; }
  .stack   { display:flex; flex-direction:column; gap:12px; }
  .row     { display:flex; gap:10px; }
  .row > * { flex:1; }
  .text-center { text-align:center; }
  .text-muted  { color:var(--muted); font-size:.8rem; }
  .text-sm     { font-size:.85rem; }
  .mb-4 { margin-bottom:16px; }
  .mt-2 { margin-top:8px; }
  .pulse { animation:pulse 2s infinite; }
  @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }

  .spinner {
    width:20px; height:20px; border:2px solid var(--border);
    border-top-color:var(--blue); border-radius:50%;
    animation:spin .7s linear infinite; display:inline-block;
  }
  @keyframes spin { to{transform:rotate(360deg)} }
  .word-card {
    text-align:center; padding:28px 20px; border-radius:12px;
    background:linear-gradient(160deg,rgba(59,130,246,.12),rgba(139,92,246,.10));
    border:1px solid rgba(99,102,241,.35);
  }
  .word-card.impostor {
    background:linear-gradient(160deg,rgba(239,68,68,.14),rgba(139,92,246,.10));
    border-color:rgba(239,68,68,.4);
  }
  .word-label { font-size:.7rem; letter-spacing:.22em; color:var(--muted); margin-bottom:10px; }
  .word-value {
    font-family:Orbitron,monospace; font-weight:900; font-size:1.9rem;
    letter-spacing:.06em; word-break:break-word; line-height:1.2;
  }
  .round-badge {
    display:inline-block; padding:4px 12px; border-radius:999px; font-size:.7rem;
    letter-spacing:.18em; background:rgba(99,102,241,.16);
    border:1px solid rgba(99,102,241,.35); color:#A5B4FC;
  }
  .hint-row {
    display:flex; gap:10px; align-items:baseline; padding:9px 0;
    border-bottom:1px solid var(--border);
  }
  .hint-row:last-child { border-bottom:none; }
  .hint-author { font-size:.78rem; color:var(--muted); flex:0 0 34%; }
  .hint-text   { font-size:.95rem; font-weight:600; word-break:break-word; }
  .hint-pending { color:var(--muted); font-style:italic; font-weight:400; }
  .vote-option {
    display:flex; align-items:center; gap:10px; width:100%; text-align:left;
    padding:11px 13px; border-radius:9px; cursor:pointer;
    background:var(--surface); border:1px solid var(--border); color:inherit;
    font:inherit; transition:border-color .15s, background .15s;
  }
  .vote-option:hover:not(:disabled) { border-color:rgba(99,102,241,.5); }
  .vote-option.selected { border-color:var(--blue); background:rgba(59,130,246,.12); }
  .vote-option:disabled { opacity:.55; cursor:default; }
  .vote-count { margin-left:auto; font-size:.75rem; color:var(--muted); }
  .setting-row {
    display:flex; align-items:center; justify-content:space-between; gap:12px;
    padding:9px 0; font-size:.85rem;
  }
  .seg { display:flex; gap:6px; }
  .seg button {
    padding:5px 11px; border-radius:7px; font-size:.75rem; cursor:pointer;
    background:var(--surface); border:1px solid var(--border); color:var(--muted); font:inherit;
  }
  .seg button.on { border-color:var(--blue); color:#fff; background:rgba(59,130,246,.16); }
  .reveal-line { display:flex; gap:8px; align-items:center; padding:7px 0; font-size:.88rem; }
  .tag-imp  { color:var(--red); font-weight:700; }
  .tag-crew { color:var(--green); font-weight:700; }
`;

// ─── Constants ───────────────────────────────────────────────────────────────
// Room size. The ceiling is comfort, not capacity: every hint round waits for
// the slowest player, so big rooms move at the pace of whoever is distracted.
const MAX_PLAYERS = 20;
const MIN_PLAYERS = 3;

// At least MAX_PLAYERS entries so everyone can have a distinct one.
const AVATARS = [
  "👨‍🚀","👩‍🚀","🧑‍🚀","👽","🤖","🛸","🐱‍🚀","🦾","🧬","🌌",
  "🪐","☄️","🌠","🔭","⭐","🌙","⚡","👾","🛰️","🌞","🦿","🧿","🔮","🎇",
];

// Avatars used to be picked at random, so a 10-player room almost always had
// duplicates — which matters now that hints are attributed by avatar and name.
const freeAvatar = (taken) => {
  const unused = AVATARS.filter(a => !taken.includes(a));
  return pick(unused.length ? unused : AVATARS);
};

// Roughly one impostor per six players: 1 up to 11, 2 up to 17, 3 beyond.
const impostorCount = (n) => Math.max(1, Math.floor(n / 6));

// Civilian word first, impostor's near-miss second. Close enough that the
// impostor can bluff, far enough that a careless hint gives them away.
const WORD_PAIRS = [
  ["Coffee","Tea"], ["Pizza","Burger"], ["Beach","Desert"], ["Winter","Autumn"],
  ["Guitar","Violin"], ["Doctor","Nurse"], ["Train","Bus"], ["Moon","Sun"],
  ["Cricket","Baseball"], ["Chess","Checkers"], ["River","Lake"], ["Painting","Sketch"],
  ["Wedding","Birthday"], ["Library","Bookstore"], ["Mountain","Hill"], ["Rain","Snow"],
  ["Bicycle","Motorcycle"], ["Cinema","Theatre"], ["Dream","Memory"], ["Castle","Palace"],
  ["Soap","Shampoo"], ["Pencil","Pen"], ["Hotel","Hostel"], ["Island","Peninsula"],
  ["Magician","Clown"], ["Piano","Keyboard"], ["Soup","Stew"], ["Mirror","Window"],
  ["Diamond","Crystal"], ["Airport","Station"], ["Teacher","Coach"], ["Jungle","Forest"],
  ["Volcano","Geyser"], ["Pirate","Sailor"], ["Ghost","Zombie"], ["Camera","Telescope"],
  ["Butter","Cheese"], ["Wallet","Purse"], ["Storm","Breeze"], ["Robot","Alien"],
  ["Honey","Syrup"], ["Candle","Lantern"], ["Puzzle","Riddle"], ["Bridge","Tunnel"],
  ["Circus","Carnival"], ["Whisper","Shout"], ["Anchor","Compass"], ["Bakery","Cafe"],
];

const genCode = () => Math.random().toString(36).slice(2,8).toUpperCase();
const genId   = () => Math.random().toString(36).slice(2,10);
const pick    = (arr) => arr[Math.floor(Math.random()*arr.length)];
const shuffle = (arr) => [...arr].sort(()=>Math.random()-.5);
const norm    = (s) => (s||"").trim().toLowerCase().replace(/[^a-z0-9]/g,"");

// ─── Stars ───────────────────────────────────────────────────────────────────
function Stars() {
  const stars = Array.from({length:60},(_,i)=>({
    id:i, size:Math.random()*2.5+.5,
    top:Math.random()*100, left:Math.random()*100,
    delay:Math.random()*5, dur:Math.random()*3+2,
  }));
  return (
    <div className="stars">
      {stars.map(s=>(
        <div key={s.id} className="star" style={{
          width:s.size, height:s.size, top:`${s.top}%`, left:`${s.left}%`,
          "--d":`${s.dur}s`, animationDelay:`${s.delay}s`, opacity:Math.random()*.6+.1,
        }}/>
      ))}
    </div>
  );
}

// ─── App ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [playerId]                    = useState(()=>genId());
  const [playerName, setPlayerName]   = useState("");
  const [joinCode,   setJoinCode]     = useState("");
  const [roomCode,   setRoomCode]     = useState("");
  const [room,       setRoom]         = useState(null);
  const [joined,     setJoined]       = useState(false);
  const [notification,setNotification]= useState(null);
  const [loading,    setLoading]      = useState(false);
  const [busy,       setBusy]         = useState(false);
  const [hintText,   setHintText]     = useState("");
  const [guessText,  setGuessText]    = useState("");
  const roomRef = useRef(null);

  const notify = useCallback((msg)=>{
    setNotification(msg);
    setTimeout(()=>setNotification(null), 3200);
  },[]);

  useEffect(()=>{ if (configError) notify(configError); },[notify]);

  // Only replace state when it actually changed, so the 2.5s safety poll below
  // doesn't re-render (and fight input focus) on every tick.
  const applyRoom = useCallback((next)=>{
    if (!next) return;
    const prev = roomRef.current;
    if (prev && JSON.stringify(prev) === JSON.stringify(next)) return;
    roomRef.current = next;
    setRoom(next);
  },[]);

  // Realtime, plus a slow poll as a fallback. Realtime needs public.rooms to be
  // in the supabase_realtime publication; if that was missed the poll still
  // keeps everyone in sync, just a beat slower.
  useEffect(()=>{
    if (!joined || !roomCode) return;
    const unsub = subscribeRoom(roomCode, applyRoom);
    const poll  = setInterval(async ()=>{
      const state = await fetchRoom(roomCode);
      if (state) applyRoom(state);
    }, 2500);
    return ()=>{ unsub(); clearInterval(poll); };
  },[joined, roomCode, applyRoom]);

  // Clear the hint box whenever the round moves on.
  useEffect(()=>{ setHintText(""); },[room?.round, room?.phase]);

  // ── Create / join ──────────────────────────────────────────────────────────
  async function handleCreate() {
    if (!playerName.trim()) { notify("Enter your name first!"); return; }
    setLoading(true);
    const code = genCode();
    const me   = { id:playerId, name:playerName.trim(), avatar:pick(AVATARS) };
    const state = {
      code, host:playerId, players:[me], phase:"lobby",
      settings:{ rounds:2, blankImpostor:false },
      log:["🚀 Room created. Share the code!"],
    };
    const { ok, error } = await createRoom(code, state);
    if (!ok) { notify(error); setLoading(false); return; }
    setRoomCode(code); applyRoom({...state, rev:0}); setJoined(true);
    setLoading(false);
  }

  async function handleJoin() {
    if (!playerName.trim()) { notify("Enter your name first!"); return; }
    if (!joinCode.trim())   { notify("Enter a room code!");     return; }
    const code = joinCode.trim().toUpperCase();
    setLoading(true);

    const { state, error } = await fetchRoomResult(code);
    if (!state) {
      notify(error?.code === "PGRST116" ? "Room not found!" : describeError(error));
      setLoading(false); return;
    }
    if (state.phase !== "lobby" && !state.players.some(p=>p.id===playerId)) {
      notify("That game already started!"); setLoading(false); return;
    }
    if (state.players.length >= MAX_PLAYERS && !state.players.some(p=>p.id===playerId)) {
      notify("Room is full!"); setLoading(false); return;
    }

    const name = playerName.trim();
    const { ok, state:fresh, error:err2 } = await mutateRoom(code, (s)=>{
      if (s.players.some(p=>p.id===playerId)) return null;
      // Re-check inside the swap: two people can pass the check above at once.
      if (s.players.length >= MAX_PLAYERS) return null;
      s.players = [...s.players, {
        id: playerId, name,
        avatar: freeAvatar(s.players.map(p=>p.avatar)),
      }];
      s.log = [...s.log, `👋 ${name} joined`];
      return s;
    });
    if (!ok) { notify(err2); setLoading(false); return; }
    // The updater returns null when the room filled up between the check above
    // and the swap, which reads as a successful no-op — so confirm we're really
    // in the player list before showing someone a room they never joined.
    if (!fresh.players.some(p=>p.id===playerId)) {
      notify("Room is full!"); setLoading(false); return;
    }

    setRoomCode(code); applyRoom(fresh); setJoined(true);
    setLoading(false);
  }

  // ── Host: settings + start ─────────────────────────────────────────────────
  async function setSetting(patch) {
    await mutateRoom(roomCode, (s)=>{
      if (s.host !== playerId || s.phase !== "lobby") return null;
      s.settings = {...s.settings, ...patch};
      return s;
    });
  }

  async function startGame() {
    setBusy(true);
    const { ok, error } = await mutateRoom(roomCode, (s)=>{
      if (s.host !== playerId || s.phase !== "lobby") return null;
      if (s.players.length < MIN_PLAYERS) return null;

      const [civilian, decoy] = pick(WORD_PAIRS);
      const impCount = impostorCount(s.players.length);
      const order    = shuffle(s.players);
      const roles    = {};
      order.forEach((p,i)=>{ roles[p.id] = i < impCount ? "impostor" : "crew"; });

      const rounds = s.settings?.rounds ?? 2;
      const hints  = {};
      for (let r=1; r<=rounds; r++) hints[r] = {};

      return {
        ...s,
        phase:"reveal", roles, hints, ready:{}, votes:{},
        round:1, totalRounds:rounds,
        words:{ civilian, impostor: s.settings?.blankImpostor ? null : decoy },
        ejected:null, guess:null, winner:null,
        log:[...s.log, "🎬 Words dealt — check yours!"],
      };
    });
    setBusy(false);
    if (!ok && error) notify(error);
    else if (room && room.players.length < 3) notify("Need at least 3 players!");
  }

  // ── Ready → hints ──────────────────────────────────────────────────────────
  async function markReady() {
    setBusy(true);
    await mutateRoom(roomCode, (s)=>{
      if (s.phase !== "reveal") return null;
      s.ready = {...(s.ready||{}), [playerId]:true};
      if (s.players.every(p=>s.ready[p.id])) {
        s.phase = "hint";
        s.log = [...s.log, "✍️ Round 1 — give your hint"];
      }
      return s;
    });
    setBusy(false);
  }

  async function submitHint() {
    const text = hintText.trim();
    if (!text) { notify("Type a hint first!"); return; }
    if (text.split(/\s+/).length > 3) { notify("Keep it to 3 words or fewer!"); return; }
    setBusy(true);
    const { ok, error } = await mutateRoom(roomCode, (s)=>{
      if (s.phase !== "hint") return null;
      const r = String(s.round);
      s.hints = {...s.hints, [r]: {...(s.hints?.[r]||{}), [playerId]: text}};
      if (s.players.every(p=>s.hints[r][p.id])) {
        if (s.round < s.totalRounds) {
          s.round += 1;
          s.log = [...s.log, `✍️ Round ${s.round} — give your hint`];
        } else {
          s.phase = "vote";
          s.log = [...s.log, "🗳️ All hints in — vote for the impostor!"];
        }
      }
      return s;
    });
    setBusy(false);
    if (!ok) notify(error);
  }

  // ── Voting ─────────────────────────────────────────────────────────────────
  async function castVote(targetId) {
    setBusy(true);
    await mutateRoom(roomCode, (s)=>{
      if (s.phase !== "vote" || s.votes?.[playerId]) return null;
      s.votes = {...(s.votes||{}), [playerId]:targetId};

      if (!s.players.every(p=>s.votes[p.id])) return s;

      const tally = {};
      Object.values(s.votes).forEach(v=>{ tally[v] = (tally[v]||0)+1; });
      const ranked = Object.entries(tally).sort((a,b)=>b[1]-a[1]);
      const [topId, topCount] = ranked[0];
      const tied = ranked.filter(([,c])=>c===topCount).length > 1;

      if (tied) {
        s.ejected = null;
        s.winner  = "impostor";
        s.phase   = "over";
        s.log = [...s.log, "⚖️ Tied vote — the impostor walks free!"];
        return s;
      }

      s.ejected = topId;
      const who = s.players.find(p=>p.id===topId);
      s.log = [...s.log, `⚖️ ${who?.name} was voted out (${topCount})`];

      if (s.roles[topId] === "impostor") {
        // Caught — but the impostor gets one shot at stealing it back.
        s.phase = "guess";
        s.log = [...s.log, "🎯 Caught! One guess at the real word…"];
      } else {
        s.winner = "impostor";
        s.phase  = "over";
      }
      return s;
    });
    setBusy(false);
  }

  async function submitGuess() {
    const text = guessText.trim();
    if (!text) { notify("Type your guess!"); return; }
    setBusy(true);
    await mutateRoom(roomCode, (s)=>{
      if (s.phase !== "guess") return null;
      const right = norm(text) === norm(s.words.civilian);
      s.guess  = text;
      s.winner = right ? "impostor" : "crew";
      s.phase  = "over";
      s.log = [...s.log, right ? "🎯 Guessed it — impostor steals the win!" : "🛡️ Wrong guess — crew wins!"];
      return s;
    });
    setBusy(false);
    setGuessText("");
  }

  // ── Play again / leave ─────────────────────────────────────────────────────
  async function playAgain() {
    setBusy(true);
    await mutateRoom(roomCode, (s)=>{
      if (s.host !== playerId) return null;
      return {
        ...s, phase:"lobby", roles:{}, hints:{}, ready:{}, votes:{},
        round:1, words:null, ejected:null, guess:null, winner:null,
        log:["🔄 New round — waiting for the host"],
      };
    });
    setBusy(false);
  }

  async function leaveRoom() {
    if (roomCode) {
      const state = await fetchRoom(roomCode);
      if (state) {
        const remaining = state.players.filter(p=>p.id!==playerId);
        if (remaining.length === 0) await deleteRoom(roomCode);
        else await mutateRoom(roomCode, (s)=>{
          s.players = s.players.filter(p=>p.id!==playerId);
          if (s.players.length === 0) return null;
          if (s.host === playerId) s.host = s.players[0].id;
          s.log = [...s.log, "👋 A player left"];
          // Don't strand everyone mid-round waiting on someone who left.
          if (s.phase !== "lobby" && s.phase !== "over") { s.phase = "lobby"; s.winner = null; }
          return s;
        });
      }
    }
    roomRef.current = null;
    setJoined(false); setRoom(null); setRoomCode(""); setHintText(""); setGuessText("");
  }

  // ─── Derived ───────────────────────────────────────────────────────────────
  const isHost    = room?.host === playerId;
  const myRole    = room?.roles?.[playerId];
  const amImpostor= myRole === "impostor";
  const players   = room?.players || [];
  const roundKey  = String(room?.round ?? 1);
  const roundHints= room?.hints?.[roundKey] || {};
  const iHinted   = Boolean(roundHints[playerId]);
  const myVote    = room?.votes?.[playerId];
  const shell = (body)=>(
    <>
      <style>{CSS}</style>
      <Stars/>
      {notification && <div className="notification">{notification}</div>}
      <div className="app" style={{position:"relative",zIndex:1,gap:16,paddingTop:40}}>{body}</div>
    </>
  );

  // ─── HOME ──────────────────────────────────────────────────────────────────
  if (!joined || !room) return (
    <>
      <style>{CSS}</style>
      <Stars/>
      {notification && <div className="notification">{notification}</div>}
      <div className="app" style={{position:"relative",zIndex:1,gap:24,paddingTop:60,justifyContent:"center",minHeight:"100vh"}}>
        <div style={{textAlign:"center",marginBottom:8}}>
          <div className="title">IMPOSTOR</div>
          <div className="subtitle" style={{marginTop:8}}>ONE OF YOU HAS THE WRONG WORD</div>
        </div>

        <div className="card" style={{maxWidth:420}}>
          <div className="card-title">IDENTIFY YOURSELF</div>
          <div className="stack">
            <input className="input" placeholder="Your name, crewmate…" value={playerName}
              onChange={e=>setPlayerName(e.target.value)} maxLength={16}
              onKeyDown={e=>e.key==="Enter"&&handleCreate()}/>

            <button className="btn btn-primary btn-full" onClick={handleCreate} disabled={loading}>
              {loading ? <span className="spinner"/> : "🚀 CREATE ROOM"}
            </button>

            <div style={{display:"flex",alignItems:"center",gap:12,color:"var(--muted)",fontSize:".75rem"}}>
              <div style={{flex:1,borderTop:"1px solid var(--border)"}}/>OR JOIN
              <div style={{flex:1,borderTop:"1px solid var(--border)"}}/>
            </div>

            <div className="row">
              <input className="input" placeholder="ROOM CODE" value={joinCode}
                onChange={e=>setJoinCode(e.target.value.toUpperCase())} maxLength={6}
                style={{textTransform:"uppercase",letterSpacing:".2em",fontFamily:"Orbitron,monospace"}}
                onKeyDown={e=>e.key==="Enter"&&handleJoin()}/>
              <button className="btn btn-ghost" style={{flex:"0 0 auto",padding:"0 20px"}} onClick={handleJoin} disabled={loading}>
                {loading?<span className="spinner"/>:"JOIN"}
              </button>
            </div>
          </div>
        </div>

        <div className="text-muted text-center" style={{maxWidth:340}}>
          {MIN_PLAYERS}–{MAX_PLAYERS} players · Everyone gets a word — the impostor's is wrong.
          Drop hints, then vote out the faker.
        </div>
      </div>
    </>
  );

  // ─── LOBBY ─────────────────────────────────────────────────────────────────
  if (room.phase === "lobby") return shell(<>
    <div className="title" style={{fontSize:"1.5rem"}}>IMPOSTOR</div>

    <div className="card">
      <div className="card-title">ROOM CODE — SHARE THIS</div>
      <div className="room-code" onClick={()=>{navigator.clipboard?.writeText(roomCode); notify("📋 Copied!");}}>
        {roomCode}
      </div>
      <div className="text-muted text-center mt-2">Click to copy · Friends open the app and enter this code</div>
    </div>

    <div className="card">
      <div className="card-title">PLAYERS — {players.length}/{MAX_PLAYERS}</div>
      <div className="player-list">
        {players.map(p=>(
          <div key={p.id} className="player-item">
            <div className="player-avatar">{p.avatar}</div>
            <span className="player-name">{p.name}</span>
            {p.id===room.host && <span className="player-badge badge-host">HOST</span>}
            {p.id===playerId && p.id!==room.host && (
              <span className="player-badge" style={{background:"rgba(59,130,246,.15)",color:"var(--blue)",border:"1px solid rgba(59,130,246,.3)"}}>YOU</span>
            )}
          </div>
        ))}
      </div>

      {isHost ? (<>
        <hr className="divider"/>
        <div className="setting-row">
          <span>Hint rounds</span>
          <div className="seg">
            {[1,2,3].map(n=>(
              <button key={n} className={room.settings?.rounds===n?"on":""}
                onClick={()=>setSetting({rounds:n})}>{n}</button>
            ))}
          </div>
        </div>
        <div className="setting-row">
          <span>Impostor gets</span>
          <div className="seg">
            <button className={!room.settings?.blankImpostor?"on":""}
              onClick={()=>setSetting({blankImpostor:false})}>A wrong word</button>
            <button className={room.settings?.blankImpostor?"on":""}
              onClick={()=>setSetting({blankImpostor:true})}>No word</button>
          </div>
        </div>
        <hr className="divider"/>
        <button className="btn btn-success btn-full" onClick={startGame}
          disabled={busy || players.length<MIN_PLAYERS}>
          🚀 START GAME{players.length<MIN_PLAYERS?` (need ${MIN_PLAYERS-players.length} more)`:""}
        </button>
      </>) : (
        <div className="text-muted text-center mt-2 pulse">Waiting for host to start…</div>
      )}
    </div>

    <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
  </>);

  // ─── REVEAL ────────────────────────────────────────────────────────────────
  if (room.phase === "reveal") {
    const readyCount = Object.keys(room.ready||{}).length;
    const iAmReady   = Boolean(room.ready?.[playerId]);
    return shell(<>
      <div className="round-badge">YOUR SECRET WORD</div>

      <div className="card">
        <div className={`word-card${amImpostor && !room.words?.impostor ? " impostor":""}`}>
          <div className="word-label">
            {amImpostor && !room.words?.impostor ? "YOU ARE THE IMPOSTOR" : "EVERYONE GOT A WORD"}
          </div>
          <div className="word-value">
            {amImpostor
              ? (room.words?.impostor || "— NO WORD —")
              : room.words?.civilian}
          </div>
        </div>
        <div className="text-muted text-center mt-2" style={{marginTop:14}}>
          {amImpostor && !room.words?.impostor
            ? "Blend in. Listen to the hints and fake it."
            : impostorCount(players.length) === 1
              ? "One player is holding a different word. Don't make it obvious."
              : `${impostorCount(players.length)} players are holding a different word. Don't make it obvious.`}
        </div>
      </div>

      <div className="card">
        <div className="card-title">READY — {readyCount}/{players.length}</div>
        {iAmReady
          ? <div className="text-muted text-center pulse">Waiting for everyone else…</div>
          : <button className="btn btn-primary btn-full" onClick={markReady} disabled={busy}>
              {busy ? <span className="spinner"/> : "✅ GOT IT"}
            </button>}
      </div>

      <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
    </>);
  }

  // ─── HINT ROUNDS ───────────────────────────────────────────────────────────
  if (room.phase === "hint") {
    const submitted = Object.keys(roundHints).length;
    return shell(<>
      <div className="round-badge">ROUND {room.round} OF {room.totalRounds}</div>

      {room.round > 1 && (
        <div className="card">
          <div className="card-title">EARLIER HINTS</div>
          {Array.from({length:room.round-1},(_,i)=>i+1).map(r=>(
            <div key={r} style={{marginBottom:10}}>
              <div className="text-muted" style={{fontSize:".7rem",letterSpacing:".14em",marginBottom:4}}>ROUND {r}</div>
              {players.map(p=>(
                <div key={p.id} className="hint-row">
                  <span className="hint-author">{p.avatar} {p.name}</span>
                  <span className="hint-text">{room.hints?.[r]?.[p.id] || "—"}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="card-title">YOUR WORD</div>
        <div className="word-value text-center" style={{fontSize:"1.3rem"}}>
          {amImpostor ? (room.words?.impostor || "— NO WORD —") : room.words?.civilian}
        </div>
      </div>

      <div className="card">
        <div className="card-title">YOUR HINT — {submitted}/{players.length} IN</div>
        {iHinted ? (<>
          <div className="hint-row">
            <span className="hint-author">You said</span>
            <span className="hint-text">{roundHints[playerId]}</span>
          </div>
          <div className="text-muted text-center mt-2 pulse">Waiting for the others…</div>
        </>) : (
          <div className="stack">
            <input className="input" placeholder="One word (or up to three)…" value={hintText}
              onChange={e=>setHintText(e.target.value)} maxLength={40}
              onKeyDown={e=>e.key==="Enter"&&submitHint()}/>
            <button className="btn btn-primary btn-full" onClick={submitHint} disabled={busy}>
              {busy ? <span className="spinner"/> : "SUBMIT HINT"}
            </button>
            <div className="text-muted text-center">
              Describe your word without saying it.
            </div>
          </div>
        )}

        <hr className="divider"/>
        {players.map(p=>(
          <div key={p.id} className="hint-row">
            <span className="hint-author">{p.avatar} {p.name}</span>
            <span className={roundHints[p.id]?"hint-text":"hint-text hint-pending"}>
              {roundHints[p.id] ? (iHinted ? roundHints[p.id] : "✔ submitted") : "thinking…"}
            </span>
          </div>
        ))}
      </div>

      <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
    </>);
  }

  // ─── VOTE ──────────────────────────────────────────────────────────────────
  if (room.phase === "vote") {
    const voted = Object.keys(room.votes||{}).length;
    return shell(<>
      <div className="round-badge">WHO IS THE IMPOSTOR?</div>

      <div className="card">
        <div className="card-title">ALL HINTS</div>
        {Array.from({length:room.totalRounds},(_,i)=>i+1).map(r=>(
          <div key={r} style={{marginBottom:10}}>
            <div className="text-muted" style={{fontSize:".7rem",letterSpacing:".14em",marginBottom:4}}>ROUND {r}</div>
            {players.map(p=>(
              <div key={p.id} className="hint-row">
                <span className="hint-author">{p.avatar} {p.name}</span>
                <span className="hint-text">{room.hints?.[r]?.[p.id] || "—"}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-title">YOUR VOTE — {voted}/{players.length} IN</div>
        <div className="stack">
          {players.filter(p=>p.id!==playerId).map(p=>(
            <button key={p.id}
              className={`vote-option${myVote===p.id?" selected":""}`}
              onClick={()=>castVote(p.id)} disabled={busy || Boolean(myVote)}>
              <span>{p.avatar}</span>
              <span>{p.name}</span>
              {myVote===p.id && <span className="vote-count">your vote</span>}
            </button>
          ))}
        </div>
        {myVote && <div className="text-muted text-center mt-2 pulse">Waiting for the others…</div>}
      </div>

      <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
    </>);
  }

  // ─── IMPOSTOR'S LAST GUESS ─────────────────────────────────────────────────
  if (room.phase === "guess") {
    const caught = players.find(p=>p.id===room.ejected);
    return shell(<>
      <div className="round-badge">CAUGHT!</div>
      <div className="card">
        <div className="text-center" style={{fontSize:"1.05rem",marginBottom:8}}>
          {caught?.avatar} <strong>{caught?.name}</strong> was the impostor.
        </div>
        <div className="text-muted text-center">
          One shot at the real word — guess it right and the win is stolen.
        </div>
      </div>

      <div className="card">
        {room.ejected === playerId ? (
          <div className="stack">
            <div className="card-title">WHAT WAS THE REAL WORD?</div>
            <input className="input" placeholder="Your guess…" value={guessText}
              onChange={e=>setGuessText(e.target.value)} maxLength={40}
              onKeyDown={e=>e.key==="Enter"&&submitGuess()}/>
            <button className="btn btn-primary btn-full" onClick={submitGuess} disabled={busy}>
              {busy ? <span className="spinner"/> : "🎯 LOCK IT IN"}
            </button>
          </div>
        ) : (
          <div className="text-muted text-center pulse">
            {caught?.name} is guessing the word…
          </div>
        )}
      </div>
    </>);
  }

  // ─── OVER ──────────────────────────────────────────────────────────────────
  if (room.phase === "over") {
    const crewWon = room.winner === "crew";
    return shell(<>
      <div className={`victory ${crewWon?"victory-crewmate":"victory-impostor"}`} style={{textAlign:"center"}}>
        <div className="victory-title" style={{fontSize:"1.6rem",fontWeight:900,fontFamily:"Orbitron,monospace"}}>
          {crewWon ? "CREW WINS" : "IMPOSTOR WINS"}
        </div>
      </div>

      <div className="card">
        <div className="card-title">THE WORDS</div>
        <div className="reveal-line"><span className="tag-crew">CREW</span><span>{room.words?.civilian}</span></div>
        <div className="reveal-line">
          <span className="tag-imp">IMPOSTOR</span>
          <span>{room.words?.impostor || "— no word —"}</span>
        </div>
        {room.guess && (
          <div className="reveal-line">
            <span className="text-muted">GUESSED</span><span>{room.guess}</span>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">WHO WAS WHO</div>
        {players.map(p=>(
          <div key={p.id} className="reveal-line">
            <span>{p.avatar}</span>
            <span style={{flex:1}}>{p.name}</span>
            <span className={room.roles?.[p.id]==="impostor"?"tag-imp":"tag-crew"}>
              {room.roles?.[p.id]==="impostor"?"IMPOSTOR":"CREW"}
            </span>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-title">ALL HINTS</div>
        {Array.from({length:room.totalRounds||1},(_,i)=>i+1).map(r=>(
          <div key={r} style={{marginBottom:10}}>
            <div className="text-muted" style={{fontSize:".7rem",letterSpacing:".14em",marginBottom:4}}>ROUND {r}</div>
            {players.map(p=>(
              <div key={p.id} className="hint-row">
                <span className="hint-author">{p.avatar} {p.name}</span>
                <span className="hint-text">{room.hints?.[r]?.[p.id] || "—"}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      {isHost
        ? <button className="btn btn-success btn-full" onClick={playAgain} disabled={busy}>🔄 PLAY AGAIN</button>
        : <div className="text-muted text-center pulse">Waiting for the host to restart…</div>}
      <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
    </>);
  }

  return shell(<div className="text-muted text-center pulse">Syncing…</div>);
}
