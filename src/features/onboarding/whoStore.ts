// "Who do you want to become?": what the person wrote, the identities suggested from it, and which
// of them (and of their trackers) they're keeping. Keyed by the text, so editing it asks again.
import { api } from '@convex/_generated/api';
import { create } from 'zustand';

import { type SuggestedIdentity, trackerKey } from '@/features/identities/suggestions';
import { templateIdentities } from '@/features/identities/templates';
import { convex } from '@/shared/db/client';

interface WhoState {
  text: string;
  /** limit: the free onboarding suggestions are used up. */
  status: 'idle' | 'loading' | 'ready' | 'unavailable' | 'limit';
  identities: SuggestedIdentity[];
  /** Who answered: the AI, or the templates on the phone. */
  source: 'ai' | 'templates' | null;
  /** Indexes of identities being dropped; everything starts kept. */
  droppedIdentities: Set<number>;
  /** `${identityIndex}:${trackerKey}` of trackers being dropped. */
  droppedTrackers: Set<string>;
  asked: string | null;
}

const initial: WhoState = { text: '', status: 'idle', identities: [], source: null, droppedIdentities: new Set(), droppedTrackers: new Set(), asked: null };

export const useWho = create<WhoState>(() => initial);

export const trackerToggleKey = (identityIndex: number, t: { name: string }) => `${identityIndex}:${trackerKey(t)}`;

export const setWhoText = (text: string) => useWho.setState({ text });

/** Ask for suggestions for the current text, unless they're already in hand (or on the way). */
export function requestIdentities(name: string | null, force = false) {
  const text = useWho.getState().text.trim();
  if (!text || (!force && useWho.getState().asked === text && useWho.getState().status !== 'unavailable')) return;
  useWho.setState({ asked: text, status: 'loading', identities: [], source: null, droppedIdentities: new Set(), droppedTrackers: new Set() });
  // When AI can't answer, the on-device templates do.
  const fromTemplates = () => {
    if (useWho.getState().asked !== text) return;
    const identities = templateIdentities(text);
    useWho.setState(identities.length ? { status: 'ready', identities, source: 'templates' } : { status: 'unavailable', identities: [], source: null });
  };
  convex()
    .action(api.onboarding.suggestIdentities, { text, name })
    .then((r) => {
      if (useWho.getState().asked !== text) return;
      if (r.status === 'limit') useWho.setState({ status: 'limit', identities: [], source: null });
      else if (r.status === 'ok' && r.identities.length) useWho.setState({ status: 'ready', identities: r.identities, source: 'ai' });
      else fromTemplates();
    })
    .catch(fromTemplates);
}

const toggled = (set: Set<string | number>, key: string | number) => {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
};

export const toggleIdentity = (i: number) => useWho.setState((s) => ({ droppedIdentities: toggled(s.droppedIdentities, i) as Set<number> }));
export const toggleTracker = (key: string) => useWho.setState((s) => ({ droppedTrackers: toggled(s.droppedTrackers, key) as Set<string> }));
export const resetWho = () => useWho.setState(initial);
