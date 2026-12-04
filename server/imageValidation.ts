export const MAX_IMAGE_BYTES = Math.floor(2.5 * 1024 * 1024); // 2.5 MB

export interface ValidatedImageBuffer {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif';
  extension: 'jpg' | 'png' | 'webp' | 'avif';
  buffer: Buffer;
}

function hasTextPrefix(buf: Buffer): boolean {
  const head = buf.subarray(0, Math.min(buf.length, 64)).toString('utf8').trimStart().toLowerCase();
  return (
    head.startsWith('<svg') ||
    head.startsWith('<?xml') ||
    head.startsWith('<!doctype') ||
    head.startsWith('<html') ||
    head.startsWith('<script') ||
    head.startsWith('gif8')
  );
}

export function validateImageBuffer(buffer: Buffer): ValidatedImageBuffer | null {
  if (buffer.length < 12 || buffer.length > MAX_IMAGE_BYTES) {
    return null;
  }

  if (hasTextPrefix(buffer)) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg', buffer };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png', buffer };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp', buffer };
  }

  // AVIF: ISO BMFF ....ftyp(avif|avis|...)
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const boxSize = Math.min(buffer.readUInt32BE(0), Math.min(buffer.length, 64));
    const majorBrand = buffer.subarray(8, 12).toString('ascii');
    const brandWindow = buffer.subarray(8, Math.max(12, boxSize)).toString('ascii');
    if (
      majorBrand === 'avif' ||
      majorBrand === 'avis' ||
      brandWindow.includes('avif') ||
      brandWindow.includes('avis')
    ) {
      return { mimeType: 'image/avif', extension: 'avif', buffer };
    }
  }

  return null;
}
