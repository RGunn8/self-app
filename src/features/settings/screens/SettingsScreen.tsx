import DateTimePicker from '@react-native-community/datetimepicker';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Alert, Switch, Text, View } from 'react-native';

import { AccountSection } from '@/features/account/components/AccountSection';
import { ProSection } from '@/features/billing/components/ProSection';
import { identitiesRepo } from '@/features/identities/repo';
import { HOURS_MAX, HOURS_MIN } from '@/features/planning/budget';
import { setDefaultHours, useDefaultHours } from '@/features/planning/budgetStore';
import { TimeChoice } from '@/features/planning/components/TimeChoice';
import {
  type CustomSection,
  DAY_LAYOUTS,
  dayLayoutOf,
  formatTime,
  parseCustomSections,
  stringifyCustomSections,
} from '@/features/planning/domain';
import { setPlanReminders } from '@/features/planning/reminders';
import { pickAndRestore, shareBackup } from '@/features/settings/backup';
import { settingsRepo } from '@/features/settings/repo';
import { CheckinSchedule } from '@/features/week/components/CheckinSchedule';
import { requestCheckinPermission, scheduleWeeklyCheckin } from '@/features/week/notifications';
import { toast } from '@/shared/components/toast';
import { Chip, CountStepper, HeaderAction, Input, ListRow, NavHeader, Row, RowBlock, RowGroup, Screen, Segmented } from '@/shared/components/ui';
import { clearAll, seedDemo } from '@/shared/db/seed';
import { dayKey, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { useTheme } from '@/shared/theme';

const pad = (n: number) => String(n).padStart(2, '0');
const toDate = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};

