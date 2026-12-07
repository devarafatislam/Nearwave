import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * Picks a photo and prepares it for upload: resized on the phone (smaller, faster uploads) and
 * re-encoded to JPEG. The server re-encodes again and strips all metadata, including GPS tags.
 */
export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

export async function pickImage(options: { source: 'library' | 'camera'; square?: boolean; maxSize?: number }): Promise<PickedImage | null> {
  const launch = options.source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  if (options.source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return null;
  }
  const result = await launch({
    mediaTypes: ['images'],
    allowsEditing: options.square ?? false,
    aspect: options.square ? [4, 5] : undefined,
    quality: 0.9,
    exif: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  return prepare(result.assets[0], options.maxSize ?? 1600);
}

/** Several photos from the library at once (up to `limit`), each prepared like `pickImage`. */
export async function pickImages(options: { limit: number; maxSize?: number }): Promise<PickedImage[]> {
  if (options.limit < 1) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: options.limit > 1,
    selectionLimit: options.limit,
    quality: 0.9,
    exif: false,
  });
  if (result.canceled) return [];
  const prepared: PickedImage[] = [];
  // One at a time: resizing several large photos at once can run a phone out of memory.
  for (const asset of result.assets.slice(0, options.limit)) prepared.push(await prepare(asset, options.maxSize ?? 1600));
  return prepared;
}

async function prepare(asset: ImagePicker.ImagePickerAsset, max: number): Promise<PickedImage> {
  const context = ImageManipulator.manipulate(asset.uri);
  const scale = max / Math.max(asset.width, asset.height);
  if (scale < 1) {
    // Both sides given explicitly: on the web, a `null` side is read as 0 (not "keep the ratio"),
    // which crashed resizing any portrait or landscape photo larger than `max`.
    context.resize({ width: Math.max(1, Math.round(asset.width * scale)), height: Math.max(1, Math.round(asset.height * scale)) });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}
