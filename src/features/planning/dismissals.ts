// "Not now" on a planning prompt hides it for that day or week, and the guide once seen, on this device.
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';

const KEY = 'planning:prompt-dismissed';

/** Whether the prompt with this key was dismissed, and a way to dismiss it. */
export function useDismissal(key: string | null): [boolean, () => void] {
  const [dismissed, setDismissed] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    Storage.getItem(KEY)
      .then((v) => setDismissed(v))
      .catch(() => setDismissed(null));
  }, []);
  const dismiss = () => {
    if (!key) return;
    setDismissed(key);
    Storage.setItem(KEY, key).catch(() => {});
  };
  // Until storage answers, treat it as dismissed so nothing flashes in and out.
  return [key === null || dismissed === undefined || dismissed === key, dismiss];
}

const GUIDE_KEY = 'planning:guide-seen';

/** Whether the planning guide was opened or waved off on this device, and a way to mark it. */
export function useGuideSeen(): [boolean, () => void] {
  const [seen, setSeen] = useState(() => {
    try {
      return Storage.getItemSync(GUIDE_KEY) !== null;
    } catch {
      return true;
    }
  });
  const markSeen = () => {
    setSeen(true);
    Storage.setItem(GUIDE_KEY, '1').catch(() => {});
  };
  return [seen, markSeen];
}
