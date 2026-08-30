import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// Which Postgres role a key resolves to. Supabase keys come in two generations:
// `sb_publishable_*` / `sb_secret_*`, and legacy JWTs carrying a `role` claim.
function keyRole(k) {
  if (!k) return null
  if (k.startsWith('sb_secret_')) return 'service_role'
  if (k.startsWith('sb_publishable_')) return 'anon'

  const parts = k.split('.')
  if (parts.length !== 3) return null
  try {
    const payload = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))
    return JSON.parse(payload).role ?? null
  } catch {
    return null
  }
}

// Missing env vars used to throw at import time, which blanks the whole app with
// only a console trace. Surface it as a normal error instead so the UI still renders.
export const configError = !url
  ? 'VITE_SUPABASE_URL is not set. Add it in Vercel → Settings → Environment Variables, then redeploy.'
  : !key
    ? 'VITE_SUPABASE_ANON_KEY is not set. Add it in Vercel → Settings → Environment Variables, then redeploy.'
    : keyRole(key) === 'service_role'
      // Refuse to run rather than ship an admin key to every visitor. It bypasses
      // RLS and grants full read/write on the database, and anything in this
      // bundle is readable by anyone who opens the deployed site.
      ? 'VITE_SUPABASE_ANON_KEY holds a service_role (secret) key. Never expose that in a browser app — rotate it in Supabase → Project Settings → API, then set this variable to the anon / publishable key and redeploy.'
      : null

if (configError) console.error('[supabase] ' + configError)

export const supabase = configError
  ? null
  : createClient(url, key)

// ── Error reporting ───────────────────────────────────────────────────────────
// PostgREST hands back a real reason for every failure. Log all of it — the
// `code` is what tells you whether the problem is grants, RLS, or the API key.

function report(op, error) {
  console.error(`[supabase] ${op} failed`, {
    code: error?.code,
    message: error?.message,
    details: error?.details,
    hint: error?.hint,
  })
}

export function describeError(error) {
  if (configError) return configError
  if (!error) return 'Unknown error.'

  switch (error.code) {
    case '42501':
      // 403. Either the anon role has no GRANT on the table, or RLS is on with
      // no policy that permits this statement.
      return 'Database denied the request (403). Run supabase/schema.sql in the Supabase SQL editor to grant the anon role access to public.rooms.'
    case 'PGRST116':
      return 'Room not found.'
    case 'PGRST301':
    case '401':
      return 'Supabase rejected the API key (401). Check VITE_SUPABASE_ANON_KEY matches this project.'
    case '42P01':
      return 'Table public.rooms does not exist. Run supabase/schema.sql in the Supabase SQL editor.'
    case '23505':
      return 'That room code is already taken. Try again.'
    default:
      break
  }

  if (error.message?.includes('Failed to fetch')) {
    return 'Could not reach Supabase. Check VITE_SUPABASE_URL and your network.'
  }
  return error.message || 'Unknown error.'
}

// ── Room helpers ──────────────────────────────────────────────────────────────

// Returns { state, error } so callers can tell "no such room" apart from
// "permission denied" — a distinction the old boolean/null returns threw away.
export async function fetchRoomResult(code) {
  if (configError) return { state: null, error: { message: configError } }

  const { data, error } = await supabase
    .from('rooms')
    .select('state')
    .eq('code', code)
    .maybeSingle()

  if (error) {
    report('fetchRoom', error)
    return { state: null, error }
  }
  if (!data) return { state: null, error: { code: 'PGRST116', message: 'Room not found' } }
  return { state: data.state, error: null }
}

export async function fetchRoom(code) {
  const { state } = await fetchRoomResult(code)
  return state
}

export async function createRoom(code, state) {
  if (configError) return { ok: false, error: configError }

  const { error } = await supabase
    .from('rooms')
    .insert({ code, state: { ...state, rev: 0 } })

  if (error) {
    report('createRoom', error)
    return { ok: false, error: describeError(error) }
  }
  return { ok: true, error: null }
}

// Compare-and-swap update. The whole game lives in one jsonb column, so two
// players acting at the same moment would otherwise overwrite each other — and
// during a hint round everyone submits at once, so that is the common case, not
// a rare one.
//
// `state.rev` is bumped on every write and the UPDATE only matches rows still
// carrying the rev we read. A losing write changes no rows, so we re-read and
// re-apply against the winner's state. `updater` gets a private copy and returns
// the next state, or null to abort.
export async function mutateRoom(code, updater, timeoutMs = 20000) {
  if (configError) return { ok: false, error: configError }

  // Bounded by a deadline rather than an attempt count. When N players submit
  // together only one write can win per round trip, so the unluckiest player
  // needs on the order of N retries — a fixed cap silently drops their move as
  // soon as the room outgrows it.
  const deadline = Date.now() + timeoutMs
  for (let attempt = 0; ; attempt++) {
    if (attempt > 0 && Date.now() >= deadline) break
    // Back off with jitter after a lost race. Everyone submits at once at the
    // end of a hint round, and in a full room a fixed retry loop would just
    // reproduce the same pile-up on every pass.
    if (attempt > 0) {
      const wait = Math.min(500, 20 * attempt) + Math.random() * 120
      await new Promise(resolve => setTimeout(resolve, wait))
    }

    const { data, error } = await supabase
      .from('rooms')
      .select('state')
      .eq('code', code)
      .maybeSingle()

    if (error) {
      report('mutateRoom/read', error)
      return { ok: false, error: describeError(error) }
    }
    if (!data) return { ok: false, error: 'Room not found.' }

    const current = data.state
    const rev = current.rev ?? 0
    const next = updater(JSON.parse(JSON.stringify(current)))
    if (!next) return { ok: true, state: current }
    next.rev = rev + 1

    const { data: rows, error: writeError } = await supabase
      .from('rooms')
      .update({ state: next })
      .eq('code', code)
      .eq('state->>rev', String(rev))
      .select('state')

    if (writeError) {
      report('mutateRoom/write', writeError)
      return { ok: false, error: describeError(writeError) }
    }
    if (rows && rows.length > 0) return { ok: true, state: rows[0].state }
    // Zero rows: someone else wrote first. Loop and rebuild on their state.
  }

  return { ok: false, error: 'Room is busy — try that again.' }
}

