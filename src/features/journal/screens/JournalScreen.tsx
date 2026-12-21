import { NotebookPen } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CaptureBar, whenWords } from '@/features/journal/components/CaptureBar';
import { JournalFilters, type When } from '@/features/journal/components/JournalFilters';
import { filterCount, filterEntries, type GroupBy, groupEntries, groupLabel, type JournalFilter, NO_FILTER, parseCapture } from '@/features/journal/domain';
import type { JournalEntry } from '@/features/journal/model';
import { journalRepo } from '@/features/journal/repo';
import { useJournal } from '@/features/journal/store';
import { setGroupBy, useGroupBy } from '@/features/journal/viewPrefs';
import { addCapturedPlan } from '@/features/planning/actions';
import { plansRepo } from '@/features/planning/repo';
import { toast } from '@/shared/components/toast';
import { Button, Chip, HeaderAction, NavHeader, Overline, Pill, Row, Segmented } from '@/shared/components/ui';
import { dayKey, fmt } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

type Who = { id: string; name: string; accent: string };

/** One note: when, what, who it's tagged for, and the offer to make it a plan when it reads like one. */
/** `withDate` adds the day above the time, for groups longer than a day. */
function Note({ entry, identities, today, planning, withDate }: { entry: JournalEntry; identities: Who[]; today: string; planning: boolean; withDate: boolean }) {
  const p = useTheme();
  const [editing, setEditing] = useState(false);
  const tagIds = entry.identityIds;
  const tags = identities.filter((i) => tagIds.includes(i.id));
  const capture = useMemo(
    () => (planning && !entry.taskId ? parseCapture(entry.body, identities, today) : null),
    [planning, entry.taskId, entry.body, identities, today],
  );

  const toPlan = () => {
    if (!capture) return;
    // A day named in an old note may have passed; the plan goes on today instead.
    const day = capture.day && capture.day < today ? today : (capture.day ?? today);
    const identityId = tagIds[0] ?? capture.identityId;
    const planId = addCapturedPlan({ title: capture.title, day, time: capture.time, identityId });
    if (!planId) return;
    journalRepo.setTask(entry.id, planId);
    toast(`Plan added · ${whenWords(day, capture.time, today)}`, {
      label: 'Undo',
      onPress: () => {
        plansRepo.remove(planId);
        journalRepo.setTask(entry.id, null);
      },
    });
  };
  const remove = () =>
    Alert.alert('Delete this note?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const gone = journalRepo.remove(entry.id);
          toast('Note deleted', gone ? { label: 'Undo', onPress: () => journalRepo.restore(gone) } : undefined);
        },
      },
    ]);

  return (
    <View className="flex-row gap-3">
      <View className="w-[60px]">
        {withDate ? <Text className="font-body-bold text-caption leading-5 text-ink">{fmt.short(dayKey(entry.loggedAt))}</Text> : null}
        <Text className="font-body-semibold text-caption leading-5 text-muted">{fmt.time(entry.loggedAt)}</Text>
      </View>
      <View className="flex-1 gap-2 pb-2">
        <Pressable onLongPress={remove} accessibilityHint="Hold to delete">
          <Text className="font-body text-[15px] leading-[23px] text-ink">{entry.body}</Text>
        </Pressable>
        <Row className="flex-wrap gap-1.5">
          {tags.map((i) => {
            const acc = accentFor(p, i.accent);
            return <Pill key={i.id} label={i.name} bg={acc.tint} fg={acc.deep} />;
          })}
          {identities.length ? (
            <Pressable
              onPress={() => setEditing((e) => !e)}
              accessibilityRole="button"
              accessibilityState={{ expanded: editing }}
              accessibilityLabel={tags.length ? 'Edit tags' : 'Tag an identity'}
              className="rounded-pill bg-chip px-2.5 py-1 active:bg-neutral-300">
              <Text className="font-body-bold text-[12px] leading-4 text-ink">{editing ? 'Done' : tags.length ? 'Edit' : '+ Tag'}</Text>
            </Pressable>
          ) : null}
          {capture ? (
            <Pressable onPress={toPlan} accessibilityRole="button" className="rounded-pill border-[1.5px] border-dashed border-field-border px-2.5 py-[3px] active:bg-chip">
              <Text numberOfLines={1} className="font-body-bold text-[12px] leading-4 text-accent-text">
                + Plan: {capture.title}
              </Text>
            </Pressable>
          ) : null}
          {entry.taskId ? <Text className="font-body-semibold text-caption text-muted">Made into a plan</Text> : null}
        </Row>
        {editing ? (
          <View className="gap-2 rounded-md bg-card p-2.5">
            <Text className="font-body text-caption text-muted">Tag as many as fit</Text>
            <Row className="flex-wrap gap-1.5">
              {identities.map((i) => (
                <Chip key={i.id} label={i.name} selected={tagIds.includes(i.id)} onPress={() => journalRepo.toggleIdentity(entry.id, i.id)} />
              ))}
            </Row>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The Journal tab: notes under the day and time they were written, with the capture bar at the bottom. */
export default function JournalScreen() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const today = useData((s) => s.day);
  const journal = useJournal((s) => s.entries);
  const all = useData((s) => s.identities);
  const planning = useData((s) => s.settings.planningEnabled);
  const identities = useMemo(() => all.filter((i) => i.archivedAt === null), [all]);
  const [filter, setFilter] = useState<JournalFilter>(NO_FILTER);
  const [when, setWhen] = useState<When>('any');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtering = filterCount(filter) > 0;
  const shown = useMemo(() => filterEntries(journal, filter), [journal, filter]);
  const groupBy = useGroupBy();
  const days = useMemo(() => groupEntries(shown, groupBy), [shown, groupBy]);
  const clearAll = () => {
    setFilter(NO_FILTER);
    setWhen('any');
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      <NavHeader />
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerClassName="gap-4 px-gutter" contentContainerStyle={{ paddingBottom: insets.bottom + 220 }}>
        <View className="gap-1">
          <Text className="font-body text-body-sm text-muted">{fmt.full(today)}</Text>
          <Text className="font-heading text-display-lg text-ink">Journal</Text>
        </View>

        {journal.length ? (
          <JournalFilters
            filter={filter}
            onChange={setFilter}
            when={when}
            onWhen={setWhen}
            open={filtersOpen}
            onToggle={() => setFiltersOpen((o) => !o)}
            identities={identities}
            today={today}
            planning={planning}
          />
        ) : null}
        {journal.length ? (
          <Segmented<GroupBy>
            accessibilityLabel="Group notes by"
            options={[
              { key: 'day', label: 'Day' },
              { key: 'week', label: 'Week' },
              { key: 'month', label: 'Month' },
              { key: 'year', label: 'Year' },
            ]}
            value={groupBy}
            onChange={setGroupBy}
          />
        ) : null}
        {filtering ? (
          <Row className="justify-between">
            <Text className="font-body-semibold text-caption text-muted">
              {shown.length} of {journal.length} {journal.length === 1 ? 'note' : 'notes'}
            </Text>
            <HeaderAction label="Show all" onPress={clearAll} />
          </Row>
        ) : null}

        {filtering && days.length === 0 ? (
          <View className="gap-1 rounded-card bg-card p-5">
            <Text className="font-heading text-heading-card text-ink">No notes match</Text>
            <Text className="font-body text-body-sm text-muted">Try fewer words, a wider date range, or another tag.</Text>
          </View>
        ) : days.length === 0 ? (
          <View className="items-start gap-3 rounded-card bg-card p-5">
            <View className="h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: p.chip }}>
              <NotebookPen size={22} color={p.accentText} strokeWidth={2.25} />
            </View>
            <Text className="font-heading text-display-sm text-ink">Nothing written yet</Text>
            <Text className="font-body text-body-md text-muted">
              Jot down how something went, what someone said, an idea you don’t want to lose. Add a # and an identity’s name to tag it
              {planning ? ', or write “call mom tomorrow 2pm” to turn it into a plan.' : '.'}
            </Text>
            <Text className="font-body text-caption text-muted">Notes are kept on this device for now.</Text>
            {__DEV__ ? <Button kind="secondary" label="Add sample notes" onPress={() => journalRepo.seedSamples(identities)} /> : null}
          </View>
        ) : (
          days.map((d) => (
            <View key={d.key} className="gap-3">
              <Row className="justify-between">
                <Overline>{groupLabel(d.key, groupBy, today)}</Overline>
                {groupBy !== 'day' ? (
                  <Text className="font-body-semibold text-caption text-muted">
                    {d.entries.length} {d.entries.length === 1 ? 'note' : 'notes'}
                  </Text>
                ) : null}
              </Row>
              {d.entries.map((e) => (
                <Note key={e.id} entry={e} identities={identities} today={today} planning={planning} withDate={groupBy !== 'day'} />
              ))}
            </View>
          ))
        )}
      </ScrollView>
      <CaptureBar />
    </View>
  );
}
