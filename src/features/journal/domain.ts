// Pure journal logic: reading a jotted line as a possible task, and grouping notes by day.
import type { JournalEntry } from '@/features/journal/model';
import { addDays, dayKey, fmt, monthStart, parseDay, weekStart } from '@/shared/lib/dates';

export interface Capture {
  /** The line with the day, time, estimate and tag taken out. */
  title: string;
  /** The day it named, or null when it named none. */
  day: string | null;
  /** HH:mm, or null for anytime. */
  time: string | null;
  /** The estimate in minutes ("20m", "1.5h"), or null. */
  mins: number | null;
  identityId: string | null;
}

const VERBS = /^(call|email|text|buy|book|finish|write|read|pay|fix|send|schedule|clean|pick|return|plan|review|draft|learn|practice|renew|compare|try|order|submit)\b/i;
// "sat" and "sun" are words in their own right ("sat with Leo"), so those two days need their full names.
const DAY = /\b(today|tonight|tomorrow|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|saturday|sunday)\b/i;
const TIME = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/i;
const DURATION = /\b(\d+(?:\.\d+)?)\s?(m|min|mins|minutes?|h|hr|hrs|hours?)\b/i;
const TAG = /#(\w+)/;
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** The identity a #tag points at: the start of its name, ignoring case and spaces. */
export function identityForTag(tag: string, identities: { id: string; name: string }[]): string | null {
  const q = tag.toLowerCase();
  const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');
  return (identities.find((i) => squash(i.name).startsWith(q)) ?? identities.find((i) => i.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q))))?.id ?? null;
}

/** The day a word names, counted from `today`: a weekday means its next occurrence, today included. */
function dayFor(word: string, today: string): string {
  const w = word.toLowerCase();
  if (w === 'today' || w === 'tonight') return today;
  if (w === 'tomorrow') return addDays(today, 1);
  const ahead = (WEEKDAYS.indexOf(w.slice(0, 3)) - parseDay(today).getDay() + 7) % 7;
  return addDays(today, ahead);
}

/**
 * Read a line as a task when it looks like one: it starts with a doing word, or names a day, a
 * time or an estimate ("email editor tomorrow 15m #writer", "call mom 2pm"). Anything else is
 * just a note: null.
 * A #tag picks the identity either way; see `stripTag` for notes.
 * With `always` (the Add screen), any text is a task: the day, time, estimate and tag are still read out of it.
 */
export function parseCapture(text: string, identities: { id: string; name: string }[], today: string, always = false): Capture | null {
  const t = text.trim();
  if (t.length < (always ? 1 : 4)) return null;
  let rest = t;
  let day: string | null = null;
  let time: string | null = null;
  let identityId: string | null = null;
  let mins: number | null = null;

  const tm = rest.match(TIME);
  if (tm) {
    const h = Number(tm[1]);
    const m = Number(tm[2] ?? 0);
    if (h >= 1 && h <= 12 && m < 60) {
      const h24 = (h % 12) + (tm[3].toLowerCase() === 'pm' ? 12 : 0);
      time = `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      rest = rest.replace(tm[0], '');
    }
  }
  const du = rest.match(DURATION);
  if (du) {
    const n = Number(du[1]) * (/^h/i.test(du[2]) ? 60 : 1);
    if (n > 0 && n <= 24 * 60) {
      mins = Math.round(n);
      rest = rest.replace(du[0], '');
    }
  }
  const dm = rest.match(DAY);
  if (dm) {
    day = dayFor(dm[1], today);
    rest = rest.replace(dm[0], '');
  }
  const tg = rest.match(TAG);
  if (tg) {
    identityId = identityForTag(tg[1], identities);
    rest = rest.replace(tg[0], '');
  }
  if (!always && !VERBS.test(t) && !day && !time && mins === null) return null;
  rest = rest.replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').trim();
  if (!rest) return null;
  return { title: rest.charAt(0).toUpperCase() + rest.slice(1), day, time, mins, identityId };
}

/** A note's text and tags: every #tag that names an identity is taken out of the text and returned. */
export function stripTags(text: string, identities: { id: string; name: string }[]): { body: string; identityIds: string[] } {
  const identityIds: string[] = [];
  const body = text
    .replace(/#(\w+)/g, (whole, tag: string) => {
      const id = identityForTag(tag, identities);
      if (!id) return whole;
      if (!identityIds.includes(id)) identityIds.push(id);
      return '';
    })
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { body, identityIds };
}

export type GroupBy = 'day' | 'week' | 'month' | 'year';

/** The group a day falls in: the day itself, its Monday, the 1st of its month, or its year. */
export function groupKey(day: string, by: GroupBy): string {
  if (by === 'week') return weekStart(day);
  if (by === 'month') return monthStart(day);
  if (by === 'year') return day.slice(0, 4);
  return day;
}

/** A group's heading, said relative to today where that reads better: "Yesterday", "Last week", "This month". */
export function groupLabel(key: string, by: GroupBy, today: string): string {
  if (by === 'day') return key === today ? 'Today' : key === addDays(today, -1) ? 'Yesterday' : fmt.dowShort(key);
  if (by === 'week') {
    const thisWeek = weekStart(today);
    return key === thisWeek ? 'This week' : key === addDays(thisWeek, -7) ? 'Last week' : `Week of ${fmt.short(key)}`;
  }
  if (by === 'month') return key === monthStart(today) ? 'This month' : fmt.monthYear(parseDay(key).getTime());
  return key === today.slice(0, 4) ? 'This year' : key;
}

/** Notes grouped by day, week, month or year: newest group first, each group in the order written. */
export function groupEntries(entries: JournalEntry[], by: GroupBy): { key: string; entries: JournalEntry[] }[] {
  const groups = new Map<string, JournalEntry[]>();
  for (const e of [...entries].sort((a, b) => a.loggedAt - b.loggedAt)) {
    const key = groupKey(dayKey(e.loggedAt), by);
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }
  return [...groups.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([key, list]) => ({ key, entries: list }));
}

/** Which notes to show. Every part is optional; an empty filter shows everything. */
export interface JournalFilter {
  /** Words that must all appear in the note, in any order, ignoring case. */
  query: string;
  /** Tagged with any of these; 'untagged' matches notes with no tag. */
  tags: (string | 'untagged')[];
  type: 'all' | 'notes' | 'tasks';
  /** Inclusive YYYY-MM-DD bounds; null leaves that side open. */
  from: string | null;
  to: string | null;
}

export const NO_FILTER: JournalFilter = { query: '', tags: [], type: 'all', from: null, to: null };

/** How many parts of the filter are set, search included: for the filter button's badge. */
export const filterCount = (f: JournalFilter) => (f.query.trim() ? 1 : 0) + (f.tags.length ? 1 : 0) + (f.type !== 'all' ? 1 : 0) + (f.from || f.to ? 1 : 0);

export function filterEntries(entries: JournalEntry[], f: JournalFilter): JournalEntry[] {
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((e) => {
    const day = dayKey(e.loggedAt);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (f.type === 'tasks' && !e.taskId) return false;
    if (f.type === 'notes' && e.taskId) return false;
    if (f.tags.length && !f.tags.some((t) => (t === 'untagged' ? e.identityIds.length === 0 : e.identityIds.includes(t)))) return false;
    if (words.length) {
      const body = e.body.toLowerCase();
      if (!words.every((w) => body.includes(w))) return false;
    }
    return true;
  });
}
