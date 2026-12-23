// Tracker suggestions while creating an identity. Asked for when step 1 is done, so they're
// usually ready by step 3; keyed by what was typed, so going back and editing asks again.
// When AI can't answer, the on-device templates do.
import { api } from '@convex/_generated/api';
import { create } from 'zustand';

import type { SuggestedTracker } from '@/features/identities/suggestions';
import { templateTrackers } from '@/features/identities/templates';
import { convex } from '@/shared/db/client';
import { useData } from '@/shared/store/data';

interface SuggestionsState {
  key: string | null;
  status: 'idle' | 'loading' | 'ready' | 'unavailable';
  items: SuggestedTracker[];
  /** Who answered: the AI, or the templates on the phone. */
  source: 'ai' | 'templates' | null;
}

export const useSuggestions = create<SuggestionsState>(() => ({ key: null, status: 'idle', items: [], source: null }));

export function requestSuggestions(name: string, description: string) {
  const key = `${name.trim()}\n${description.trim()}`;
  if (!name.trim() || useSuggestions.getState().key === key) return;
  useSuggestions.setState({ key, status: 'loading', items: [], source: null });
  const existing = useData.getState().metrics.map((m) => m.name);
  const fromTemplates = (retryLater: boolean) => {
    if (useSuggestions.getState().key !== key) return;
    const items = templateTrackers(name, description, existing);
    if (items.length) useSuggestions.setState({ status: 'ready', items, source: 'templates' });
    // Retry on the next visit to step 3 rather than keeping a failed key.
    else useSuggestions.setState({ key: retryLater ? null : key, status: 'unavailable', items: [], source: null });
  };
  convex()
    .action(api.suggestions.forIdentity, { name: name.trim(), description: description.trim(), existing })
    .then((r) => {
      if (useSuggestions.getState().key !== key) return;
      if (r.status === 'ok' && r.suggestions.length) useSuggestions.setState({ status: 'ready', items: r.suggestions, source: 'ai' });
      else if (r.status === 'locked') useSuggestions.setState({ status: 'unavailable', items: [], source: null });
      else fromTemplates(false);
    })
    .catch(() => fromTemplates(true));
}
