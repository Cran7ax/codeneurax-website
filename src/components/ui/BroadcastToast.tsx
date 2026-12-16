import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ArrowUpRight, Calendar, Radio, X } from 'lucide-react';
import { useContent } from '../../context/ContentContext';
import { EDITORIAL_EASE } from './MotionPrimitives';

function clearLegacyBroadcastStorage(): void {
  try {
    for (const store of [window.sessionStorage, window.localStorage]) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key && key.startsWith('cnx_broadcast_dismissed_')) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        store.removeItem(key);
      }
    }
  } catch {
    /* ignore storage restrictions */
  }
}

export const BroadcastToast: React.FC = () => {
  const { activeBroadcast, dismissedBroadcastIds, dismissBroadcast } = useContent();

  useEffect(() => {
    clearLegacyBroadcastStorage();
  }, []);

  const handleDismiss = () => {
    if (!activeBroadcast) return;
    dismissBroadcast(activeBroadcast.id);
  };

  const visible =
    Boolean(activeBroadcast) &&
    !dismissedBroadcastIds.includes(activeBroadcast!.id);
  const severity = activeBroadcast?.severity ?? 'info';

  const Icon =
    severity === 'urgent' ? AlertCircle : severity === 'event' ? Calendar : Radio;

  const orbStyle: React.CSSProperties =
    severity === 'urgent'
      ? {
          background: 'linear-gradient(145deg, #FB7185 0%, #E11D48 100%)',
          boxShadow:
            'inset 0 1.5px 2px rgba(255,255,255,0.45), inset 0 -3px 5px rgba(136,19,55,0.55), 0 4px 12px rgba(225,29,72,0.42)',
        }
      : severity === 'event'
        ? {
            background: 'linear-gradient(145deg, #60A5FA 0%, #5855FF 100%)',
            boxShadow:
              'inset 0 1.5px 2px rgba(255,255,255,0.45), inset 0 -3px 5px rgba(34,28,136,0.55), 0 4px 12px rgba(88,85,255,0.42)',
          }
        : {
            background: 'linear-gradient(145deg, #1B8EF2 0%, #4353FF 60%, #E1498A 100%)',
            boxShadow:
              'inset 0 1.5px 2px rgba(255,255,255,0.45), inset 0 -3px 5px rgba(26,35,140,0.55), 0 4px 12px rgba(67,83,255,0.42)',
          };

  const isInternalCta =
    Boolean(activeBroadcast?.ctaUrl) && activeBroadcast!.ctaUrl!.startsWith('/');

  return (
    <div
      className="fixed bottom-5 right-5 z-40 max-w-[360px] w-[calc(100vw-2.5rem)] pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {visible && activeBroadcast && (
          <motion.aside
            key={activeBroadcast.id}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
            style={{
              background:
                'linear-gradient(155deg, rgba(22,24,34,0.92) 0%, rgba(12,13,19,0.95) 100%)',
              backdropFilter: 'blur(24px) saturate(185%)',
              WebkitBackdropFilter: 'blur(24px) saturate(185%)',
              boxShadow:
                'inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -8px 18px rgba(0,0,0,0.5), 0 24px 48px -14px rgba(4,6,16,0.72)',
            }}
            className="pointer-events-auto relative overflow-hidden rounded-[22px] border border-white/[0.14] p-4 text-white"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-5 right-5 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
            />

            <div className="flex items-start gap-3">
              <span
                style={orbStyle}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-white mt-0.5"
              >
                <Icon className="w-4 h-4" strokeWidth={2.15} />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13.5px] font-semibold tracking-[-0.015em] text-white leading-snug">
                    {activeBroadcast.title}
                  </p>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    aria-label="Dismiss announcement"
                    className="w-6 h-6 -mt-0.5 -mr-1 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white/65 hover:text-white flex items-center justify-center transition-colors shrink-0"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                </div>

                <p className="mt-1 text-xs text-neutral-300 leading-relaxed">
                  {activeBroadcast.message}
                </p>

                {activeBroadcast.ctaUrl && activeBroadcast.ctaLabel && (
                  <div className="mt-2.5">
                    {isInternalCta ? (
                      <Link
                        to={activeBroadcast.ctaUrl}
                        className="group inline-flex items-center gap-1 text-xs font-semibold text-[#93C5FD] hover:text-white transition-colors"
                      >
                        <span>{activeBroadcast.ctaLabel}</span>
                        <ArrowUpRight
                          className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          strokeWidth={1.85}
                        />
                      </Link>
                    ) : (
                      <a
                        href={activeBroadcast.ctaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group inline-flex items-center gap-1 text-xs font-semibold text-[#93C5FD] hover:text-white transition-colors"
                      >
                        <span>{activeBroadcast.ctaLabel}</span>
                        <ArrowUpRight
                          className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          strokeWidth={1.85}
                        />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
};
