// Saying a task out loud. Speech recognition is a native module, so it's loaded lazily: an app
// build made before it was added still runs, and the mic just says it needs a new build.
//
// Speech is turned into text on the phone whenever the phone can do it, so the audio never leaves
// the device. Where it can't (older phones, or Android before its language pack is downloaded), it
// falls back to the system's network recognizer so voice still works.
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { toast } from '@/shared/components/toast';

type Speech = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;

const LANG = 'en-US';
// Errors that mean on-device recognition can't run right now, so the network is tried instead.
const ON_DEVICE_UNAVAILABLE = new Set(['language-not-supported', 'service-not-allowed']);

let cached: Speech | null | undefined;
function speech(): Speech | null {
  if (cached === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cached = (require('expo-speech-recognition') as typeof import('expo-speech-recognition')).ExpoSpeechRecognitionModule;
    } catch {
      cached = null;
    }
  }
  return cached;
}

let androidDownloadAsked = false;

/**
 * Whether this start can stay on the phone. iOS only needs the phone to support it. Android also
 * needs the language pack installed; when it isn't, the download is requested once (it happens in the
 * background) and this time uses the network.
 */
async function canStayOnDevice(mod: Speech): Promise<boolean> {
  try {
    if (!mod.supportsOnDeviceRecognition()) return false;
    if (Platform.OS !== 'android') return true;
    const { installedLocales } = await mod.getSupportedLocales({});
    if (installedLocales.some((l) => l.toLowerCase().replace('_', '-') === LANG.toLowerCase())) return true;
    if (!androidDownloadAsked) {
      androidDownloadAsked = true;
      mod.androidTriggerOfflineModelDownload({ locale: LANG }).catch(() => {});
    }
    return false;
  } catch {
    return false;
  }
}

const startWith = (mod: Speech, onDevice: boolean) =>
  mod.start({ lang: LANG, interimResults: true, continuous: false, addsPunctuation: false, requiresOnDeviceRecognition: onDevice });

/**
 * Dictation into a text field. While listening, what's heard is added after the text that was there
 * when it started, and updates as the words firm up. `setText` should be a state setter (stable).
 */
export function useDictation(text: string, setText: (t: string) => void) {
  const [listening, setListening] = useState(false);
  const base = useRef('');
  // Whether the current attempt is on the phone, so a refusal can retry over the network once.
  const onDeviceAttempt = useRef(false);

  useEffect(() => {
    const mod = speech();
    if (!mod) return;
    const subs = [
      mod.addListener('result', (e) => {
        const heard = e.results[0]?.transcript ?? '';
        setText(base.current ? `${base.current} ${heard}` : heard);
      }),
      mod.addListener('end', () => setListening(false)),
      mod.addListener('error', (e) => {
        if (onDeviceAttempt.current && ON_DEVICE_UNAVAILABLE.has(e.error)) {
          onDeviceAttempt.current = false;
          startWith(mod, false);
          return;
        }
        setListening(false);
        if (e.error !== 'aborted' && e.error !== 'no-speech') toast('Couldn’t hear that. Try again, or type it.');
      }),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      mod.abort();
    };
  }, [setText]);

  const start = async () => {
    const mod = speech();
    if (!mod) {
      toast('Voice needs the newest build of the app. Type it for now.');
      return;
    }
    const perm = await mod.requestPermissionsAsync();
    if (!perm.granted) {
      toast('Microphone access is off. You can turn it on in Settings.');
      return;
    }
    const onDevice = await canStayOnDevice(mod);
    base.current = text.trim();
    onDeviceAttempt.current = onDevice;
    setListening(true);
    startWith(mod, onDevice);
  };
  const stop = () => speech()?.stop();

  return { listening, start, stop, toggle: () => (listening ? stop() : start()) };
}
