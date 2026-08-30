import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  fetchRoom, fetchRoomResult, createRoom, mutateRoom, deleteRoom,
  fetchEvents, putEvent, deleteEvents,
  subscribeRoom, subscribeEvents, describeError, configError,
} from "./supabase.js";
import { nextWordPair } from "./words.js";
import {
  impostorCount, rosterFrom, seatIndex, readyFrom, hintsFrom, votesFrom,
  tallyVotes, applyVerdict, nextAdvance,
} from "./derive.js";
import { useInstallPrompt } from "./pwa.js";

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
  .player-name { flex:1; font-size:.9rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .player-badge { font-size:.65rem; padding:2px 8px; border-radius:4px; letter-spacing:.1em; }
  .badge-host  { background:rgba(234,179,8,.2);  color:var(--yellow); border:1px solid rgba(234,179,8,.3); }

  /* Rooms run to 100 players, so every roster is a scroll box, not a wall. */
  .scroll-list { max-height:320px; overflow-y:auto; padding-right:4px; }
  .scroll-list::-webkit-scrollbar { width:6px; }
  .scroll-list::-webkit-scrollbar-thumb { background:var(--border); border-radius:3px; }

  .room-code {
    font-family:'Orbitron',monospace; font-size:2rem; font-weight:900; letter-spacing:.3em;
    color:var(--yellow); text-align:center; padding:16px;
    background:var(--panel); border-radius:8px; border:1px solid rgba(234,179,8,.3);
    cursor:pointer; transition:all .2s;
  }
  .room-code:hover { background:rgba(234,179,8,.08); }

  .notification {
    position:fixed; top:20px; left:50%; transform:translateX(-50%);
    background:var(--surface); border:1px solid var(--border); border-radius:8px;
    padding:12px 20px; font-size:.85rem; z-index:100; max-width:90vw; text-align:center;
    animation:slideDown .3s ease, fadeOut .3s ease 2.9s forwards;
  }
  @keyframes slideDown { from{transform:translateX(-50%) translateY(-20px);opacity:0} to{transform:translateX(-50%) translateY(0);opacity:1} }
  @keyframes fadeOut   { to{opacity:0} }

  .divider { border:none; border-top:1px solid var(--border); margin:16px 0; }
  .stack   { display:flex; flex-direction:column; gap:12px; }
  .row     { display:flex; gap:10px; }
  .row > * { flex:1; }
  .text-center { text-align:center; }
  .text-muted  { color:var(--muted); font-size:.8rem; }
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
  /* Talk-it-out mode: the word is the entire screen, readable at arm's length. */
  .word-value.huge { font-size:clamp(2.4rem,11vw,4rem); }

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
  .hint-author { font-size:.78rem; color:var(--muted); flex:0 0 34%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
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
  .seg { display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end; }
  .seg button {
    padding:5px 11px; border-radius:7px; font-size:.75rem; cursor:pointer;
    background:var(--surface); border:1px solid var(--border); color:var(--muted); font:inherit;
  }
  .seg button.on { border-color:var(--blue); color:#fff; background:rgba(59,130,246,.16); }

  .mode-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
  .mode-card {
    text-align:left; padding:13px 14px; border-radius:10px; cursor:pointer;
    background:var(--panel); border:1px solid var(--border); color:inherit; font:inherit;
    transition:border-color .15s, background .15s;
  }
  .mode-card:hover:not(:disabled) { border-color:rgba(99,102,241,.5); }
  .mode-card.on { border-color:var(--blue); background:rgba(59,130,246,.12); }
  .mode-card:disabled { opacity:.5; cursor:not-allowed; }
  .mode-name { font-family:Orbitron,monospace; font-size:.75rem; font-weight:700; letter-spacing:.08em; margin-bottom:5px; }
  .mode-desc { font-size:.72rem; color:var(--muted); line-height:1.45; }

  .progress { background:var(--border); border-radius:4px; height:6px; overflow:hidden; margin-top:10px; }
  .progress-fill { background:linear-gradient(90deg,var(--blue),var(--purple)); height:100%; transition:width .4s; }

  .install-bar {
    display:flex; align-items:center; gap:12px; width:100%; max-width:420px;
    padding:12px 14px; border-radius:10px; font-size:.8rem;
    background:var(--surface); border:1px solid var(--border);
  }
  .install-bar .grow { flex:1; line-height:1.45; }
  .install-x {
    background:none; border:none; color:var(--muted); cursor:pointer;
    font-size:1.1rem; line-height:1; padding:4px 6px; flex:0 0 auto;
  }
  .install-x:hover { color:var(--text); }

  .reveal-line { display:flex; gap:8px; align-items:center; padding:7px 0; font-size:.88rem; }
  .tag-imp  { color:var(--red); font-weight:700; }
  .tag-crew { color:var(--green); font-weight:700; }
  .victory-title { font-family:'Orbitron',monospace; font-size:1.8rem; font-weight:900; margin-bottom:8px; }
`;

// ─── Constants ───────────────────────────────────────────────────────────────
// Two ways to play, with very different ceilings.
//
// Typed hints make everyone wait for the slowest typist, so the limit is
// patience, not the database. Talk-it-out mode has no typing at all: you join,
// you read your word, and the hinting happens out loud in the room you are
// standing in. Each player writes twice all game (join, vote), so it scales to
// a crowd.
const MODES = {
  hints: {
    label: "Typed hints",
    blurb: "Everyone types a short hint each round, then votes.",
    max: 30,
  },
  silent: {
    label: "Talk it out",
    blurb: "No typing. Read your word, say your hints out loud, then vote.",
    max: 100,
  },
};
const DEFAULT_MODE = "hints";
const MIN_PLAYERS = 3;
const modeOf = (room) => MODES[room?.settings?.mode] ? room.settings.mode : DEFAULT_MODE;
const capOf = (mode) => MODES[mode]?.max ?? MODES[DEFAULT_MODE].max;

// Enough for a full typed-hints room to be unique. Talk-it-out rooms can run
// past this and start cycling — names are what actually identify people there.
const AVATARS = [
  "👨‍🚀","👩‍🚀","🧑‍🚀","👽","🤖","🛸","🦾","🧬","🌌","🪐",
  "☄️","🌠","🔭","⭐","🌙","⚡","👾","🛰️","🌞","🦿",
  "🧿","🔮","🎇","🦊","🐼","🐨","🐯","🦁","🐸","🐵",
  "🦉","🦄","🐝","🐳","🦋","🌵","🍄","🌻","🍁","🎈",
  "🎨","🎭","🎸","🥁","🎺","🪄","🧭","⚓","🛎️","🔥",
  "❄️","🌊","🍀","🎲","🃏","🎯","🏆","👑","💎","🕹️",
  "📡","🧊","🪁","🎳",
];

// How many recent words to keep out of the next draw.
const RECENT_MEMORY = 30;

const genCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const genId   = () => Math.random().toString(36).slice(2, 10);
const shuffle = (arr) => [...arr].sort(() => Math.random() - .5);
const norm    = (s) => (s || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");

// Shared empty object. Handing back a fresh `{}` for a round with no hints yet
// would give every render a new identity, and the effect that advances the
// phase would cancel its own timer before it ever fired.
const NO_HINTS = {};

// ─── Stars ───────────────────────────────────────────────────────────────────
function Stars() {
  const stars = useMemo(() => Array.from({ length: 60 }, (_, i) => ({
    id: i, size: Math.random() * 2.5 + .5,
    top: Math.random() * 100, left: Math.random() * 100,
    delay: Math.random() * 5, dur: Math.random() * 3 + 2,
    opacity: Math.random() * .6 + .1,
  })), []);
  return (
    <div className="stars">
      {stars.map(s => (
        <div key={s.id} className="star" style={{
          width: s.size, height: s.size, top: `${s.top}%`, left: `${s.left}%`,
          "--d": `${s.dur}s`, animationDelay: `${s.delay}s`, opacity: s.opacity,
        }}/>
      ))}
    </div>
  );
}

// ─── App ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [playerId]                     = useState(() => genId());
  const [playerName, setPlayerName]    = useState("");
  const [joinCode,   setJoinCode]      = useState("");
  const [roomCode,   setRoomCode]      = useState("");
  const [room,       setRoom]          = useState(null);
  const [events,     setEvents]        = useState([]);
  const [joined,     setJoined]        = useState(false);
  const [notification, setNotification]= useState(null);
  const [loading,    setLoading]       = useState(false);
  const [busy,       setBusy]          = useState(false);
  const [hintText,   setHintText]      = useState("");
  const [guessText,  setGuessText]     = useState("");
  const [voteFilter, setVoteFilter]    = useState("");
  const install = useInstallPrompt();

  const roomRef      = useRef(null);
  const eventsRef    = useRef(new Map());   // row id -> row
  const pollSeqRef   = useRef(0);
  const advancingRef = useRef("");
  const countRef     = useRef(0);   // room size, for the poll's backoff

  const notify = useCallback((msg) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3400);
  }, []);

  useEffect(() => { if (configError) notify(configError); }, [notify]);

  // ── Local mirrors of the two tables ────────────────────────────────────────
  const applyRoom = useCallback((next) => {
    if (!next) return;
    const prev = roomRef.current;
    if (prev && JSON.stringify(prev) === JSON.stringify(next)) return;
    roomRef.current = next;
    setRoom(next);
  }, []);

  const flushEvents = useCallback(() => {
    setEvents([...eventsRef.current.values()].sort((a, b) => a.id - b.id));
  }, []);

  // Wholesale replace, from a poll or the initial load. The server is the truth;
  // realtime deltas layer on top of this.
  const replaceEvents = useCallback((rows) => {
    eventsRef.current = new Map(rows.map(r => [r.id, r]));
    flushEvents();
  }, [flushEvents]);

  const upsertEvent = useCallback((row) => {
    if (!row?.id) return;
    eventsRef.current.set(row.id, row);
    flushEvents();
  }, [flushEvents]);

  const removeEvent = useCallback((row) => {
    if (!row?.id) return;
    if (eventsRef.current.delete(row.id)) flushEvents();
  }, [flushEvents]);

  // ── Sync ───────────────────────────────────────────────────────────────────
  // Realtime carries the round-to-round traffic; the poll is a safety net for a
  // dropped subscription.
  //
  // The two are separate effects on purpose. The poll's interval grows with the
  // room — a hundred players polling every two seconds is fifty reads a second
  // for no benefit — and if the subscriptions shared that dependency they would
  // be torn down and rebuilt on every single join.
  useEffect(() => {
    if (!joined || !roomCode) return;
    const unsubRoom = subscribeRoom(roomCode, applyRoom);
    const unsubEvents = subscribeEvents(roomCode, { onUpsert: upsertEvent, onDelete: removeEvent });
    return () => { unsubRoom(); unsubEvents(); };
  }, [joined, roomCode, applyRoom, upsertEvent, removeEvent]);

  useEffect(() => {
    if (!joined || !roomCode) return;
    let stopped = false;

    // Re-arms itself rather than using a fixed interval, so the delay can track
    // the room size without the effect restarting — a restarting timer in a
    // lobby that people are still joining would never actually fire.
    const tick = async () => {
      const seq = ++pollSeqRef.current;
      const [state, { events: rows, error }] = await Promise.all([
        fetchRoom(roomCode),
        fetchEvents(roomCode),
      ]);
      // A slow response that lost its race would otherwise resurrect rows the
      // newer answer already dropped.
      if (stopped || seq !== pollSeqRef.current) return;
      if (state) applyRoom(state);
      if (!error) replaceEvents(rows);
      schedule();
    };

    let timer;
    const schedule = () => {
      if (stopped) return;
      timer = setTimeout(tick, Math.min(8000, 2200 + countRef.current * 60));
    };
    schedule();

    return () => { stopped = true; clearTimeout(timer); };
  }, [joined, roomCode, applyRoom, replaceEvents]);

  useEffect(() => { setHintText(""); }, [room?.round, room?.phase]);
  useEffect(() => { setVoteFilter(""); }, [room?.phase]);

  // ── Derived room view ──────────────────────────────────────────────────────
  const players      = useMemo(() => rosterFrom(events, AVATARS), [events]);
  const readySet     = useMemo(() => readyFrom(events), [events]);
  const hintsByRound = useMemo(() => hintsFrom(events), [events]);
  const votes        = useMemo(() => votesFrom(events), [events]);

  useEffect(() => { countRef.current = players.length; }, [players.length]);

  const mode      = modeOf(room);
  const cap       = capOf(mode);
  const isHost    = room?.host === playerId;
  const myRole    = room?.roles?.[playerId];
  const amImpostor = myRole === "impostor";
  const roundKey  = String(room?.round ?? 1);
  const roundHints = useMemo(
    () => hintsByRound[roundKey] ?? NO_HINTS,
    [hintsByRound, roundKey],
  );
  const iHinted   = Boolean(roundHints[playerId]);
  const myVote    = votes[playerId];
  const inRoom    = players.some(p => p.id === playerId);

  const myWord = amImpostor
    ? (room?.words?.impostor || "— NO WORD —")
    : room?.words?.civilian;

  // ── Phase advancement ──────────────────────────────────────────────────────
  const advance = useMemo(
    () => (inRoom
      ? nextAdvance(room, { mode, players, readySet, hints: roundHints, votes })
      : null),
    [room, inRoom, players, mode, readySet, roundHints, votes],
  );

  // Each attempt runs once. Cleared on failure so a dropped write is retried,
  // and reset whenever the phase moves so a second game can reuse the keys.
  const advanceRef = useRef(null);
  useEffect(() => { advanceRef.current = advance; });

  useEffect(() => { advancingRef.current = ""; }, [room?.phase, room?.round]);

  const advanceKey = advance?.key ?? "";
  useEffect(() => {
    if (!advanceKey) return;
    // The host goes first; everyone else waits a jittered moment so a big room
    // doesn't send a hundred redundant writes at the same instant. Whoever wins
    // the swap, the rest read the new phase and stand down.
    const delay = isHost ? 0 : 300 + Math.random() * Math.min(2500, players.length * 60);
    const timer = setTimeout(async () => {
      const step = advanceRef.current;
      if (!step || advancingRef.current === step.key) return;
      advancingRef.current = step.key;
      const { ok } = await mutateRoom(roomCode, step.apply);
      if (!ok) advancingRef.current = "";
    }, delay);
    return () => clearTimeout(timer);
  }, [advanceKey, isHost, players.length, roomCode]);

  // ── Create / join ──────────────────────────────────────────────────────────
  async function handleCreate() {
    const name = playerName.trim();
    if (!name) { notify("Enter your name first!"); return; }
    setLoading(true);

    const code = genCode();
    const state = {
      code, host: playerId, phase: "lobby",
      settings: { mode: DEFAULT_MODE, rounds: 2, blankImpostor: false, voting: true },
      recent: [],
      log: ["🚀 Room created. Share the code!"],
    };

    const { ok, error } = await createRoom(code, state);
    if (!ok) { notify(error); setLoading(false); return; }

    const { ok: joinedOk, error: joinError } =
      await putEvent(code, { playerId, kind: "join", value: name });
    if (!joinedOk) {
      await deleteRoom(code);           // don't strand an empty room nobody can enter
      notify(joinError);
      setLoading(false);
      return;
    }

    const { events: rows } = await fetchEvents(code);
    setRoomCode(code);
    applyRoom({ ...state, rev: 0 });
    replaceEvents(rows);
    setJoined(true);
    setLoading(false);
  }

  async function handleJoin() {
    const code = joinCode.trim().toUpperCase();
    if (!code) { notify("Enter a room code!"); return; }
    setLoading(true);

    const { state, error } = await fetchRoomResult(code);
    if (!state) {
      notify(error?.code === "PGRST116" ? "Room not found!" : describeError(error));
      setLoading(false); return;
    }

    // Talk-it-out rooms are meant to fill up fast in person, so a name is
    // optional there — you get "Player 12" and can start reading your word.
    const roomMode = modeOf(state);
    const name = playerName.trim();
    if (!name && roomMode !== "silent") {
      notify("Enter your name first!"); setLoading(false); return;
    }

    const { events: before } = await fetchEvents(code);
    const alreadyIn = before.some(e => e.kind === "join" && e.player_id === playerId);

    if (state.phase !== "lobby" && !alreadyIn) {
      notify("That game already started!"); setLoading(false); return;
    }

    const { ok, error: writeError } = await putEvent(code, { playerId, kind: "join", value: name });
    if (!ok) { notify(writeError); setLoading(false); return; }

    // Capacity is checked after the write, not before. Joins no longer go
    // through a compare-and-swap — that is the point, it's what makes them
    // cheap — so two people can pass a "room is full?" test at the same
    // instant. Instead everybody re-reads and agrees on join order by database
    // id, and anyone past the cap withdraws. Deterministic: every client picks
    // the same first `cap` players.
    const { events: after } = await fetchEvents(code);
    const seat = seatIndex(after, playerId);
    if (seat < 0 || seat >= capOf(roomMode)) {
      await deleteEvents(code, { playerId });
      notify("Room is full!"); setLoading(false); return;
    }

    setRoomCode(code);
    applyRoom(state);
    replaceEvents(after);
    setJoined(true);
    setLoading(false);
  }

  // ── Host controls ──────────────────────────────────────────────────────────
  async function setSetting(patch) {
    await mutateRoom(roomCode, (s) => {
      if (s.host !== playerId || s.phase !== "lobby") return null;
      return { ...s, settings: { ...s.settings, ...patch } };
    });
  }

  async function startGame() {
    if (players.length < MIN_PLAYERS) {
      notify(`Need at least ${MIN_PLAYERS} players!`); return;
    }
    setBusy(true);

    // The word lookup is a network call, so it happens before the swap — the
    // updater has to stay synchronous, and it can be retried.
    const { civilian, impostor, source } = await nextWordPair({
      avoid: room?.recent ?? [],
      useApi: room?.settings?.freshWords !== false,
    });

    const roster = players;
    const { ok, error } = await mutateRoom(roomCode, (s) => {
      if (s.host !== playerId || s.phase !== "lobby") return null;

      const impCount = impostorCount(roster.length);
      const roles = {};
      shuffle(roster).forEach((p, i) => { roles[p.id] = i < impCount ? "impostor" : "crew"; });

      const silent = modeOf(s) === "silent";
      const rounds = silent ? 0 : (s.settings?.rounds ?? 2);

      return {
        ...s,
        phase: "reveal", roles,
        round: 1, totalRounds: rounds,
        words: { civilian, impostor: s.settings?.blankImpostor ? null : impostor },
        recent: [civilian, ...(s.recent ?? [])].slice(0, RECENT_MEMORY),
        ejected: null, guess: null, winner: null,
        log: [...(s.log ?? []), "🎬 Words dealt — check yours!"],
      };
    });

    setBusy(false);
    if (!ok) notify(error);
    else if (source === "local") {
      // Worth surfacing: it means the word API was unreachable, so the pool is
      // the built-in one until the network recovers.
      console.info("[words] used the built-in pairs — the word API was unreachable");
    }
  }

  // Talk-it-out mode has nothing to wait for, so the host drives the pace.
  async function hostSetPhase(from, to, line) {
    setBusy(true);
    await mutateRoom(roomCode, (s) => {
      if (s.host !== playerId || s.phase !== from) return null;
      s.phase = to;
      if (line) s.log = [...(s.log ?? []), line];
      return s;
    });
    setBusy(false);
  }

  // Escape hatch for a room where somebody wandered off mid-round. Without it a
  // single absentee freezes everyone.
  async function hostForceVote() {
    setBusy(true);
    await mutateRoom(roomCode, (s) => {
      if (s.host !== playerId || s.phase !== "hint") return null;
      s.phase = "vote";
      s.log = [...(s.log ?? []), "🗳️ Host opened the vote early"];
      return s;
    });
    setBusy(false);
  }

  async function hostCloseVote() {
    const result = tallyVotes(votes, players);
    if (!result.ejected) { notify("No clear majority yet."); return; }
    setBusy(true);
    const roster = players;
    await mutateRoom(roomCode, (s) => {
      if (s.host !== playerId) return null;
      return applyVerdict(s, result, roster);
    });
    setBusy(false);
  }

  // ── Player actions ─────────────────────────────────────────────────────────
  async function markReady() {
    setBusy(true);
    const { ok, event, error } = await putEvent(roomCode, { playerId, kind: "ready", value: "1" });
    if (ok && event) upsertEvent(event); else if (!ok) notify(error);
    setBusy(false);
  }

  async function submitHint() {
    const text = hintText.trim();
    if (!text) { notify("Type a hint first!"); return; }
    if (text.split(/\s+/).length > 3) { notify("Keep it to 3 words or fewer!"); return; }
    setBusy(true);
    const { ok, event, error } = await putEvent(roomCode, {
      round: room.round, playerId, kind: "hint", value: text,
    });
    if (ok && event) upsertEvent(event); else if (!ok) notify(error);
    setBusy(false);
  }

  async function castVote(targetId) {
    setBusy(true);
    const { ok, event, error } = await putEvent(roomCode, {
      playerId, kind: "vote", value: targetId,
    });
    if (ok && event) upsertEvent(event); else if (!ok) notify(error);
    setBusy(false);
  }

  async function submitGuess() {
    const text = guessText.trim();
    if (!text) { notify("Type your guess!"); return; }
    setBusy(true);
    await mutateRoom(roomCode, (s) => {
      if (s.phase !== "guess") return null;
      const right = norm(text) === norm(s.words?.civilian);
      s.guess = text;
      s.winner = right ? "impostor" : "crew";
      s.phase = "over";
      s.log = [...(s.log ?? []),
        right ? "🎯 Guessed it — impostor steals the win!" : "🛡️ Wrong guess — crew wins!"];
      return s;
    });
    setBusy(false);
    setGuessText("");
  }

  async function playAgain() {
    setBusy(true);
    // Clear the round's events but keep everyone seated.
    await deleteEvents(roomCode, { kinds: ["ready", "hint", "vote"] });
    await mutateRoom(roomCode, (s) => {
      if (s.host !== playerId) return null;
      return {
        ...s, phase: "lobby", roles: {},
        round: 1, words: null, ejected: null, guess: null, winner: null,
        log: ["🔄 New round — waiting for the host"],
      };
    });
    const { events: rows } = await fetchEvents(roomCode);
    replaceEvents(rows);
    setBusy(false);
  }

  async function leaveRoom() {
    if (roomCode) {
      await deleteEvents(roomCode, { playerId });
      const { events: rest } = await fetchEvents(roomCode);
      const remaining = rest.filter(e => e.kind === "join");

      if (remaining.length === 0) {
        await deleteRoom(roomCode);
      } else {
        await mutateRoom(roomCode, (s) => {
          // Hand the room over rather than leaving it hostless.
          if (s.host !== playerId) return null;
          s.host = remaining[0].player_id;
          s.log = [...(s.log ?? []), "👋 The host left — you're in charge now"];
          return s;
        });
      }
    }
    roomRef.current = null;
    eventsRef.current = new Map();
    advancingRef.current = "";
    setJoined(false); setRoom(null); setEvents([]); setRoomCode("");
    setHintText(""); setGuessText("");
  }

  // ─── Chrome ────────────────────────────────────────────────────────────────
  const shell = (body) => (
    <>
      <style>{CSS}</style>
      <Stars/>
      {notification && <div className="notification">{notification}</div>}
      <div className="app" style={{ position: "relative", zIndex: 1, gap: 16, paddingTop: 40 }}>{body}</div>
    </>
  );

  const roster = (extra) => (
    <div className="player-list scroll-list">
      {players.map(p => (
        <div key={p.id} className="player-item">
          <div className="player-avatar">{p.avatar}</div>
          <span className="player-name">{p.name}</span>
          {extra?.(p)}
          {p.id === room.host && <span className="player-badge badge-host">HOST</span>}
          {p.id === playerId && p.id !== room.host && (
            <span className="player-badge" style={{ background: "rgba(59,130,246,.15)", color: "var(--blue)", border: "1px solid rgba(59,130,246,.3)" }}>YOU</span>
          )}
        </div>
      ))}
    </div>
  );

  const hintTable = (upto) => Array.from({ length: upto }, (_, i) => i + 1).map(r => (
    <div key={r} style={{ marginBottom: 10 }}>
      <div className="text-muted" style={{ fontSize: ".7rem", letterSpacing: ".14em", marginBottom: 4 }}>ROUND {r}</div>
      {players.map(p => (
        <div key={p.id} className="hint-row">
          <span className="hint-author">{p.avatar} {p.name}</span>
          <span className="hint-text">{hintsByRound[r]?.[p.id] || "—"}</span>
        </div>
      ))}
    </div>
  ));

  // ─── HOME ──────────────────────────────────────────────────────────────────
  if (!joined || !room) return (
    <>
      <style>{CSS}</style>
      <Stars/>
      {notification && <div className="notification">{notification}</div>}
      <div className="app" style={{ position: "relative", zIndex: 1, gap: 24, paddingTop: 60, justifyContent: "center", minHeight: "100vh" }}>
        <div style={{ textAlign: "center", marginBottom: 8 }}>
          <div className="title">IMPOSTOR</div>
          <div className="subtitle" style={{ marginTop: 8 }}>ONE OF YOU HAS THE WRONG WORD</div>
        </div>

        <div className="card" style={{ maxWidth: 420 }}>
          <div className="card-title">IDENTIFY YOURSELF</div>
          <div className="stack">
            <input className="input" placeholder="Your name, crewmate…" value={playerName}
              onChange={e => setPlayerName(e.target.value)} maxLength={16}
              onKeyDown={e => e.key === "Enter" && handleCreate()}/>

            <button className="btn btn-primary btn-full" onClick={handleCreate} disabled={loading}>
              {loading ? <span className="spinner"/> : "🚀 CREATE ROOM"}
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: 12, color: "var(--muted)", fontSize: ".75rem" }}>
              <div style={{ flex: 1, borderTop: "1px solid var(--border)" }}/>OR JOIN
              <div style={{ flex: 1, borderTop: "1px solid var(--border)" }}/>
            </div>

            <div className="row">
              <input className="input" placeholder="ROOM CODE" value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())} maxLength={6}
                style={{ textTransform: "uppercase", letterSpacing: ".2em", fontFamily: "Orbitron,monospace" }}
                onKeyDown={e => e.key === "Enter" && handleJoin()}/>
              <button className="btn btn-ghost" style={{ flex: "0 0 auto", padding: "0 20px" }} onClick={handleJoin} disabled={loading}>
                {loading ? <span className="spinner"/> : "JOIN"}
              </button>
            </div>
          </div>
        </div>

        {/* Only offered on the way in — never on top of a game in progress. */}
        {install.mode === "prompt" && (
          <div className="install-bar">
            <span className="grow">Add Impostor to your home screen for one-tap games.</span>
            <button className="btn btn-primary btn-sm" onClick={install.promptInstall}>Install</button>
            <button className="install-x" onClick={install.dismiss} aria-label="Dismiss">×</button>
          </div>
        )}
        {install.mode === "ios" && (
          <div className="install-bar">
            <span className="grow">
              Add to your home screen: tap <strong>Share</strong> below, then
              <strong> Add to Home Screen</strong>.
            </span>
            <button className="install-x" onClick={install.dismiss} aria-label="Dismiss">×</button>
          </div>
        )}

        <div className="text-muted text-center" style={{ maxWidth: 340 }}>
          {MIN_PLAYERS}–{MODES.silent.max} players · Everyone gets a word — the impostor's is
          wrong. Drop hints, then vote out the faker.
        </div>
      </div>
    </>
  );

  // ─── LOBBY ─────────────────────────────────────────────────────────────────
  if (room.phase === "lobby") return shell(<>
    <div className="title" style={{ fontSize: "1.5rem" }}>IMPOSTOR</div>

    <div className="card">
      <div className="card-title">ROOM CODE — SHARE THIS</div>
      <div className="room-code" onClick={() => { navigator.clipboard?.writeText(roomCode); notify("📋 Copied!"); }}>
        {roomCode}
      </div>
      <div className="text-muted text-center mt-2">Click to copy · Friends open the app and enter this code</div>
    </div>

    <div className="card">
      <div className="card-title">PLAYERS — {players.length}/{cap}</div>
      {roster()}

      {isHost ? (<>
        <hr className="divider"/>

        <div className="text-muted" style={{ fontSize: ".7rem", letterSpacing: ".14em", marginBottom: 8 }}>HOW YOU PLAY</div>
        <div className="mode-grid">
          {Object.entries(MODES).map(([key, m]) => (
            <button key={key} className={`mode-card${mode === key ? " on" : ""}`}
              disabled={players.length > m.max}
              onClick={() => setSetting({ mode: key })}>
              <div className="mode-name">{m.label}</div>
              <div className="mode-desc">{m.blurb}</div>
              <div className="mode-desc" style={{ marginTop: 5 }}>Up to {m.max} players</div>
            </button>
          ))}
        </div>

        <hr className="divider"/>
        {mode === "hints" ? (
          <div className="setting-row">
            <span>Hint rounds</span>
            <div className="seg">
              {[1, 2, 3].map(n => (
                <button key={n} className={room.settings?.rounds === n ? "on" : ""}
                  onClick={() => setSetting({ rounds: n })}>{n}</button>
              ))}
            </div>
          </div>
        ) : (
          <div className="setting-row">
            <span>Finish with</span>
            <div className="seg">
              <button className={room.settings?.voting !== false ? "on" : ""}
                onClick={() => setSetting({ voting: true })}>A vote in the app</button>
              <button className={room.settings?.voting === false ? "on" : ""}
                onClick={() => setSetting({ voting: false })}>Just the reveal</button>
            </div>
          </div>
        )}
        <div className="setting-row">
          <span>Impostor gets</span>
          <div className="seg">
            <button className={!room.settings?.blankImpostor ? "on" : ""}
              onClick={() => setSetting({ blankImpostor: false })}>A wrong word</button>
            <button className={room.settings?.blankImpostor ? "on" : ""}
              onClick={() => setSetting({ blankImpostor: true })}>No word</button>
          </div>
        </div>
        <div className="setting-row">
          <span>Words</span>
          <div className="seg">
            <button className={room.settings?.freshWords !== false ? "on" : ""}
              onClick={() => setSetting({ freshWords: true })}>From the web</button>
            <button className={room.settings?.freshWords === false ? "on" : ""}
              onClick={() => setSetting({ freshWords: false })}>Built-in</button>
          </div>
        </div>

        <hr className="divider"/>
        <button className="btn btn-success btn-full" onClick={startGame}
          disabled={busy || players.length < MIN_PLAYERS}>
          {busy ? <span className="spinner"/> : <>🚀 START GAME{players.length < MIN_PLAYERS ? ` (need ${MIN_PLAYERS - players.length} more)` : ""}</>}
        </button>
      </>) : (
        <div className="text-muted text-center mt-2 pulse">Waiting for host to start…</div>
      )}
    </div>

    <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
  </>);

  // ─── REVEAL ────────────────────────────────────────────────────────────────
  if (room.phase === "reveal") {
    const silent = mode === "silent";
    const readyCount = players.reduce((n, p) => n + (readySet.has(p.id) ? 1 : 0), 0);
    const iAmReady = readySet.has(playerId);
    const impostors = impostorCount(players.length);

    return shell(<>
      <div className="round-badge">YOUR SECRET WORD</div>

      <div className="card">
        <div className={`word-card${amImpostor && !room.words?.impostor ? " impostor" : ""}`}>
          <div className="word-label">
            {amImpostor && !room.words?.impostor ? "YOU ARE THE IMPOSTOR" : "EVERYONE GOT A WORD"}
          </div>
          <div className={`word-value${silent ? " huge" : ""}`}>{myWord}</div>
        </div>
        <div className="text-muted text-center" style={{ marginTop: 14 }}>
          {amImpostor && !room.words?.impostor
            ? "Blend in. Listen to the hints and fake it."
            : impostors === 1
              ? "One player is holding a different word. Don't make it obvious."
              : `${impostors} players are holding a different word. Don't make it obvious.`}
        </div>
      </div>

      {silent ? (
        <div className="card">
          <div className="card-title">TALK IT OUT</div>
          <div className="text-muted text-center">
            Nothing to type. Go round the group saying one word that describes yours,
            then the host opens the vote.
          </div>
          {isHost && (
            <button className="btn btn-primary btn-full" style={{ marginTop: 16 }} disabled={busy}
              onClick={() => hostSetPhase("reveal", "discuss", "💬 Hints out loud — go!")}>
              {busy ? <span className="spinner"/> : "EVERYONE'S READ IT →"}
            </button>
          )}
        </div>
      ) : (
        <div className="card">
          <div className="card-title">READY — {readyCount}/{players.length}</div>
          <div className="progress">
            <div className="progress-fill" style={{ width: `${players.length ? (readyCount / players.length) * 100 : 0}%` }}/>
          </div>
          <div style={{ marginTop: 16 }}>
            {iAmReady
              ? <div className="text-muted text-center pulse">Waiting for everyone else…</div>
              : <button className="btn btn-primary btn-full" onClick={markReady} disabled={busy}>
                  {busy ? <span className="spinner"/> : "✅ GOT IT"}
                </button>}
          </div>
        </div>
      )}

      <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
    </>);
  }

  // ─── DISCUSS (talk-it-out only) ────────────────────────────────────────────
  if (room.phase === "discuss") return shell(<>
    <div className="round-badge">HINTS OUT LOUD</div>

    <div className="card">
      <div className="word-card">
        <div className="word-label">YOUR WORD</div>
        <div className="word-value huge">{myWord}</div>
      </div>
    </div>

    <div className="card">
      <div className="card-title">{players.length} PLAYERS</div>
      <div className="text-muted text-center">
        Go round the group. One word each, out loud. When you've all had a turn,
        the host opens the vote.
      </div>
      {isHost && (
        <button className="btn btn-primary btn-full" style={{ marginTop: 16 }} disabled={busy}
          onClick={() => hostSetPhase("discuss", room.settings?.voting === false ? "over" : "vote",
            room.settings?.voting === false ? "🎭 Host revealed the answer" : "🗳️ Voting is open!")}>
          {busy ? <span className="spinner"/> : room.settings?.voting === false ? "REVEAL THE ANSWER →" : "OPEN THE VOTE →"}
        </button>
      )}
      {!isHost && <div className="text-muted text-center mt-2 pulse">Waiting for the host…</div>}
    </div>

    <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
  </>);

  // ─── HINT ROUNDS ───────────────────────────────────────────────────────────
  if (room.phase === "hint") {
    const submitted = players.reduce((n, p) => n + (roundHints[p.id] ? 1 : 0), 0);
    return shell(<>
      <div className="round-badge">ROUND {room.round} OF {room.totalRounds}</div>

      {room.round > 1 && (
        <div className="card">
          <div className="card-title">EARLIER HINTS</div>
          <div className="scroll-list">{hintTable(room.round - 1)}</div>
        </div>
      )}

      <div className="card">
        <div className="card-title">YOUR WORD</div>
        <div className="word-value text-center" style={{ fontSize: "1.3rem" }}>{myWord}</div>
      </div>

      <div className="card">
        <div className="card-title">YOUR HINT — {submitted}/{players.length} IN</div>
        <div className="progress">
          <div className="progress-fill" style={{ width: `${players.length ? (submitted / players.length) * 100 : 0}%` }}/>
        </div>

        <div style={{ marginTop: 16 }}>
          {iHinted ? (<>
            <div className="hint-row">
              <span className="hint-author">You said</span>
              <span className="hint-text">{roundHints[playerId]}</span>
            </div>
            <div className="text-muted text-center mt-2 pulse">Waiting for the others…</div>
          </>) : (
            <div className="stack">
              <input className="input" placeholder="One word (or up to three)…" value={hintText}
                onChange={e => setHintText(e.target.value)} maxLength={40}
                onKeyDown={e => e.key === "Enter" && submitHint()}/>
              <button className="btn btn-primary btn-full" onClick={submitHint} disabled={busy}>
                {busy ? <span className="spinner"/> : "SUBMIT HINT"}
              </button>
              <div className="text-muted text-center">Describe your word without saying it.</div>
            </div>
          )}
        </div>

        <hr className="divider"/>
        <div className="scroll-list">
          {players.map(p => (
            <div key={p.id} className="hint-row">
              <span className="hint-author">{p.avatar} {p.name}</span>
              <span className={roundHints[p.id] ? "hint-text" : "hint-text hint-pending"}>
                {roundHints[p.id] ? (iHinted ? roundHints[p.id] : "✔ submitted") : "thinking…"}
              </span>
            </div>
          ))}
        </div>

        {isHost && submitted < players.length && (
          <button className="btn btn-ghost btn-sm btn-full" style={{ marginTop: 14 }}
            onClick={hostForceVote} disabled={busy}>
            Skip the stragglers → open the vote
          </button>
        )}
      </div>

      <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
    </>);
  }

  // ─── VOTE ──────────────────────────────────────────────────────────────────
  if (room.phase === "vote") {
    const voted = players.reduce((n, p) => n + (votes[p.id] ? 1 : 0), 0);
    const needle = voteFilter.trim().toLowerCase();
    const options = players
      .filter(p => p.id !== playerId)
      .filter(p => !needle || p.name.toLowerCase().includes(needle));

    return shell(<>
      <div className="round-badge">WHO IS THE IMPOSTOR?</div>

      {mode === "hints" && (
        <div className="card">
          <div className="card-title">ALL HINTS</div>
          <div className="scroll-list">{hintTable(room.totalRounds || 1)}</div>
        </div>
      )}

      <div className="card">
        <div className="card-title">YOUR VOTE — {voted}/{players.length} IN</div>
        <div className="progress">
          <div className="progress-fill" style={{ width: `${players.length ? (voted / players.length) * 100 : 0}%` }}/>
        </div>

        {/* Scanning 99 names for the one you want is hopeless without this. */}
        {players.length > 12 && (
          <input className="input" style={{ marginTop: 14 }} placeholder="Find a player…"
            value={voteFilter} onChange={e => setVoteFilter(e.target.value)}/>
        )}

        <div className="stack scroll-list" style={{ marginTop: 14 }}>
          {options.map(p => (
            <button key={p.id}
              className={`vote-option${myVote === p.id ? " selected" : ""}`}
              onClick={() => castVote(p.id)} disabled={busy || Boolean(myVote)}>
              <span>{p.avatar}</span>
              <span>{p.name}</span>
              {myVote === p.id && <span className="vote-count">your vote</span>}
            </button>
          ))}
          {!options.length && <div className="text-muted text-center">Nobody by that name.</div>}
        </div>

        {myVote && <div className="text-muted text-center mt-2 pulse">Waiting for the others…</div>}

        {isHost && voted < players.length && voted > 0 && (
          <button className="btn btn-ghost btn-sm btn-full" style={{ marginTop: 14 }}
            onClick={hostCloseVote} disabled={busy}>
            Close voting now ({voted} in)
          </button>
        )}
      </div>

      <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
    </>);
  }

  // ─── IMPOSTOR'S LAST GUESS ─────────────────────────────────────────────────
  if (room.phase === "guess") {
    const caught = players.find(p => p.id === room.ejected);
    return shell(<>
      <div className="round-badge">CAUGHT!</div>
      <div className="card">
        <div className="text-center" style={{ fontSize: "1.05rem", marginBottom: 8 }}>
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
              onChange={e => setGuessText(e.target.value)} maxLength={40}
              onKeyDown={e => e.key === "Enter" && submitGuess()}/>
            <button className="btn btn-primary btn-full" onClick={submitGuess} disabled={busy}>
              {busy ? <span className="spinner"/> : "🎯 LOCK IT IN"}
            </button>
          </div>
        ) : (
          <div className="text-muted text-center pulse">{caught?.name} is guessing the word…</div>
        )}
      </div>
    </>);
  }

  // ─── OVER ──────────────────────────────────────────────────────────────────
  if (room.phase === "over") {
    // No winner at all when the room chose to skip the in-app vote — they
    // argued it out in the room and just want the answer.
    const verdict = room.winner === "crew"
      ? { text: "CREW WINS", color: "var(--green)" }
      : room.winner === "impostor"
        ? { text: "IMPOSTOR WINS", color: "var(--red)" }
        : { text: "THE REVEAL", color: "var(--yellow)" };

    return shell(<>
      <div style={{ textAlign: "center" }}>
        <div className="victory-title" style={{ color: verdict.color }}>{verdict.text}</div>
      </div>

      <div className="card">
        <div className="card-title">THE WORDS</div>
        <div className="reveal-line"><span className="tag-crew">CREW</span><span>{room.words?.civilian}</span></div>
        <div className="reveal-line">
          <span className="tag-imp">IMPOSTOR</span>
          <span>{room.words?.impostor || "— no word —"}</span>
        </div>
        {room.guess && (
          <div className="reveal-line"><span className="text-muted">GUESSED</span><span>{room.guess}</span></div>
        )}
      </div>

      <div className="card">
        <div className="card-title">WHO WAS WHO</div>
        <div className="scroll-list">
          {players.map(p => (
            <div key={p.id} className="reveal-line">
              <span>{p.avatar}</span>
              <span style={{ flex: 1 }}>{p.name}</span>
              <span className={room.roles?.[p.id] === "impostor" ? "tag-imp" : "tag-crew"}>
                {room.roles?.[p.id] === "impostor" ? "IMPOSTOR" : "CREW"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {mode === "hints" && (
        <div className="card">
          <div className="card-title">ALL HINTS</div>
          <div className="scroll-list">{hintTable(room.totalRounds || 1)}</div>
        </div>
      )}

      {isHost
        ? <button className="btn btn-success btn-full" onClick={playAgain} disabled={busy}>
            {busy ? <span className="spinner"/> : "🔄 PLAY AGAIN"}
          </button>
        : <div className="text-muted text-center pulse">Waiting for the host to restart…</div>}
      <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>← Leave Room</button>
    </>);
  }

  return shell(<div className="text-muted text-center pulse">Syncing…</div>);
}
