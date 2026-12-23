import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { DayRecap } from '@/features/days/components/DayRecap';
import { dayIdentities, firstActivityDay, logByDay } from '@/features/logging/domain';
import { dayPlan } from '@/features/planning/domain';
import { usePlanData } from '@/features/planning/views';
import { type DayMark, MonthCalendar } from '@/shared/components/calendar';
import { Card, Chip } from '@/shared/components/ui';
import { monthStart, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';
import { accentFor, useTheme } from '@/shared/theme';

/** Month calendar of the whole day; pick a date to see what you did. */
export function LogCalendar() {
  const p = useTheme();
  const s = useData();
  const t = today();
  const planData = usePlanData();
  const [month, setMonth] = useState(monthStart(t));
  const [selected, setSelected] = useState(t);
  const [identityId, setIdentityId] = useState<string | null>(null);

  const colorOf = useMemo(() => new Map(s.identities.map((i) => [i.id, accentFor(p, i.accent).base])), [s.identities, p]);
  const order = useMemo(() => s.identities.map((i) => i.id), [s.identities]);
  const byDay = useMemo(
    () => logByDay({ entries: s.entries, metrics: s.metrics, links: s.links, completions: s.completions, systems: s.systems, systemIdentities: s.systemIdentities }, identityId),
    [s.entries, s.metrics, s.links, s.completions, s.systems, s.systemIdentities, identityId],
  );
  const marks = useMemo(() => {
    const out = new Map<string, DayMark>();
    const put = (day: string, ids: string[]) => {
      const dots = ids.length ? ids.map((id) => colorOf.get(id) ?? p.textMuted) : [p.textMuted];
      const prev = out.get(day);
      out.set(day, { dots: prev?.dots ? [...new Set([...prev.dots, ...dots])].slice(0, 3) : dots });
    };
    for (const [day, log] of byDay) put(day, dayIdentities(log, order, identityId));
    const planDays = new Set(s.plans.filter((plan) => plan.day <= t).map((plan) => plan.day));
    for (const day of planDays) {
      for (const item of dayPlan(day, planData)) {
        if (identityId && !item.identityIds.includes(identityId)) continue;
        put(day, identityId ? [identityId] : order.filter((id) => item.identityIds.includes(id)));
      }
    }
    if (!identityId) {
      for (const record of s.days) {
        if (record.day > t) continue;
        if (!out.has(record.day)) put(record.day, []);
      }
    }
    return out;
  }, [byDay, order, identityId, colorOf, p.textMuted, s.plans, s.days, planData, t]);

  const first = firstActivityDay({ entries: s.entries, completions: s.completions, plans: s.plans, days: s.days });

  return (
    <View className="gap-3">
      {s.identities.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          <Chip label="All" selected={identityId === null} onPress={() => setIdentityId(null)} />
          {s.identities.map((i) => (
            <Chip key={i.id} label={i.name} selected={identityId === i.id} onPress={() => setIdentityId(i.id)} />
          ))}
        </ScrollView>
      ) : null}

      <Card>
        <MonthCalendar
          month={month}
          onMonthChange={setMonth}
          minMonth={first ? monthStart(first) : monthStart(t)}
          maxMonth={monthStart(t)}
          selected={selected}
          onSelect={setSelected}
          marks={marks}
        />
      </Card>

      <DayRecap day={selected} identityId={identityId} />
    </View>
  );
}
