import { createClient } from '@supabase/supabase-js'

const url  = import.meta.env.VITE_SUPABASE_URL
const key  = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error(
    '⚠️  Missing Supabase env vars.\n' +
    'Create a .env file with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY'
  )
}

export const supabase = createClient(url, key)

// ── Room helpers ──────────────────────────────────────────────────────────────

export async function fetchRoom(code) {
  const { data, error } = await supabase
    .from('rooms')
    .select('state')
    .eq('code', code)
    .single()
  if (error) return null
  return data.state
}

export async function createRoom(code, state) {
  const { error } = await supabase
    .from('rooms')
    .insert({ code, state })
  return !error
}

export async function updateRoom(code, state) {
  const { error } = await supabase
    .from('rooms')
    .update({ state })
    .eq('code', code)
  return !error
}

export async function deleteRoom(code) {
  await supabase.from('rooms').delete().eq('code', code)
}

// Subscribe to real-time changes for a room
// Returns an unsubscribe function
export function subscribeRoom(code, onUpdate) {
  const channel = supabase
    .channel(`room:${code}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `code=eq.${code}` },
      (payload) => onUpdate(payload.new.state)
    )
    .subscribe()

  return () => supabase.removeChannel(channel)
}