function CustomSections({ sections, onChange }: { sections: CustomSection[]; onChange: (next: CustomSection[]) => void }) {
  const p = useTheme();
  const save = (next: CustomSection[]) => onChange(next);
  return (
    <View className="gap-3">
      {sections.map((s, i) => (
        <View key={s.id} className="gap-2 rounded-md bg-card px-3 py-3">
          <Input value={s.name} onChangeText={(name) => save(sections.map((x, j) => (j === i ? { ...x, name } : x)))} placeholder="Section name" />
          <Row className="justify-between">
            <Text className="font-body-semibold text-caption text-muted">Starts {formatTime(s.start)}</Text>
            <DateTimePicker
              value={toDate(s.start)}
              mode="time"
              display="compact"
              minuteInterval={5}
              onChange={(_, d) => d && save(sections.map((x, j) => (j === i ? { ...x, start: `${pad(d.getHours())}:${pad(d.getMinutes())}` } : x)))}
              accentColor={p.accent}
              themeVariant={p.scheme}
            />
          </Row>
          {sections.length > 1 ? (
            <HeaderAction label="Remove" onPress={() => save(sections.filter((_, j) => j !== i))} />
          ) : null}
        </View>
      ))}
      <Chip
        label="+ Add a section"
        onPress={() => save([...sections, { id: `s${Date.now()}`, name: 'New section', start: '12:00' }])}
      />
    </View>
  );
}

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function SettingsScreen() {
  const p = useTheme();
  const s = useData();
  const st = s.settings;
  const hours = useDefaultHours();
  const layout = dayLayoutOf(st.dayLayout);
  const sections = parseCustomSections(st.daySections);
  const advanced = st.advancedPlanning ?? false;
  const archived = s.identities.filter((i) => i.archivedAt !== null);

  const update = (patch: Parameters<typeof settingsRepo.update>[0]) => {
    settingsRepo.update(patch);
    if ('checkinEnabled' in patch || 'checkinDay' in patch || 'checkinTime' in patch) scheduleWeeklyCheckin().catch(() => {});
  };

  const toggleCheckin = async (on: boolean) => {
    if (on && !(await requestCheckinPermission())) {
      Alert.alert('Notifications are off', 'Turn on notifications for this app in iOS Settings to get the weekly check-in.');
      return;
    }
    update({ checkinEnabled: on });
  };

  const toggleNudges = async (on: boolean) => {
    if (on && !(await requestCheckinPermission())) {
      Alert.alert('Notifications are off', 'Turn on notifications for this app in iOS Settings to get encouragement on tough weeks.');
      return;
    }
    update({ toughWeekNudges: on });
  };

  const exportCsv = async () => {
    const metrics = new Map(s.metrics.map((m) => [m.id, m]));
    const rows = [['date', 'time', 'metric', 'value', 'unit', 'identities', 'source']];
    for (const e of s.entries) {
      const m = metrics.get(e.metricId);
      const ids = s.links.filter((l) => l.metricId === e.metricId).map((l) => s.identities.find((i) => i.id === l.identityId)?.name);
      rows.push([dayKey(e.loggedAt), new Date(e.loggedAt).toTimeString().slice(0, 5), m?.name ?? '', String(e.value), m?.unit ?? '', ids.filter(Boolean).join('; '), e.systemCompletionId ? 'system' : e.source]);
    }
    const file = new File(Paths.cache, `identity-dashboard-${dayKey(Date.now())}.csv`);
    file.create({ overwrite: true });
    await file.write(rows.map((r) => r.map(csvCell).join(',')).join('\n'));
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv' });
  };

  return (
    <Screen modal header={<NavHeader title="Settings" back={false} right={<HeaderAction label="Done" bold onPress={() => router.back()} />} />}>
      <Text className="font-heading text-display-lg text-ink">Settings</Text>

      <RowGroup title="Planning">
        <ListRow
          title="Plan when you’ll act"
          sub="Today shows what matters for the day. Turning planning off hides the list; your plans are kept."
          right={
            <Switch
              value={st.planningEnabled}
              onValueChange={(on) => update(on ? { planningEnabled: true } : { planningEnabled: false, startTab: 'identities' })}
              trackColor={{ true: p.accent }}
            />
          }
        />
        {st.planningEnabled ? (
          <ListRow
            title="Advanced planning"
            sub="Week planning, day sections, budget, and the full Plan day flow. Off: a simple daily list on Today."
            right={<Switch value={advanced} onValueChange={(on) => update({ advancedPlanning: on })} trackColor={{ true: p.accent }} />}
          />
        ) : null}
        {st.planningEnabled && advanced ? (
          <>
            <ListRow title="Plan today" onPress={() => router.push({ pathname: '/plan/[day]', params: { day: today() } })} />
            <ListRow title="Plan week" onPress={() => router.push('/plan')} />
            <ListRow title="How planning works" onPress={() => router.push('/plan/guide')} />
            <ListRow
              title="Hours in a day"
              sub="How much time a day can hold for plans. You can change it for one day when you plan that day."
              right={<CountStepper value={hours} min={HOURS_MIN} max={HOURS_MAX} onChange={setDefaultHours} noun="hours" />}
            />
            <RowBlock label="How the day is sectioned" help={DAY_LAYOUTS.find((x) => x.key === layout)?.help}>
              <Row className="flex-wrap">
                {DAY_LAYOUTS.map((x) => (
                  <Chip key={x.key} label={x.label} selected={layout === x.key} onPress={() => update({ dayLayout: x.key })} />
                ))}
              </Row>
              {layout === 'custom' ? <CustomSections sections={sections} onChange={(next) => update({ daySections: stringifyCustomSections(next) })} /> : null}
            </RowBlock>
          </>
        ) : null}
        <RowBlock
          label="Lock today’s targets"
          help="After this, today’s targets can’t change, so they can’t move once the day is underway. Your note can. Days ahead are always open.">
          <TimeChoice value={st.planLockTime ?? null} onChange={(v) => update({ planLockTime: v })} fallback="12:00" labels={['Never', 'At a time']} />
        </RowBlock>
      </RowGroup>

      <RowGroup title="Weekly check-in">
        <ListRow
          title="Weekly check-in"
          sub="One notification a week, nothing daily"
          right={<Switch value={st.checkinEnabled} onValueChange={toggleCheckin} trackColor={{ true: p.accent }} />}
        />
        {st.checkinEnabled ? <CheckinSchedule flat day={st.checkinDay} time={st.checkinTime} onChange={update} /> : null}
        <ListRow title="See last week" onPress={() => router.push('/week/latest')} />
      </RowGroup>

      <RowGroup title="Reminders">
        {st.planningEnabled ? (
          <ListRow
            title="At planned times"
            sub="Only for plans you gave a time. Off unless you turn it on."
            right={<Switch value={st.planReminders} onValueChange={(on) => { setPlanReminders(on).catch(() => {}); }} trackColor={{ true: p.accent }} />}
          />
        ) : null}
        <ListRow
          title="Encourage me after slow days"
          sub="An evening nudge after a couple of slow days, with a small step to take. Off unless you turn it on."
          right={<Switch value={!!st.toughWeekNudges} onValueChange={(on) => { toggleNudges(on).catch(() => {}); }} trackColor={{ true: p.accent }} />}
        />
      </RowGroup>

      <RowGroup title="Identities">
        <ListRow
          title="Day score"
          sub="A daily read on how you’re doing. It only fills; quiet days aren’t counted against you."
          right={<Switch value={st.dayScoreEnabled} onValueChange={(on) => update({ dayScoreEnabled: on })} trackColor={{ true: p.accent }} />}
        />
        {archived.length ? (
          archived.map((i) => (
            <ListRow
              key={i.id}
              title={i.name}
              sub="Archived · tap to restore"
              onPress={() => {
                identitiesRepo.archive(i.id, false);
                toast(`${i.name} is back in Areas`);
              }}
            />
          ))
        ) : (
          <ListRow title="Archived identities" right={<Text className="font-body-semibold text-label text-ink">0</Text>} />
        )}
      </RowGroup>

      <RowGroup title="Notes">
        <ListRow title="Journal" sub="Notes stay on this device. Capture still lives on Today." onPress={() => router.push('/journal')} />
      </RowGroup>

      <RowGroup title="General">
        <RowBlock label="Appearance">
          <Segmented
            options={[
              { key: 'system', label: 'System' },
              { key: 'light', label: 'Light' },
              { key: 'dark', label: 'Dark' },
            ]}
            value={st.appearance}
            onChange={(v) => update({ appearance: v })}
          />
        </RowBlock>
        <ListRow title="Apple Health" sub="Coming in a later version. Everything is manual for now." />
        <ListRow title="Back up your data" sub="Save everything to one file you can keep in Files or iCloud Drive" onPress={() => shareBackup().catch(() => toast('Couldn’t create the backup'))} />
        <ListRow title="Restore from backup" sub="Replaces the data in your account with a backup file" onPress={() => pickAndRestore().catch(() => toast('Couldn’t open that file'))} />
        <ListRow title="Export data" sub="Every entry, identity and metric as CSV, for spreadsheets" onPress={exportCsv} />
      </RowGroup>

      <ProSection />

      <AccountSection />

      <RowGroup title="About">
        <ListRow title="The method" sub="The ideas behind Self, in five pages" onPress={() => router.push('/about/method')} />
        <ListRow
          title="How alignment works"
          sub="Weighted average of each metric’s progress toward its goal over the last 28 days. Progress caps at 100%. Skipped and paused days are left out. Systems never count directly."
        />
      </RowGroup>

      {__DEV__ ? (
        <RowGroup title="Developer">
          <ListRow
            title="Load demo data"
            sub="Replaces everything with Maya's sample identities"
            onPress={() =>
              Alert.alert('Load demo data?', 'This replaces all identities, metrics and entries.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Load', style: 'destructive', onPress: () => { seedDemo({ replace: true }).catch(() => toast('Couldn’t load demo data')); } },
              ])
            }
          />
          <ListRow
            title="Erase everything"
            onPress={() =>
              Alert.alert('Erase everything?', 'This cannot be undone.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Erase', style: 'destructive', onPress: () => { clearAll().catch(() => toast('Couldn’t erase everything')); } },
              ])
            }
          />
        </RowGroup>
      ) : null}
    </Screen>
  );
}
