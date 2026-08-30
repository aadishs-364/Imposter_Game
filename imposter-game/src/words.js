// Word pairs for the impostor round.
//
// The crew and the impostor need words that sit close together — Coffee/Tea,
// Doctor/Nurse. Two *unrelated* random words would end the game on the first
// hint, so "get a random word from an API" on its own is not enough: the pairing
// has to be semantic.
//
// So the seed word is random and the partner is looked up:
//
//   seed ──▶ Datamuse (two relations) ──▶ filter ──▶ partner
//
// Datamuse is free, needs no API key, and sends CORS headers, so the browser can
// call it directly. Every hop is optional: if the network is slow or the shape
// of a response is not what we expect, we fall back to the built-in pairs and
// the game starts anyway. Nothing here is allowed to block a round.
//
// The pool this draws from is roughly (seeds × relation sets × top partners) —
// a few thousand pairs, drawn fresh each round, with the room's recent words
// excluded on top of that.

// The only host this file talks to. Datamuse is free, needs no API key and no
// account, and asks only that you stay under 100k requests a day — this makes
// two per game *started*, by the host alone, so that ceiling is unreachable.
const DATAMUSE = "https://api.datamuse.com/words";

const REQUEST_MS = 2500;   // per request
const BUDGET_MS = 5000;    // for the whole pair lookup
const MIN_FREQ = 0.4;      // occurrences per million — below this nobody knows it

// Which way to ask. Every set is queried as a pair and the results merged, so a
// word both halves agree on scores highest.
//
//   rel_trg  words that show up near the seed in real text  (doctor -> nurse)
//   ml       words that mean roughly the same               (couch -> sofa)
//   rel_spc  more specific instances of it                  (bird -> eagle)
//   rel_gen  the category it belongs to                     (eagle -> bird)
//
// Rotating between sets is where the variety comes from now. It costs nothing —
// still two requests — but the same seed yields a different partner depending
// on which way it was asked, which multiplies the pool without a second API.
const RELATION_SETS = [
  ["rel_trg", "ml"],
  ["rel_trg", "ml"],        // twice: the most reliable pairing for this game
  ["rel_trg", "rel_spc"],
  ["ml", "rel_gen"],
];

// Seed nouns. Concrete, everyday, and easy to hint at without saying them.
// These only start the lookup — the partner comes from the API — so ~200 seeds
// is already thousands of distinct pairs.
const SEEDS = [
  "coffee","pizza","beach","winter","guitar","doctor","train","moon","cricket",
  "chess","river","painting","wedding","library","mountain","rain","bicycle",
  "cinema","dream","castle","soap","pencil","hotel","island","magician","piano",
  "soup","mirror","diamond","airport","teacher","jungle","volcano","pirate",
  "ghost","camera","butter","wallet","storm","robot","honey","candle","puzzle",
  "bridge","circus","whisper","anchor","bakery","dentist","garden","kitchen",
  "hospital","school","market","farm","desert","forest","ocean","valley","cave",
  "temple","museum","stadium","harbor","factory","prison","bank","pharmacy",
  "laundry","barber","tailor","butcher","florist","jeweler","carpenter","plumber",
  "pilot","sailor","soldier","farmer","chef","waiter","nurse","lawyer","judge",
  "police","firefighter","scientist","engineer","artist","singer","dancer",
  "actor","writer","poet","athlete","referee","coach","student","professor",
  "umbrella","suitcase","backpack","blanket","pillow","curtain","carpet","lamp",
  "clock","calendar","notebook","envelope","stamp","ticket","passport","key",
  "ladder","hammer","scissors","needle","rope","chain","magnet","battery",
  "telescope","microscope","compass","binoculars","helmet","glove","boot",
  "scarf","button","zipper","ribbon","balloon","kite","marble","domino",
  "guitar","violin","drum","flute","trumpet","harp","accordion","whistle",
  "bread","cheese","apple","banana","carrot","potato","tomato","onion","garlic",
  "pepper","salt","sugar","chocolate","biscuit","pancake","noodle","rice",
  "elephant","tiger","penguin","dolphin","eagle","owl","rabbit","squirrel",
  "butterfly","spider","dragon","whale","shark","turtle","camel","kangaroo",
  "thunder","rainbow","glacier","tornado","earthquake","sunrise","eclipse",
  "comet","planet","galaxy","satellite","rocket","parachute","helicopter",
  "submarine","tractor","ambulance","lighthouse","windmill","fountain","statue",
  "carnival","parade","festival","auction","marathon","picnic","campfire",
];