export async function deleteRoom(code) {
  if (configError) return
  // Events first: a room row that disappears while its events remain would
  // leave orphans nothing ever cleans up.
  const { error: eventsError } = await supabase.from('room_events').delete().eq('room_code', code)
  if (eventsError) report('deleteRoom/events', eventsError)
  const { error } = await supabase.from('rooms').delete().eq('code', code)
  if (error) report('deleteRoom', error)
}

// ── Player events ─────────────────────────────────────────────────────────────
// Everything a single player writes — joining, readying up, a hint, a vote —
// is one row keyed by their own player_id, so two players writing at the same
// moment touch different rows and neither has to retry. This is what makes big
// rooms work: mutateRoom above is correct but serialises the whole room through
// one jsonb cell, and at the end of a hint round *everybody* writes at once.
//
// Room-level state (phase, roles, words) still goes through mutateRoom. That is
// one write per phase change instead of one per player.

const EVENT_CONFLICT = 'room_code,round,player_id,kind'

export async function fetchEvents(code) {
  if (configError) return { events: [], error: { message: configError } }

  const { data, error } = await supabase
    .from('room_events')
    .select('id, room_code, round, player_id, kind, value')
    .eq('room_code', code)
    .order('id', { ascending: true })

  if (error) {
    report('fetchEvents', error)
    return { events: [], error }
  }
  return { events: data ?? [], error: null }
}

// Upsert, so re-submitting overwrites that player's own row rather than
// failing on the unique constraint or piling up duplicates.
export async function putEvent(code, { round = 0, playerId, kind, value = null }) {
  if (configError) return { ok: false, error: configError }

  const { data, error } = await supabase
    .from('room_events')
    .upsert(
      { room_code: code, round, player_id: playerId, kind, value },
      { onConflict: EVENT_CONFLICT },
    )
    .select('id, room_code, round, player_id, kind, value')

  if (error) {
    report(`putEvent/${kind}`, error)
    return { ok: false, error: describeError(error) }
  }
  return { ok: true, event: data?.[0] ?? null, error: null }
}

// `kinds` limits the delete to those event types; omit it to remove everything
// for the player (leaving) or the whole room (resetting between games).
export async function deleteEvents(code, { playerId, kinds } = {}) {
  if (configError) return { ok: false, error: configError }

  let query = supabase.from('room_events').delete().eq('room_code', code)
  if (playerId) query = query.eq('player_id', playerId)
  if (kinds?.length) query = query.in('kind', kinds)

  const { error } = await query
  if (error) {
    report('deleteEvents', error)
    return { ok: false, error: describeError(error) }
  }
  return { ok: true, error: null }
}

// Realtime for the events table.
//
// Callers apply each payload to their local copy instead of refetching: a
// hundred-player room produces a hundred inserts, and a refetch per insert per
// client is ten thousand reads for one round. `onUpsert`/`onDelete` carry the
// row, so the cost stays one message per event.
//
// DELETE only reports the primary key unless the table is REPLICA IDENTITY
// FULL — and the `room_code` filter is matched against the old row, so without
// it a leaving player never disappears for anyone else. schema.sql sets it.
export function subscribeEvents(code, { onUpsert, onDelete }) {
  if (configError) return () => {}

  const channel = supabase
    .channel(`room_events:${code}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'room_events', filter: `room_code=eq.${code}` },
      (payload) => {
        if (payload.eventType === 'DELETE') onDelete?.(payload.old)
        else onUpsert?.(payload.new)
      },
    )
    .subscribe((status, err) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.error(`[supabase] realtime ${status} on room_events:${code}.`, err,
          'Make sure public.room_events is in the supabase_realtime publication (see supabase/schema.sql).')
      }
    })

  return () => supabase.removeChannel(channel)
}

// Subscribe to real-time changes for a room
// Returns an unsubscribe function
export function subscribeRoom(code, onUpdate) {
  if (configError) return () => {}

  const channel = supabase
    .channel(`room:${code}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `code=eq.${code}` },
      (payload) => onUpdate(payload.new.state)
    )
    .subscribe((status, err) => {
      // Without this, a table missing from the supabase_realtime publication
      // fails silently and the game just stops syncing between players.
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.error(`[supabase] realtime ${status} on room:${code}.`, err,
          'Make sure public.rooms is in the supabase_realtime publication (see supabase/schema.sql).')
      }
    })

  return () => supabase.removeChannel(channel)
}
