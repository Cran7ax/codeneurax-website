import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, UploadCloud } from 'lucide-react';
import { AdminRequestError, uploadAdminImage } from '../../lib/api';

const MAX_IMAGE_BYTES = Math.floor(2.5 * 1024 * 1024);
const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

interface ImageUploaderProps {
  folder: 'ambassadors' | 'team' | 'events' | 'library';
  label: string;
  value: string;
  storagePath?: string;
  onChange: (next: { url: string; storagePath: string }) => void;
  onPasswordResetRequired?: () => void;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({
  folder,
  label,
  value,
  storagePath = '',
  onChange,
  onPasswordResetRequired,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMeta, setUploadMeta] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      setError('Only JPEG, PNG, WebP, or AVIF images are allowed (SVG and scripts are blocked).');
      return;
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      setError('Image exceeds the 2.5 MB limit.');
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadAdminImage(folder, file);
      const kb = Math.max(1, Math.round(uploaded.bytes / 1024));
      setUploadMeta(`${uploaded.mimeType.replace('image/', '').toUpperCase()} · ${kb} KB`);
      onChange({ url: uploaded.url, storagePath: uploaded.path });
    } catch (err) {
      if (
        err instanceof AdminRequestError &&
        err.status === 403 &&
        err.code === 'PASSWORD_RESET_REQUIRED'
      ) {
        onPasswordResetRequired?.();
        return;
      }
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-[0.08em] text-[#B4B4C2]">
          {label}
        </label>
        {uploadMeta ? (
          <span className="text-[11px] font-medium text-[#7FE0AA]">{uploadMeta}</span>
        ) : storagePath ? (
          <span className="text-[11px] font-medium text-[#8B92FF]">Stored in cnx-media</span>
        ) : null}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!uploading) {
            void handleFile(e.dataTransfer.files?.[0]);
          }
        }}
        className={`relative rounded-2xl border p-3.5 transition-all ${
          dragging
            ? 'border-[#4353FF] bg-[#4353FF]/10'
            : 'border-white/[0.08] bg-[#16171F]/90 hover:border-white/[0.16]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#0E0E10]">
            {value ? (
              <img
                src={value}
                alt={label}
                className="h-full w-full object-cover"
              />
            ) : (
              <ImagePlus size={20} className="text-[#6F7180]" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#1D1F2A] px-3 py-1.5 text-xs font-semibold text-white transition hover:border-white/25 hover:bg-[#252836] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {uploading ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <UploadCloud size={13} />
                    Upload Photo
                  </>
                )}
              </button>

              {value ? (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    setUploadMeta('');
                    setError(null);
                    onChange({ url: '', storagePath: '' });
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-[#B4B4C2] transition hover:border-red-400/30 hover:text-red-300"
                >
                  <Trash2 size={12} />
                  Clear
                </button>
              ) : null}

              <span className="text-[11px] text-[#7D8091]">
                JPEG, PNG, WebP, AVIF · max 2.5 MB
              </span>
            </div>

            <input
              type="text"
              value={value}
              onChange={(e) => {
                setUploadMeta('');
                onChange({ url: e.target.value, storagePath: '' });
              }}
              placeholder="Or paste /images/... or https:// image URL"
              className="w-full rounded-xl border border-white/[0.08] bg-[#0E0E10] px-3 py-2 text-xs text-white placeholder-[#5F6270] outline-none transition focus:border-[#4353FF]/70"
            />
          </div>
        </div>
      </div>

      {error ? (
        <p className="text-xs font-medium text-rose-400">{error}</p>
      ) : null}
    </div>
  );
};
