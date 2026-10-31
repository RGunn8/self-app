// Tracker suggestions while creating an identity. Asked for when step 1 is done, so they're
// usually ready by step 3; keyed by what was typed, so going back and editing asks again.
import { api } from '@convex/_generated/api';
import { create } from 'zustand';

import type { SuggestedTracker } from '@/features/identities/suggestions';
import { convex } from '@/shared/db/client';
import { useData } from '@/shared/store/data';

interface SuggestionsState {
  key: string | null;
  status: 'idle' | 'loading' | 'ready' | 'unavailable';
  items: SuggestedTracker[];
}

export const useSuggestions = create<SuggestionsState>(() => ({ key: null, status: 'idle', items: [] }));

export function requestSuggestions(name: string, description: string) {
  const key = `${name.trim()}\n${description.trim()}`;
  if (!name.trim() || useSuggestions.getState().key === key) return;
  useSuggestions.setState({ key, status: 'loading', items: [] });
  const existing = useData.getState().metrics.map((m) => m.name);
  convex()
    .action(api.suggestions.forIdentity, { name: name.trim(), description: description.trim(), existing })
    .then((r) => {
      if (useSuggestions.getState().key === key) useSuggestions.setState({ status: r.status === 'ok' ? 'ready' : 'unavailable', items: r.suggestions });
    })
    .catch(() => {
      // Retry on the next visit to step 3 rather than keeping a failed key.
      if (useSuggestions.getState().key === key) useSuggestions.setState({ key: null, status: 'unavailable', items: [] });
    });
}
