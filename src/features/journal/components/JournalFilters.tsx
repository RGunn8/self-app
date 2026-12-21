import DateTimePicker from '@react-native-community/datetimepicker';
import { Search, SlidersHorizontal, X } from 'lucide-react-native';
import { Pressable, Text, TextInput, View } from 'react-native';

import { filterCount, type JournalFilter, NO_FILTER } from '@/features/journal/domain';
import { Chip, HeaderAction, ICON_STROKE, Overline, Row, Segmented } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { addDays, dayKey, fmt, monthStart, parseDay } from '@/shared/lib/dates';
import { accentFor, useTheme } from '@/shared/theme';

export type When = 'any' | 'today' | 'week' | 'month' | 'custom';

const WHEN: { key: When; label: string }[] = [
  { key: 'any', label: 'Any time' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'month', label: 'This month' },
  { key: 'custom', label: 'Pick dates' },
];

/** The date bounds a quick choice stands for. Custom keeps whatever was picked. */
export function rangeFor(when: When, today: string, current: Pick<JournalFilter, 'from' | 'to'>): Pick<JournalFilter, 'from' | 'to'> {
  switch (when) {
    case 'today':
      return { from: today, to: today };
    case 'week':
      return { from: addDays(today, -6), to: today };
    case 'month':
      return { from: monthStart(today), to: today };
    case 'custom':
      return { from: current.from ?? addDays(today, -29), to: current.to ?? today };
    default:
      return { from: null, to: null };
  }
}

type Who = { id: string; name: string; accent: string };

/**
 * Search and filters for the journal: words, when it was written, which identity it's tagged for,
 * and whether it became a task. The panel opens from the sliders button; when it's closed, what's
 * set shows as chips you can clear.
 */
