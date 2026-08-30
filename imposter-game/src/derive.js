// Turning the room_events rows into the view the game plays against.
//
// Every client runs these over the same rows and has to reach the same answer —
// the roster order decides who gets which avatar and who gets bumped when a room
// overfills, and the tally decides who goes home. So everything here sorts by
// database id and nothing depends on arrival order or local clocks.

// Roughly one impostor per six players: 1 up to 11, 2 up to 17, 3 beyond.
export const impostorCount = (n) => Math.max(1, Math.floor(n / 6));

const byId = (a, b) => a.id - b.id;

/** Join rows in id order — the seating chart. */
export function joinRows(events) {
  return events.filter(e => e.kind === "join").sort(byId);
}

/**
 * The roster. Position in the join order picks the avatar, so two clients that
 * have seen the same rows always draw the same person the same way.
 */
export function rosterFrom(events, avatars) {
  return joinRows(events).map((e, i) => ({
    id: e.player_id,
    name: (e.value || "").trim() || `Player ${i + 1}`,
    avatar: avatars[i % avatars.length],
  }));
}

/**
 * Where a player sits in the join order, or -1. Anyone whose seat is past the
 * room's cap withdraws — that is how capacity is enforced without a lock.
 */
export function seatIndex(events, playerId) {
  return joinRows(events).findIndex(e => e.player_id === playerId);
}

export function readyFrom(events) {
  return new Set(events.filter(e => e.kind === "ready").map(e => e.player_id));
}

/** { [round]: { [playerId]: hint } } */
export function hintsFrom(events) {
  const out = {};
  for (const e of events) {
    if (e.kind !== "hint") continue;
    (out[e.round] ||= {})[e.player_id] = e.value;
  }
  return out;
}

/** { [voterId]: targetId } */
export function votesFrom(events) {
  const out = {};
  for (const e of events) if (e.kind === "vote") out[e.player_id] = e.value;
  return out;
}

/**
 * Count the ballots.
 *
 * Votes cast by or against someone who has since left are dropped, so a walkout
 * can't decide the round. A tie ejects nobody — the impostor gets the benefit of
 * the doubt.
 */
export function tallyVotes(votes, players) {
  const present = new Set(players.map(p => p.id));
  const counts = {};
  for (const [voter, target] of Object.entries(votes)) {
    if (!present.has(voter) || !present.has(target)) continue;
    counts[target] = (counts[target] || 0) + 1;
  }
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return { ejected: null, tied: true, top: 0 };
  const [topId, top] = ranked[0];
  const tied = ranked.filter(([, c]) => c === top).length > 1;
  return { ejected: tied ? null : topId, tied, top };
}

/**
 * Has the round finished, and if so how does the room move on?
 *
 * Submissions live in room_events, so no database constraint can notice that a
 * round is over — a client has to spot it and move the room on. That is safe
 * because a client can only ever see submissions that really exist: seeing all
 * N means all N are committed. Seeing too few just means somebody else advances
 * instead. The compare-and-swap settles ties, and every `apply` below re-checks
 * the phase so a late writer becomes a no-op rather than double-advancing.
 *
 * Returns null when there is nothing to do. `key` identifies the attempt so a
 * client only tries each transition once.
 */
export function nextAdvance(room, { mode, players, readySet, hints, votes }) {
  if (!room || !players.length) return null;
  const everyone = (has) => players.every(p => has(p.id));

  // Talk-it-out rooms have nothing to wait for — the host sets the pace.
  if (room.phase === "reveal" && mode === "hints" && everyone(id => readySet.has(id))) {
    return { key: "reveal-done", apply: (s) => {
      if (s.phase !== "reveal") return null;
      s.phase = "hint";
      s.round = 1;
      return s;
    }};
  }

  if (room.phase === "hint" && everyone(id => hints[id])) {
    const at = room.round;
    return { key: `hint-done:${at}`, apply: (s) => {
      if (s.phase !== "hint" || s.round !== at) return null;
      if (at < s.totalRounds) s.round = at + 1;
      else s.phase = "vote";
      return s;
    }};
  }

  if (room.phase === "vote" && everyone(id => votes[id])) {
    const result = tallyVotes(votes, players);
    return { key: "vote-done", apply: (s) => applyVerdict(s, result, players) };
  }

  return null;
}

/**
 * Write the outcome of a vote into the room state.
 *
 * Safe to lose a race: a second caller finds the phase already moved and aborts,
 * which is what makes it fine for several clients to notice the round ended.
 */
export function applyVerdict(state, result, roster) {
  const s = state;
  if (s.phase !== "vote") return null;
  s.ejected = result.ejected;

  if (!result.ejected) {
    s.winner = "impostor";
    s.phase = "over";
    s.log = [...(s.log ?? []), "⚖️ No clear majority — the impostor walks free!"];
    return s;
  }

  const who = roster.find(p => p.id === result.ejected);
  s.log = [...(s.log ?? []), `⚖️ ${who?.name ?? "Someone"} was voted out (${result.top})`];

  if (s.roles?.[result.ejected] === "impostor") {
    s.phase = "guess";
    s.log = [...s.log, "🎯 Caught! One guess at the real word…"];
  } else {
    s.winner = "impostor";
    s.phase = "over";
  }
  return s;
}
