// What the Today widget shows, worked out in the app. The widget runs in its own runtime and can't
// reach app code, so everything it displays (words and colours included) arrives as plain props.
// Props are stored in UserDefaults, which can't hold null: absent values are left out instead.
import { dayPlan, formatTime } from '@/features/planning/domain';
import { type DayData, dayScore } from '@/features/progress/dayScore';
import type { Settings } from '@/features/settings/model';
import { fmt, parseDay } from '@/shared/lib/dates';
import { colors, darkColors, identityAccents, identityAccentsDark } from '@/shared/theme/tokens';

export const WIDGET_ITEMS = 4;

/** A colour for light and dark, picked in the widget from its own colour scheme. */
export interface Tone {
  light: string;
  dark: string;
}

export interface WidgetItem {
  title: string;
  /** Left out for anytime plans. */
  time?: string;
  done: boolean;
  color: Tone;
}

export interface TodayWidgetProps {
  signedIn: boolean;
  /** e.g. "Saturday" */
  label: string;
  /** Day score fill, 0..1; left out when the day score is off. */
  ring?: number;
  /** The one line under the ring: "2 of 4 kept", "Plan your day", … */
  headline: string;
  items: WidgetItem[];
  /** Plans left out of `items` for room. */
  more: number;
  colors: { bg: Tone; ink: Tone; muted: Tone; accent: Tone; track: Tone };
}

const palette: TodayWidgetProps['colors'] = {
  bg: { light: colors.bg, dark: darkColors.surface },
  ink: { light: colors.text, dark: darkColors.text },
  muted: { light: colors.neutral[700], dark: darkColors.textMuted },
  accent: { light: colors.accent, dark: darkColors.accent },
  track: { light: colors.neutral[300], dark: colors.neutral[800] },
};

function accentTone(key: string | undefined): Tone {
  const k = key && key in identityAccents ? (key as keyof typeof identityAccents) : 'runner';
  return { light: identityAccents[k].base, dark: identityAccentsDark[k].base };
}

export const signedOutProps: TodayWidgetProps = {
  signedIn: false,
  label: 'Self',
  headline: 'Sign in to Self',
  items: [],
  more: 0,
  colors: palette,
};

type WidgetSettings = Pick<Settings, 'dayScoreEnabled' | 'planningEnabled'>;

/** The widget for `day`: open plans first (in plan order), then done ones; skipped plans are left out. */
export function todaySummary(day: string, data: DayData, settings: WidgetSettings): TodayWidgetProps {
  const score = dayScore(day, data, settings.planningEnabled);
  const plan = settings.planningEnabled ? dayPlan(day, data).filter((i) => i.status !== 'skipped') : [];
  const open = plan.filter((i) => i.status !== 'done');
  const ordered = [...open, ...plan.filter((i) => i.status === 'done')];
  const accentOf = (id: string | undefined) => data.identities.find((i) => i.id === id)?.accent;

  const items = ordered.slice(0, WIDGET_ITEMS).map((i) => ({
    title: i.title,
    ...(i.time ? { time: formatTime(i.time) } : {}),
    done: i.status === 'done',
    color: accentTone(accentOf(i.identityIds[0])),
  }));

  let headline: string;
  if (score.state === 'paused') headline = 'Paused';
  else if (plan.length > 0) headline = open.length === 0 ? `All ${plan.length} kept` : `${plan.length - open.length} of ${plan.length} kept`;
  else if (score.votes > 0) headline = `${score.votes} ${score.votes === 1 ? 'vote' : 'votes'} today`;
  else headline = settings.planningEnabled ? 'Plan your day' : 'Nothing logged yet';

  return {
    signedIn: true,
    label: fmt.dayName(parseDay(day).getDay()),
    ...(settings.dayScoreEnabled ? { ring: score.fill } : {}),
    headline,
    items,
    more: ordered.length - items.length,
    colors: palette,
  };
}