export function JournalFilters({
  filter,
  onChange,
  when,
  onWhen,
  open,
  onToggle,
  identities,
  today,
  planning,
}: {
  filter: JournalFilter;
  onChange: (f: JournalFilter) => void;
  when: When;
  onWhen: (w: When) => void;
  open: boolean;
  onToggle: () => void;
  identities: Who[];
  today: string;
  planning: boolean;
}) {
  const p = useTheme();
  const set = (part: Partial<JournalFilter>) => onChange({ ...filter, ...part });
  const pickWhen = (w: When) => {
    onWhen(w);
    set(rangeFor(w, today, filter));
  };
  const toggleTag = (id: string) => set({ tags: filter.tags.includes(id) ? filter.tags.filter((t) => t !== id) : [...filter.tags, id] });
  // The search box counts on its own; the badge is for what's in the panel.
  const panelCount = filterCount({ ...filter, query: '' });
  const nameOf = (id: string) => (id === 'untagged' ? 'Untagged' : (identities.find((i) => i.id === id)?.name ?? 'Archived'));
  const whenLabel = when === 'custom' && filter.from && filter.to ? fmt.span(filter.from, filter.to) : WHEN.find((w) => w.key === when)?.label;

  return (
    <View className="gap-2.5">
      <Row className="gap-2">
        <Row className="h-input flex-1 gap-2 rounded-pill border-[1.5px] border-field-border bg-field px-3.5">
          <Search size={18} color={p.textMuted} strokeWidth={ICON_STROKE} />
          <TextInput
            value={filter.query}
            onChangeText={(query) => set({ query })}
            placeholder="Search notes"
            placeholderTextColor={p.textMuted}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search notes"
            className="flex-1 font-body text-[15px] text-ink"
          />
          {filter.query ? (
            <Pressable onPress={() => set({ query: '' })} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
              <X size={16} color={p.textMuted} strokeWidth={ICON_STROKE} />
            </Pressable>
          ) : null}
        </Row>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={panelCount ? `Filters, ${panelCount} on` : 'Filters'}
          accessibilityState={{ expanded: open }}
          className={cx('h-input w-input items-center justify-center rounded-full', open || panelCount ? 'bg-selected' : 'bg-chip')}>
          <SlidersHorizontal size={20} color={open || panelCount ? p.onSelected : p.text} strokeWidth={ICON_STROKE} />
          {panelCount && !open ? (
            <View className="absolute -right-0.5 -top-0.5 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1">
              <Text className="font-body-bold text-[11px] leading-[13px] text-on-accent">{panelCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </Row>

      {open ? (
        <View className="gap-4 rounded-card bg-card p-4">
          <View className="gap-2">
            <Overline>When</Overline>
            <Row className="flex-wrap">
              {WHEN.map((w) => (
                <Chip key={w.key} label={w.label} selected={when === w.key} onPress={() => pickWhen(w.key)} />
              ))}
            </Row>
            {when === 'custom' && filter.from && filter.to ? (
              <Row className="flex-wrap gap-3">
                <Row className="gap-1">
                  <Text className="font-body-semibold text-label text-muted">From</Text>
                  <DateTimePicker
                    value={parseDay(filter.from)}
                    mode="date"
                    display="compact"
                    maximumDate={parseDay(filter.to)}
                    onChange={(_, d) => d && set({ from: dayKey(d) })}
                    accentColor={p.accent}
                    themeVariant={p.scheme}
                  />
                </Row>
                <Row className="gap-1">
                  <Text className="font-body-semibold text-label text-muted">To</Text>
                  <DateTimePicker
                    value={parseDay(filter.to)}
                    mode="date"
                    display="compact"
                    minimumDate={parseDay(filter.from)}
                    onChange={(_, d) => d && set({ to: dayKey(d) })}
                    accentColor={p.accent}
                    themeVariant={p.scheme}
                  />
                </Row>
              </Row>
            ) : null}
          </View>

          {identities.length ? (
            <View className="gap-2">
              <Overline>Tagged</Overline>
              <Row className="flex-wrap">
                {identities.map((i) => {
                  const on = filter.tags.includes(i.id);
                  const acc = accentFor(p, i.accent);
                  return <Chip key={i.id} label={i.name} selected={on} tint={on ? acc.tint : undefined} fg={on ? acc.deep : undefined} onPress={() => toggleTag(i.id)} />;
                })}
                <Chip label="Untagged" selected={filter.tags.includes('untagged')} onPress={() => toggleTag('untagged')} />
              </Row>
            </View>
          ) : null}

          {planning ? (
            <View className="gap-2">
              <Overline>Type</Overline>
              <Segmented
                accessibilityLabel="Type"
                options={[
                  { key: 'all', label: 'All' },
                  { key: 'notes', label: 'Notes' },
                  { key: 'tasks', label: 'Became tasks' },
                ]}
                value={filter.type}
                onChange={(type) => set({ type })}
              />
            </View>
          ) : null}

          <Row className="justify-between">
            {panelCount ? (
              <HeaderAction
                label="Clear filters"
                onPress={() => {
                  onWhen('any');
                  onChange({ ...NO_FILTER, query: filter.query });
                }}
              />
            ) : (
              <View />
            )}
            <HeaderAction label="Done" bold onPress={onToggle} />
          </Row>
        </View>
      ) : panelCount ? (
        <Row className="flex-wrap gap-1.5">
          {when !== 'any' ? <ActiveChip label={whenLabel ?? 'Dates'} onClear={() => pickWhen('any')} /> : null}
          {filter.tags.map((t) => (
            <ActiveChip key={t} label={nameOf(t)} onClear={() => toggleTag(t)} />
          ))}
          {filter.type !== 'all' ? <ActiveChip label={filter.type === 'tasks' ? 'Became tasks' : 'Notes only'} onClear={() => set({ type: 'all' })} /> : null}
        </Row>
      ) : null}
    </View>
  );
}

/** A filter that's on, with an × to turn it off. */
function ActiveChip({ label, onClear }: { label: string; onClear: () => void }) {
  const p = useTheme();
  return (
    <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel={`Remove filter: ${label}`} className="flex-row items-center gap-1 rounded-pill bg-chip py-1 pl-2.5 pr-2 active:bg-neutral-300">
      <Text className="font-body-bold text-[12px] leading-4 text-ink">{label}</Text>
      <X size={13} color={p.textMuted} strokeWidth={ICON_STROKE} />
    </Pressable>
  );
}
