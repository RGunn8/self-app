// All writes for this feature go through here.
import { DEFAULT_SETTINGS, type Settings } from '@/features/settings/model';
import { push } from '@/shared/db/client';
import { useData } from '@/shared/store/data';

export { DEFAULT_SETTINGS };

export const settingsRepo = {
  get(): Settings {
    return useData.getState().settings;
  },
  /** The settings row is made on first write. */
  update(patch: Partial<Omit<Settings, 'id'>>) {
    push([{ op: 'upsert', table: 'settings', id: 'me', set: { ...patch, updatedAt: Date.now() }, create: DEFAULT_SETTINGS }]);
  },
};
