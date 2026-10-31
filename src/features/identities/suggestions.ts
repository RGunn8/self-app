// AI suggestions (OpenAI, via convex/ai.ts): trackers for a new identity (convex/suggestions.ts), and
// whole identities with trackers from what someone wrote at onboarding (convex/onboarding.ts). The
// shapes the model answers in, and the rules that turn its answers into things the app can create as-is.
import { z } from 'zod/v4';

// Server code imports this file, so it may only depend on pure modules (no repos, no React Native).
import type { Priority } from '@/features/identities/model';
import type { Metric, Weight } from '@/features/metrics/model';

export const MAX_SUGGESTIONS = 5;

/** How to suggest good trackers; shared by both prompts so the advice never drifts apart. */
export const TRACKER_GUIDANCE = `Good trackers:
- are actions the person takes (runs, pages written, evenings off the phone), not outcomes they don't control (weight, sales);
- are something they can log in a few seconds, with a short unit;
- start with a realistic target for someone beginning, which they can raise later;
- mix daily and weekly where it fits: weekly suits things that don't happen every day;
- use "atMost" only for things to keep under a limit (drinks, screen time), with "total" aggregation;
- use "count" with unit like "sessions" when each log is one occurrence; use "total" when logs add an amount; "average" for things like hours of sleep.
Mark the one tracker that best captures the identity as high importance, supporting ones as normal or low.
Don't give medical or diet advice; keep anything health-related general.`;

/** One tracker as the model describes it. Free of length/range constraints; those are enforced on cleaning. */
const trackerSchema = z.object({
  name: z.string().describe('Short tracker name, 1-4 words, e.g. "Runs", "Words written"'),
  why: z.string().describe('One short sentence on how this shows the identity'),
  aggregation: z.enum(['total', 'average', 'count', 'max', 'min']),
  unit: z.string().describe('Short unit, e.g. "mi", "min", "pages", "sessions"'),
  target: z.number(),
  period: z.enum(['day', 'week', 'month']),
  direction: z.enum(['atLeast', 'atMost']),
  defaultAmount: z.number().describe('The amount one log usually adds'),
  step: z.number().describe('How much the stepper changes per tap'),
  importance: z.enum(['high', 'normal', 'low']),
});

export const suggestionSchema = z.object({ suggestions: z.array(trackerSchema) });

export type RawSuggestions = z.infer<typeof suggestionSchema>;

export type SuggestedTracker = Pick<Metric, 'name' | 'aggregation' | 'unit' | 'target' | 'period' | 'direction' | 'source' | 'defaultAmount' | 'step'> & {
  why: string;
  weight: Weight;
};

const WEIGHT: Record<RawSuggestions['suggestions'][number]['importance'], Weight> = { high: 4, normal: 2, low: 1 };
const positive = (n: number, fallback: number) => (Number.isFinite(n) && n > 0 ? n : fallback);
const clip = (s: string, n: number) => s.trim().replace(/\s+/g, ' ').slice(0, n);

/**
 * Make an answer safe to create: sensible numbers, short labels, no duplicates of each other or of
 * trackers the person already has, and at most MAX_SUGGESTIONS.
 */
export function cleanSuggestions(raw: RawSuggestions, existingNames: string[]): SuggestedTracker[] {
  const seen = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const out: SuggestedTracker[] = [];
  for (const s of raw.suggestions) {
    const name = clip(s.name, 40);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const isCount = s.aggregation === 'count';
    const target = positive(s.target, 1);
    out.push({
      name,
      why: clip(s.why, 140),
      aggregation: s.aggregation,
      unit: clip(s.unit, 16) || (isCount ? 'times' : 'x'),
      target,
      period: s.period,
      direction: s.direction,
      source: 'manual',
      defaultAmount: isCount ? 1 : positive(s.defaultAmount, Math.max(1, Math.round(target / 5))),
      step: isCount ? 1 : positive(s.step, 1),
      weight: WEIGHT[s.importance],
    });
    if (out.length === MAX_SUGGESTIONS) break;
  }
  return out;
}

// ── Identities from what someone wrote at onboarding ────────────────────────────────────────

export const MAX_IDENTITIES = 4;
export const MAX_TRACKERS_EACH = 4;
const MAX_CORE = 2;

/** Accent keys in palette order (src/shared/theme/tokens.ts identityAccents); listed here so the server needn't import theme code. */
export const ACCENTS = ['runner', 'parent', 'writer', 'financial', 'musician', 'teal'] as const;
const FALLBACK_MARKER = '🌱';

export const identitySuggestionSchema = z.object({
  identities: z.array(
    z.object({
      name: z.string().describe('Who the person wants to be, 1-3 words, e.g. "Runner", "Present parent"'),
      marker: z.string().describe('One emoji'),
      accent: z.enum(ACCENTS),
      priority: z.enum(['core', 'important', 'supporting']),
      description: z.string().describe('One short second-person sentence on what this identity means to them'),
      trackers: z.array(trackerSchema),
    }),
  ),
});

export type RawIdentitySuggestions = z.infer<typeof identitySuggestionSchema>;

export interface SuggestedIdentity {
  name: string;
  marker: string;
  accent: (typeof ACCENTS)[number];
  priority: Priority;
  description: string;
  /** A tracker suggested under two identities has the same name and settings in both (trackerKey), and becomes one tracker linked to both. */
  trackers: SuggestedTracker[];
}

/** Trackers are matched across identities by name, ignoring case; results arrive as JSON, so not by reference. */
export const trackerKey = (t: { name: string }) => t.name.trim().toLowerCase();

/** One emoji (sequences included), never letters or digits. */
const isMarker = (m: string) => m.length > 0 && m.length <= 16 && !/[\x00-\x7F]/.test(m);

/**
 * Make an onboarding answer safe to create: at most MAX_IDENTITIES with distinct names and colours,
 * at most MAX_TRACKERS_EACH trackers each, at most two core, and a tracker named the same under
 * several identities shared between them (as Sleep is for a runner and a parent).
 */
export function cleanIdentitySuggestions(raw: RawIdentitySuggestions): SuggestedIdentity[] {
  const names = new Set<string>();
  const accents = new Set<string>();
  const trackers = new Map<string, SuggestedTracker>();
  let core = 0;
  const out: SuggestedIdentity[] = [];
  for (const r of raw.identities) {
    const name = clip(r.name, 40);
    if (!name || names.has(name.toLowerCase())) continue;
    names.add(name.toLowerCase());
    const accent = !accents.has(r.accent) ? r.accent : (ACCENTS.find((a) => !accents.has(a)) ?? r.accent);
    accents.add(accent);
    const priority: Priority = r.priority === 'core' && core >= MAX_CORE ? 'important' : r.priority;
    if (priority === 'core') core++;
    const own = cleanSuggestions({ suggestions: r.trackers }, []).slice(0, MAX_TRACKERS_EACH);
    out.push({
      name,
      marker: isMarker(r.marker.trim()) ? r.marker.trim() : FALLBACK_MARKER,
      accent,
      priority,
      description: clip(r.description, 160),
      trackers: own.map((t) => {
        const key = trackerKey(t);
        if (!trackers.has(key)) trackers.set(key, t);
        return trackers.get(key)!;
      }),
    });
    if (out.length === MAX_IDENTITIES) break;
  }
  return out;
}
