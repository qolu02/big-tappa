import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { View } from 'react-native';
import { buildBackup, parseBackup, restoreBackup } from '../../db/backup';
import { changed } from '../../db/store';
import { toDay } from '../../domain/days';
import { Button } from '../../ui/kit';
import { PrefScreen } from '../../ui/prefs';
import { dialog } from '../../ui/dialog';

/**
 * Where the folder picker opens: the phone's Documents folder. Android refuses to hand an app the Downloads
 * folder itself ("choose another folder"), so starting there would be a dead end; Documents can be used as it is.
 */
const DOCUMENTS = 'content://com.android.externalstorage.documents/document/primary%3ADocuments';

export default function BackupScreen() {
  const db = useSQLiteContext();

  const fileName = () => `big-tappa-backup-${toDay(new Date())}.json`;
  const backupText = async () => JSON.stringify(await buildBackup(db), null, 1);

  /** Writes the backup into a folder the person picks, such as Downloads. */
  const saveToPhone = async () => {
    let folder: Directory;
    try {
      folder = await Directory.pickDirectoryAsync(DOCUMENTS);
    } catch {
      // Backed out of the folder picker: nothing to do.
      return;
    }
    try {
      const file = folder.createFile(fileName(), 'application/json');
      file.write(await backupText());
      dialog('Saved', file.name);
    } catch (e) {
      dialog('Save failed', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  /** Hands the backup to another app: mail, a drive, a chat. */
  const shareCopy = async () => {
    try {
      const file = new File(Paths.cache, fileName());
      if (file.exists) file.delete();
      file.create();
      file.write(await backupText());
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Share your Big Tappa backup' });
    } catch (e) {
      dialog('Share failed', e instanceof Error ? e.message : 'Something went wrong.');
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
        <Button label="Save to phone" icon="download" kind="primary" onPress={saveToPhone} />
        <Button label="Share a copy" icon="external" onPress={shareCopy} />
        <Button label="Import from a file" icon="upload" onPress={importData} />
      </View>
    </PrefScreen>
  );
}
