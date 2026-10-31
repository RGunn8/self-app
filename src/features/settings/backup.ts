// Back up to a JSON file and restore from one. Restoring replaces everything, after saving a
// copy of the current data so a wrong file can't lose anything.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';

import { scheduleWeeklyCheckin } from '@/features/week/notifications';
import { toast } from '@/shared/components/toast';
import { type Backup, BACKUP_TABLES, buildBackup, fromBackupTables, parseBackup, toBackupTables } from '@/shared/db/backup';
import { dumpAll, replaceTables } from '@/shared/db/client';
import { dayKey } from '@/shared/lib/dates';

const readAll = async (): Promise<Backup> => buildBackup(toBackupTables(await dumpAll()));

async function writeFile(dir: typeof Paths.cache, name: string, backup: Backup): Promise<File> {
  const file = new File(dir, name);
  file.create({ overwrite: true });
  await file.write(JSON.stringify(backup));
  return file;
}

export async function shareBackup() {
  const file = await writeFile(Paths.cache, `identity-dashboard-backup-${dayKey(Date.now())}.json`, await readAll());
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
}

export async function pickAndRestore() {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'public.json', '*/*'] });
  if (picked.canceled) return;
  const result = parseBackup(await picked.result.text());
  if (!result.ok) {
    Alert.alert('Can’t restore', result.reason);
    return;
  }
  const { backup, counts } = result;
  Alert.alert(
    'Replace all data?',
    `This backup from ${new Date(backup.exportedAt).toLocaleDateString()} has ${counts.identities} identities and ${counts.entries} entries. ` +
      'Everything in your account is replaced. A copy of your current data is saved on this phone first.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Replace',
        style: 'destructive',
        onPress: async () => {
          try {
            await writeFile(Paths.document, `before-restore-${Date.now()}.json`, await readAll());
            await replaceTables(BACKUP_TABLES, fromBackupTables(backup));
          } catch {
            // Tables are replaced one at a time, so a failure can leave a partial restore; the saved copy undoes it.
            Alert.alert('Restore failed', 'Your data from before is saved in the app’s documents as before-restore-….json.');
            return;
          }
          scheduleWeeklyCheckin().catch(() => {});
          toast('Backup restored');
        },
      },
    ],
  );
}
