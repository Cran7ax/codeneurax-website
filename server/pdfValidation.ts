export const MAX_RESUME_BYTES = Math.floor(2.5 * 1024 * 1024); // 2.5 MB

export interface ValidatedPdfBuffer {
  mimeType: 'application/pdf';
  extension: 'pdf';
  buffer: Buffer;
}

export function sanitizePdfFilename(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() || 'resume.pdf';
  const stripped = base.replace(/\.pdf$/i, '').replace(/[^a-zA-Z0-9._ -]/g, '-').trim();
  const safeStem = (stripped || 'resume').slice(0, 96);
  return `${safeStem}.pdf`;
}

export function validatePdfBuffer(buffer: Buffer): ValidatedPdfBuffer | null {
  if (buffer.length < 8 || buffer.length > MAX_RESUME_BYTES) {
    return null;
  }

  // Strictly verify %PDF- magic bytes: 25 50 44 46 2D
  if (
    buffer[0] !== 0x25 ||
    buffer[1] !== 0x50 ||
    buffer[2] !== 0x44 ||
    buffer[3] !== 0x46 ||
    buffer[4] !== 0x2d
  ) {
    return null;
  }

  return {
    mimeType: 'application/pdf',
    extension: 'pdf',
    buffer,
  };
}
