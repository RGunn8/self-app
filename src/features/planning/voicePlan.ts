// Reading a spoken day ("run at 7am for 30 minutes, then call mom, and finish the report, two
// hours") into separate things to plan. Each piece is read like a typed task; a piece that names
// one of your systems becomes a session of it.
import { parseCapture } from '@/features/journal/domain';

export interface SpokenItem {
  key: string;
  title: string;
  time: string | null;
  mins: number | null;
  identityId: string | null;
  /** The system it names, or null for a task. */
  systemId: string | null;
}

const WORD_NUMBERS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', fifteen: '15', twenty: '20', thirty: '30', forty: '40', 'forty five': '45', 'forty-five': '45', ninety: '90' };

/** What speech-to-text writes, in the shapes the task reader knows: "7 a.m." → "7am", "half an hour" → "30m". */
export function normalizeSpoken(text: string): string {
  let s = ` ${text} `;
  s = s.replace(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s?m\.?(?=\W)/gi, (_, h: string, m: string | undefined, ap: string) => `${h}${m ? `:${m}` : ''}${ap.toLowerCase()}m`);
  s = s.replace(/\bnoon\b/gi, '12pm');
  s = s.replace(/\b(?:an?|one) hour and a half\b|\ban? hour and thirty minutes\b/gi, '90m');
  s = s.replace(/\bhalf an hour\b|\ba half hour\b/gi, '30m');
  s = s.replace(/\ban hour\b/gi, '1h');
  s = s.replace(/\b(forty[ -]five|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|ninety)\s+(minutes?|mins?|hours?|hrs?)\b/gi, (_, n: string, unit: string) => `${WORD_NUMBERS[n.toLowerCase()]} ${unit}`);
  return s.trim();
}

// Ways people start a piece that aren't part of the thing itself.
const LEAD_IN = /^(?:(?:and|also|then|so|first|firstly|second|next|after that|finally|lastly|plus|okay|ok|um|uh|today|tomorrow)\b[\s,]*)*(?:(?:i\s+(?:want|need|have|would like|'d like|should|will|'ll|am going|'m going|plan|hope)\s+to|i'm gonna|i am gonna|gonna|i\s+(?:will|'ll|should|must))\s+)?/i;
// Trailing words left once a time or estimate was taken out ("run for", "read at").
const TRAILING = /\s+(?:for|at|around|about|by|in the|and|then)$/i;

/** Split a spoken day into pieces: at commas, full stops, "then", "after that", and "and" when both sides stand alone. */
export function splitSpoken(text: string): string[] {
  const rough = normalizeSpoken(text)
    .split(/[,.;!?\n]+|\s+(?:and then|then|after that|also|plus)\s+/i)
    .flatMap((part) => {
      // "and" splits only when each side has two or more words: "call mom and dad" stays whole.
      const halves = part.split(/\s+and\s+/i);
      const out: string[] = [];
      for (const h of halves) {
        const words = h.trim().split(/\s+/).filter(Boolean).length;
        if (out.length && (words < 2 || out[out.length - 1].trim().split(/\s+/).length < 2)) out[out.length - 1] += ` and ${h}`;
        else out.push(h);
      }
      return out;
    });
  return rough
    .map((x) => x.trim().replace(LEAD_IN, '').replace(TRAILING, '').trim())
    .filter((x) => x.split(/\s+/).filter(Boolean).length >= 1 && x.length >= 2);
}

const STOP = new Set(['the', 'a', 'an', 'my', 'to', 'for', 'of', 'and', 'in', 'on', 'at', 'with', 'go', 'do', 'some', 'time', 'session', 'daily', 'weekly', 'morning', 'evening', 'night']);
const stem = (w: string) => w.replace(/(ing|s)$/, '').replace(/(.)\1$/, '$1');
const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);

/** The system a piece names: the one sharing the most words with it, when exactly one does best. */
export function matchSystem(title: string, systems: { id: string; name: string }[]): string | null {
  const mine = new Set(words(title));
  let best: string | null = null;
  let bestScore = 0;
  let tie = false;
  for (const s of systems) {
    const score = words(s.name).filter((w) => mine.has(w)).length;
    if (score > bestScore) {
      best = s.id;
      bestScore = score;
      tie = false;
    } else if (score === bestScore && score > 0) tie = true;
  }
  return bestScore > 0 && !tie ? best : null;
}

/** A spoken day as things to plan, in the order they were said. */
export function readSpokenDay(
  text: string,
  identities: { id: string; name: string }[],
  systems: { id: string; name: string }[],
  today: string,
): SpokenItem[] {
  return splitSpoken(text).flatMap((piece, i) => {
    const c = parseCapture(piece, identities, today, true);
    if (!c) return [];
    const title = c.title.replace(TRAILING, '').trim();
    if (!title) return [];
    return [{ key: `${i}:${title}`, title, time: c.time, mins: c.mins, identityId: c.identityId, systemId: matchSystem(title, systems) }];
  });
}
