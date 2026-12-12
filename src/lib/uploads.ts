import { app } from './firebase';

/**
 * Uploads product photos to Firebase Storage under products/{productId}/{folder}
 * and returns their public addresses, in the order given.
 * Storage is loaded only when the store team uploads, so shoppers never download it.
 */
export async function uploadProductFiles(
  productId: string,
  folder: 'photos' | 'frames' | 'details',
  files: File[],
  onProgress?: (done: number, total: number) => void,
): Promise<string[]> {
  const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
  const storage = getStorage(app);
  const urls: string[] = [];
  let done = 0;
  // A few at a time: fast, without flooding a phone's connection.
  const queue = files.map((file, index) => ({ file, index }));
  const results: string[] = new Array(files.length);
  const worker = async () => {
    while (queue.length) {
      const { file, index } = queue.shift()!;
      if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image.`);
      if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name} is larger than 8 MB.`);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `products/${productId}/${folder}/${String(index).padStart(3, '0')}-${Date.now()}-${safeName}`;
      const snap = await uploadBytes(ref(storage, path), file, { contentType: file.type, cacheControl: 'public,max-age=31536000' });
      results[index] = await getDownloadURL(snap.ref);
      onProgress?.(++done, files.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, files.length) }, worker));
  urls.push(...results);
  return urls;
}

/** Sorts files the way people number them: frame2 before frame10. */
export function naturalSort(files: File[]) {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...files].sort((a, b) => collator.compare(a.name, b.name));
}
