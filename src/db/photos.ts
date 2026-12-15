import { Directory, File, Paths } from 'expo-file-system';
import { newId } from './repo';

const photosDir = () => {
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

/** Copy a picked image into the app's own storage and return where it now lives. */
export function keepPhoto(sourceUri: string): string {
  const source = new File(sourceUri);
  const ext = source.extension || '.jpg';
  const target = new File(photosDir(), `${newId()}${ext}`);
  source.copy(target);
  return target.uri;
}

export function removePhoto(uri: string | null): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // A photo that is already gone needs no cleanup.
  }
}

export async function photoToBase64(uri: string): Promise<{ data: string; ext: string } | null> {
  try {
    const file = new File(uri);
    if (!file.exists) return null;
    return { data: await file.base64(), ext: file.extension || '.jpg' };
  } catch {
    return null;
  }
}

export function photoFromBase64(data: string, ext: string): string {
  const file = new File(photosDir(), `${newId()}${ext}`);
  file.create();
  file.write(data, { encoding: 'base64' });
  return file.uri;
}
