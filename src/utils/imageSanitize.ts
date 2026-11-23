/**
 * Sanitización de fotografías en el cliente (PROMPT §10).
 * 1. Re-codifica la imagen en un <canvas>: el JPEG resultante NO contiene
 *    EXIF (ni GPS, ni modelo de teléfono, ni fecha original).
 * 2. Reduce tamaño (máx. 1600 px) para ahorrar datos en zonas con mala señal.
 * 3. VERIFICA el resultado byte a byte antes de subirlo.
 * La versión pública se volverá a verificar en el servidor al moderar (Fase 8).
 */

/** Recorre los segmentos JPEG y detecta APP1 (Exif/XMP) o APP13 (IPTC). */
export function findJpegMetadata(bytes: Uint8Array): string[] {
  const found: string[] = [];
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return ['no es JPEG'];
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) break;
    const marker = bytes[i + 1];
    if (marker === 0xda || marker === 0xd9) break; // inicio de datos de imagen / fin
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker === 0xe1) {
      const sig = String.fromCharCode(...bytes.slice(i + 4, i + 10));
      found.push(sig.startsWith('Exif') ? 'EXIF' : 'XMP');
    } else if (marker === 0xed) {
      found.push('IPTC');
    }
    i += 2 + len;
  }
  return found;
}

export const MAX_PHOTO_SIDE = 1600;
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

export class PhotoError extends Error {}

export async function sanitizePhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new PhotoError('El archivo no es una imagen.');
  if (file.size > MAX_SOURCE_BYTES) throw new PhotoError('La imagen es demasiado grande (máx. 25 MB).');

  let bitmap: ImageBitmap;
  try {
    // Respeta la orientación de la cámara antes de descartar los metadatos.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoError('No fue posible leer la imagen. Pruebe con otra foto (JPG o PNG).');
  }
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.82));
  if (!blob) throw new PhotoError('No fue posible procesar la imagen.');

  const leftovers = findJpegMetadata(new Uint8Array(await blob.arrayBuffer()));
  if (leftovers.length) throw new PhotoError(`La imagen conserva metadatos (${leftovers.join(', ')}); no se subirá.`);
  return blob;
}
