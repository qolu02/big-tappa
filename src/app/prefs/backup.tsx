import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { View } from 'react-native';
import { buildBackup, parseBackup, restoreBackup } from '../../db/backup';
import { changed } from '../../db/store';
import { toDay } from '../../domain/days';
import { Button } from '../../ui/kit';
import { PrefScreen } from '../../ui/prefs';
import { dialog } from '../../ui/dialog';

export default function BackupScreen() {
  const db = useSQLiteContext();

  const exportData = async () => {
    try {
      const backup = await buildBackup(db);
      const file = new File(Paths.cache, `big-tappa-backup-${toDay(new Date())}.json`);
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(backup, null, 1));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your Big Tappa backup' });
    } catch (e) {
      dialog('Export failed', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  const importData = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
      if (picked.canceled) return;
      const parsed = parseBackup(await new File(picked.assets[0].uri).text());
      if (!parsed.ok) {
        dialog('Cannot import', parsed.reason);
        return;
      }
      dialog(
        'Replace everything?',
        `This backup has ${parsed.summary}. Importing it replaces all the data currently in the app.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace',
            style: 'destructive',
            onPress: async () => {
              try {
                await restoreBackup(db, parsed.backup);
                changed();
                dialog('Imported', `Restored ${parsed.summary}.`);
              } catch (e) {
                dialog('Import failed', e instanceof Error ? e.message : 'Nothing was changed.');
              }
            },
          },
        ],
      );
    } catch (e) {
      dialog('Import failed', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  return (
    <PrefScreen title="Backup">
      <View style={{ gap: 12 }}>
        <Button label="Export to a file" icon="upload" kind="primary" onPress={exportData} />
        <Button label="Import from a file" icon="download" onPress={importData} />
      </View>
    </PrefScreen>
  );
}
