# Impostor

Everyone gets the same secret word — except the impostors, who get a near miss.
Give hints, work out who's faking, vote them out.

React + Vite on the front, Supabase (Postgres + Realtime) as the backend. No
server of your own to run.

## Two ways to play

| | Typed hints | Talk it out |
|---|---|---|
| Players | up to **30** | up to **100** |
| Hints | typed into the app, 1–3 rounds | spoken out loud, in the room |
| Ends with | a vote in the app | a vote in the app, or just the reveal |

**Typed hints** is the full game: everyone submits a short hint each round, the
app collects them, then you vote. The ceiling is patience — every round waits
for the slowest typist.

**Talk it out** is for a crowd. Nobody types anything: you join, read your word,
and do the hinting out loud with the people around you. A name is optional
(you'll be "Player 12"), so a room fills as fast as people can open the link.

The host picks the mode in the lobby.

## Where the words come from

A random seed word is paired with a semantically close partner looked up from
[Datamuse](https://www.datamuse.com/api/) — free, no API key, no account,
CORS-enabled, so the browser calls it directly. That's what keeps Coffee paired
with Tea instead of with something unrelated, which would give the impostor away
on the first hint.

Datamuse is the only external service this app uses, and it asks only that you
stay under 100,000 requests a day. A round costs **two** requests, made by the
host alone when the game starts — so a busy evening is a few dozen.

Variety comes from rotating how the question is asked (`rel_trg`, `ml`,
`rel_spc`, `rel_gen`) as well as which seed is used, so the same seed gives a
different partner depending on the draw.

Every hop is optional. If the API is slow, blocked, or returns something
unexpected, the game falls back to 48 built-in pairs and starts anyway — the
lookup can never block a round. The host can also switch to **Built-in list** in
the lobby to skip the network entirely. Recent words are remembered per room so
you don't see the same one twice in an evening.

## Installing it like an app

It's a PWA, so it goes on a phone's home screen with no app store involved — no
review, no developer account, no fees.

- **Android / Chrome / Edge** — an "Install" bar appears on the start screen.
- **iPhone / Safari** — Share → *Add to Home Screen*. iOS has no programmatic
  install, so the app just points at the button.

Installed, it launches fullscreen with its own icon and no browser chrome. A
service worker (`public/sw.js`) caches the app shell so it starts instantly.

It is deliberately **not** offline-first — it's a multiplayer game, so without
Supabase there is no room to join, and faking offline support would only hide
the real problem. The worker follows two rules:

1. **Cross-origin requests are never intercepted.** Supabase and Datamuse always
   go to the network; a cached API response would be a stale game.
2. **The HTML document is network-first.** Vite fingerprints its assets, so a
   stale `index.html` would reference bundles that no longer exist and the app
   would boot to a white screen. Fresh HTML always wins; the cached copy only
   covers being offline.

A new deploy therefore lands on the next load, with no cache-busting dance. If
you ever change the caching strategy itself, bump `VERSION` in `public/sw.js`.

## Setup

1. **Create a Supabase project**, then open the SQL editor and run
   [`supabase/schema.sql`](supabase/schema.sql). It's safe to re-run. This
   creates both tables, grants the `anon` role access, enables RLS with
   permissive policies, and adds the tables to the realtime publication.

2. **Set the environment variables** — see [`.env.example`](.env.example).
   Use the **anon / publishable** key, never the `service_role` one: everything
   in a `VITE_*` variable is compiled into the bundle and readable by anyone who
   opens the site. The app refuses to start if it spots a `service_role` key.

3. **Deploy.** Vite inlines `VITE_*` at build time, so changing a variable in
   Vercel does nothing until you trigger a new build.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## How it stays fast with a lot of people

The state is split across two tables, and which one a write lands on is the
whole story.

`rooms` holds one JSON blob per room — the phase, the dealt words, the roles —
updated by compare-and-swap on a revision counter. Correct, but it serialises:
two players writing at the same instant means one loses the race and retries.

That used to be where *everything* lived, including every player's hint and
vote. At the end of a hint round everybody writes at once, so the unluckiest
player needed on the order of N retries and the work grew as N². Simulating it
at 100 players: **2730 round trips, 1265 conflicts, 15.9s** for one round — with
the 20-second retry budget about to start dropping people's hints.

So per-player writes moved to `room_events`, one row per
`(room, round, player, kind)`. Distinct rows don't block each other, so a hint
is a single upsert that always lands. Same round, same 100 players: **101 round
trips, no conflicts, 0.3s**.

What follows from that:

- **The roster is derived, not stored.** Players are the `join` rows in id
  order, which also assigns avatars — so every client independently agrees on
  who sits where, with no coordination.
- **Capacity is checked after the write.** There's no lock to hold, so everyone
  joins, re-reads, and anyone whose seat is past the cap withdraws. Deterministic:
  every client picks the same first N.
- **Clients advance the phase, not the database.** No constraint can notice a
  round ended, so whoever sees the last submission moves the room on. Safe
  because you can only see submissions that exist, and the compare-and-swap
  plus a phase re-check makes a late writer a no-op. Room writes stay flat:
  2 per game in talk-it-out mode whether there are 3 players or 100.
- **Realtime carries the traffic; polling is the safety net.** Payloads are
  applied incrementally rather than triggering a refetch — 100 inserts × 100
  clients refetching would be 10,000 reads for one round. The poll backs off as
  the room grows.

Supabase's free tier allows 200 concurrent realtime connections, so a
100-player room fits. Even if realtime drops entirely the poll keeps the game
in sync, just a beat slower.

## Layout

```
src/
  App.jsx       screens, host controls, sync
  derive.js     rows -> roster, hints, votes, tally, phase transitions (pure)
  words.js      word-pair lookup with fallback (pure)
  supabase.js   client, error reporting, room + event helpers
  pwa.js        service worker registration, install prompt
public/
  manifest.webmanifest
  sw.js         app-shell caching
  icons/        home screen icons (including a maskable one)
supabase/
  schema.sql    tables, grants, RLS, realtime — run this first
```

## A note before you put this in a store

The name *Impostor*, the word *crewmate*, and the space theme sit close to
**Among Us**. The underlying mechanic is fine — social deduction word games like
Spyfall and The Chameleon are not protectable — but the name and look are a
trademark risk if you charge for this or list it on an app store, and stores act
on takedown requests. Renaming and dropping the space theme is an hour's work
now versus a delisting later.