// Last-resort pairs — also what you get with the word API switched off.
// Civilian word first, impostor's near-miss second.
export const FALLBACK_PAIRS = [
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

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const title = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const norm = (w) => (w || "").trim().toLowerCase();

// One request that is allowed to fail. Returns null on timeout, network error,
// non-2xx, or a body that isn't the JSON array Datamuse documents.
async function getJsonArray(url, signal) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_MS);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const body = await res.json();
    return Array.isArray(body) ? body : null;
  } catch {
    return null;                       // offline, blocked, CORS, timeout, bad JSON
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

// Datamuse `md=f` adds a tag like "f:12.345" — occurrences per million words.
// Absent means we learned nothing, not that the word is rare, so don't punish it.
function frequencyOf(entry) {
  const tag = entry?.tags?.find((t) => typeof t === "string" && t.startsWith("f:"));
  if (!tag) return null;
  const n = Number.parseFloat(tag.slice(2));
  return Number.isFinite(n) ? n : null;
}

const isNoun = (entry) => Array.isArray(entry?.tags) && entry.tags.includes("n");

// A single word, letters only, one optional hyphen. Rules out the multi-word
// phrases and proper nouns Datamuse mixes in, which make terrible secret words.
const WORD_RE = /^[a-z]+(-[a-z]+)?$/;

function isUsableWord(word) {
  const w = norm(word);
  return WORD_RE.test(w) && w.length >= 3 && w.length <= 13;
}

// Reject a partner that is really the same word: plurals, -ing/-ed forms, and
// anything sharing a long prefix (bake/bakery, sail/sailor). Those give the
// impostor a word so close that no hint can separate them.
function sameStem(a, b) {
  const x = norm(a);
  const y = norm(b);
  if (x === y) return true;
  if (x.startsWith(y) || y.startsWith(x)) return true;
  const shared = Math.min(x.length, y.length);
  let i = 0;
  while (i < shared && x[i] === y[i]) i++;
  return i >= 5;
}

function candidatesFrom(entries, seed, avoid) {
  if (!Array.isArray(entries)) return [];
  const out = [];
  for (const entry of entries) {
    const word = norm(entry?.word);
    if (!isUsableWord(word)) continue;
    if (sameStem(word, seed)) continue;
    if (avoid.has(word)) continue;
    const freq = frequencyOf(entry);
    if (freq !== null && freq < MIN_FREQ) continue;
    out.push({ word, noun: isNoun(entry), score: Number(entry?.score) || 0 });
  }
  return out;
}

// Ask Datamuse two ways and merge. A word both halves agree on is the sweet
// spot for this game: clearly in the same world as the seed, but not a synonym
// you couldn't hint around.
async function partnersFor(seed, avoid, signal) {
  const [relA, relB] = pick(RELATION_SETS);
  const query = (rel) =>
    `${DATAMUSE}?${rel}=${encodeURIComponent(seed)}&max=25&md=fp`;

  const [first, second] = await Promise.all([
    getJsonArray(query(relA), signal),
    getJsonArray(query(relB), signal),
  ]);
  if (!first && !second) return [];

  const fromA = candidatesFrom(first, seed, avoid);
  const fromB = candidatesFrom(second, seed, avoid);
  const inB = new Set(fromB.map((c) => c.word));

  const merged = new Map();
  for (const c of [...fromA, ...fromB]) {
    const prev = merged.get(c.word);
    if (prev) { prev.noun = prev.noun || c.noun; continue; }
    merged.set(c.word, { ...c, both: inB.has(c.word) });
  }

  return [...merged.values()]
    .filter((c) => c.noun)                       // secret words should be things
    .sort((a, b) => (b.both - a.both) || (b.score - a.score));
}

/**
 * Pick the pair for a round.
 *
 * @param {object}   options
 * @param {string[]} options.avoid   recent words, so rounds don't repeat
 * @param {boolean}  options.useApi  false keeps everything local and offline
 * @returns {Promise<{civilian: string, impostor: string, source: "api"|"local"}>}
 */
export async function nextWordPair({ avoid = [], useApi = true } = {}) {
  const skip = new Set(avoid.map(norm));

  if (useApi) {
    const ctrl = new AbortController();
    const budget = setTimeout(() => ctrl.abort(), BUDGET_MS);
    try {
      // A seed can come back with nothing usable — an obscure API word, or a
      // seed whose partners are all too close. Try a few before giving up.
      const fresh = SEEDS.filter((s) => !skip.has(s));
      for (let attempt = 0; attempt < 3; attempt++) {
        if (ctrl.signal.aborted) break;

        const seed = pick(fresh.length ? fresh : SEEDS);
        const partners = await partnersFor(seed, skip, ctrl.signal);
        if (!partners.length) continue;

        // Pick among the best few rather than always the top hit, so the same
        // seed doesn't produce the same pair every time.
        const partner = pick(partners.slice(0, 6));
        return { civilian: title(seed), impostor: title(partner.word), source: "api" };
      }
    } finally {
      clearTimeout(budget);
    }
  }

  const fresh = FALLBACK_PAIRS.filter(([civilian]) => !skip.has(norm(civilian)));
  const [civilian, impostor] = pick(fresh.length ? fresh : FALLBACK_PAIRS);
  return { civilian, impostor, source: "local" };
}
