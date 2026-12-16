import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Pause, Play } from 'lucide-react';
import type { TeamMember } from '../../types';

const AUTO_STEP_INTERVAL_MS = 6000;
const SLIDE_DURATION_MS = 680;
const DRAG_CLICK_THRESHOLD_PX = 7;

interface CoreTeamCarouselProps {
  members: TeamMember[];
}

interface SlideItem {
  key: string;
  member: TeamMember;
  isClone: boolean;
}

function getVisibleSlotsForWidth(viewportWidth: number): number {
  if (viewportWidth >= 1024) return 4;
  if (viewportWidth >= 640) return 2;
  return 1;
}

function getGapForWidth(viewportWidth: number): number {
  if (viewportWidth >= 1024) return 24;
  if (viewportWidth >= 640) return 20;
  return 16;
}

function TeamMemberCard({
  member,
  isClone,
}: {
  member: TeamMember;
  isClone: boolean;
}) {
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    setImgBroken(false);
  }, [member.avatar]);

  return (
    <a
      href={member.linkedinUrl || undefined}
      target={member.linkedinUrl ? '_blank' : undefined}
      rel={member.linkedinUrl ? 'noopener noreferrer' : undefined}
      tabIndex={isClone ? -1 : undefined}
      aria-hidden={isClone || undefined}
      onDragStart={(e) => e.preventDefault()}
      className="group w-full h-full min-h-[256px] rounded-[24px] cnx-clay-dark p-6 sm:p-7 flex flex-col items-center text-center justify-between gap-5 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4353FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E0E10]"
    >
      <div className="w-24 h-24 aspect-square rounded-full overflow-hidden ring-1 ring-white/[0.14] group-hover:ring-white/[0.28] transition-all duration-300 shadow-[0_12px_26px_rgba(0,0,0,0.55)] shrink-0">
        {member.avatar && !imgBroken ? (
          <img
            src={member.avatar}
            alt={member.name}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setImgBroken(true)}
            className="w-full h-full object-cover object-top cnx-portrait-grade group-hover:scale-[1.06] pointer-events-none"
          />
        ) : (
          <div className="w-full h-full cnx-silk-spotlight flex items-center justify-center text-xl font-extrabold text-white">
            {member.initials}
          </div>
        )}
      </div>

      <div className="w-full min-w-0 space-y-1.5">
        <p className="w-full text-sm font-bold text-white flex items-center justify-center gap-1 min-w-0">
          <span className="truncate">{member.name}</span>
          {member.linkedinUrl ? (
            <ArrowUpRight
              className="w-3.5 h-3.5 shrink-0 text-neutral-500 group-hover:text-white transition-colors"
              strokeWidth={1.75}
            />
          ) : null}
        </p>
        <p className="w-full text-xs font-medium text-neutral-400 leading-snug line-clamp-2 min-h-[2.25rem] flex items-center justify-center">
          {member.role}
        </p>
      </div>
    </a>
  );
}

export const CoreTeamCarousel: React.FC<CoreTeamCarouselProps> = ({ members }) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [visibleSlots, setVisibleSlots] = useState<number>(() =>
    typeof window !== 'undefined' ? getVisibleSlotsForWidth(window.innerWidth) : 4,
  );
  const [gapPx, setGapPx] = useState<number>(() =>
    typeof window !== 'undefined' ? getGapForWidth(window.innerWidth) : 24,
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);
  const [isDocumentHidden, setIsDocumentHidden] = useState<boolean>(false);

  const memberCount = members.length;
  const isLoopable = memberCount > visibleSlots;
  const cloneCount = isLoopable ? memberCount : 0;

  const [trackIndex, setTrackIndex] = useState<number>(cloneCount);
  const [transitionEnabled, setTransitionEnabled] = useState<boolean>(true);
  const [isManuallyPaused, setIsManuallyPaused] = useState<boolean>(false);
  const [isHoverPaused, setIsHoverPaused] = useState<boolean>(false);
  const [isFocusPaused, setIsFocusPaused] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragOffsetPx, setDragOffsetPx] = useState<number>(0);
  const [timerResetKey, setTimerResetKey] = useState<number>(0);

  const trackIndexRef = useRef(trackIndex);
  trackIndexRef.current = trackIndex;

  const dragStateRef = useRef({
    pointerActive: false,
    didDrag: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    dragOffset: 0,
  });
  const suppressClickUntilRef = useRef<number>(0);
  const restoreFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setIsDocumentHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof window === 'undefined') return;

    const updateMeasurements = () => {
      const vw = window.innerWidth;
      const nextSlots = getVisibleSlotsForWidth(vw);
      const nextGap = getGapForWidth(vw);
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) setContainerWidth(nextWidth);
      setVisibleSlots(nextSlots);
      setGapPx(nextGap);
    };

    updateMeasurements();
    const ro = new ResizeObserver(updateMeasurements);
    ro.observe(el);
    window.addEventListener('resize', updateMeasurements);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateMeasurements);
    };
  }, []);

  const slides = useMemo<SlideItem[]>(() => {
    if (memberCount === 0) return [];
    if (!isLoopable) {
      return members.map((member) => ({
        key: `single-${member.id}`,
        member,
        isClone: false,
      }));
    }
    const headClones = members.map((member) => ({
      key: `head-${member.id}`,
      member,
      isClone: true,
    }));
    const realSlides = members.map((member) => ({
      key: `real-${member.id}`,
      member,
      isClone: false,
    }));
    const tailClones = members.map((member) => ({
      key: `tail-${member.id}`,
      member,
      isClone: true,
    }));
    return [...headClones, ...realSlides, ...tailClones];
  }, [members, memberCount, isLoopable]);

  const hasMeasuredWidth = containerWidth > 0;
  const cardWidthPx = useMemo(() => {
    if (!hasMeasuredWidth) return 0;
    const totalGap = gapPx * Math.max(visibleSlots - 1, 0);
    return (containerWidth - totalGap) / Math.max(visibleSlots, 1);
  }, [hasMeasuredWidth, containerWidth, gapPx, visibleSlots]);

  const stepPx = cardWidthPx > 0 ? cardWidthPx + gapPx : 0;
  const cssCardWidth = `calc((100% - (${visibleSlots - 1}) * ${gapPx}px) / ${visibleSlots})`;

  const scheduleRestoreTransition = useCallback(() => {
    if (restoreFrameRef.current !== null) {
      cancelAnimationFrame(restoreFrameRef.current);
    }
    restoreFrameRef.current = requestAnimationFrame(() => {
      restoreFrameRef.current = requestAnimationFrame(() => {
        setTransitionEnabled(true);
        restoreFrameRef.current = null;
      });
    });
  }, []);

  useEffect(() => {
    return () => {
      if (restoreFrameRef.current !== null) {
        cancelAnimationFrame(restoreFrameRef.current);
      }
    };
  }, []);

  const membersSignature = useMemo(
    () => members.map((m) => m.id).join('|'),
    [members],
  );

  // Re-center safely whenever team count, breakpoint slots, or members list changes
  useEffect(() => {
    setTransitionEnabled(false);
    setDragOffsetPx(0);
    setTrackIndex(isLoopable ? cloneCount : 0);
    scheduleRestoreTransition();
  }, [membersSignature, visibleSlots, isLoopable, cloneCount, scheduleRestoreTransition]);

  const normalizeOutOfBoundsNow = useCallback((): number => {
    if (!isLoopable || memberCount === 0 || stepPx <= 0) return 0;
    let current = trackIndexRef.current;
    if (current >= cloneCount + memberCount || current < cloneCount) {
      const offsetWithinCycle =
        (((current - cloneCount) % memberCount) + memberCount) % memberCount;
      const normalized = cloneCount + offsetWithinCycle;
      const track = trackRef.current;
      if (track) {
        track.style.transitionProperty = 'none';
        track.style.transform = `translate3d(${-normalized * stepPx}px, 0, 0)`;
        track.getBoundingClientRect();
        track.style.transitionProperty = 'transform';
      }
      trackIndexRef.current = normalized;
      setTrackIndex(normalized);
      current = normalized;
    }
    return current;
  }, [isLoopable, memberCount, cloneCount, stepPx]);

  const stepBy = useCallback(
    (delta: number, resetTimer = true) => {
      if (!isLoopable || memberCount === 0 || delta === 0 || stepPx <= 0) return;
      const boundedDelta = Math.max(-memberCount, Math.min(memberCount, delta));
      const baseIndex = normalizeOutOfBoundsNow();
      setTransitionEnabled(true);
      setTrackIndex(baseIndex + boundedDelta);
      if (resetTimer) {
        setTimerResetKey((k) => k + 1);
      }
    },
    [isLoopable, memberCount, stepPx, normalizeOutOfBoundsNow],
  );

  const handleTrackTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (e.target !== trackRef.current || e.propertyName !== 'transform') return;
    if (!isLoopable || memberCount === 0) return;

    const current = trackIndexRef.current;
    if (current >= cloneCount + memberCount || current < cloneCount) {
      const offsetWithinCycle =
        (((current - cloneCount) % memberCount) + memberCount) % memberCount;
      const normalized = cloneCount + offsetWithinCycle;
      setTransitionEnabled(false);
      setTrackIndex(normalized);
      scheduleRestoreTransition();
    }
  };

  const isAutoStepSuspended =
    !isLoopable ||
    isManuallyPaused ||
    isHoverPaused ||
    isFocusPaused ||
    isDragging ||
    prefersReducedMotion ||
    isDocumentHidden;

  useEffect(() => {
    if (isAutoStepSuspended) return;
    const timer = window.setInterval(() => {
      stepBy(1, false);
    }, AUTO_STEP_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isAutoStepSuspended, stepBy, timerResetKey]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isLoopable || stepPx <= 0) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const baseIndex = normalizeOutOfBoundsNow();
    setTransitionEnabled(false);
    trackIndexRef.current = baseIndex;

    const now = performance.now();
    dragStateRef.current = {
      pointerActive: true,
      didDrag: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: now,
      velocityX: 0,
      dragOffset: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.pointerActive || e.pointerId !== state.pointerId || stepPx <= 0) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.didDrag) {
      if (e.pointerType !== 'mouse' && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        state.pointerActive = false;
        setTransitionEnabled(true);
        return;
      }
      const thresholdHit =
        Math.abs(dx) >= DRAG_CLICK_THRESHOLD_PX &&
        (e.pointerType === 'mouse' || Math.abs(dx) >= Math.abs(dy));
      if (!thresholdHit) return;

      state.didDrag = true;
      setIsDragging(true);
      try {
        viewportRef.current?.setPointerCapture(e.pointerId);
      } catch {
        /* ignore if capture not supported */
      }
    }

    const now = performance.now();
    const dt = Math.max(now - state.lastTime, 8);
    const instantVx = (e.clientX - state.lastX) / dt;
    state.velocityX = state.velocityX * 0.45 + instantVx * 0.55;
    state.lastX = e.clientX;
    state.lastTime = now;

    const maxSwipePx = stepPx * memberCount;
    const clampedOffset = Math.max(-maxSwipePx, Math.min(maxSwipePx, dx));
    state.dragOffset = clampedOffset;
    setDragOffsetPx(clampedOffset);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.pointerActive || e.pointerId !== state.pointerId) return;

    state.pointerActive = false;
    try {
      if (viewportRef.current?.hasPointerCapture(e.pointerId)) {
        viewportRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }

    if (!state.didDrag) {
      setIsDragging(false);
      setTransitionEnabled(true);
      return;
    }

    suppressClickUntilRef.current = performance.now() + 180;
    const projectedPx = state.dragOffset + state.velocityX * 150;
    let deltaCards = stepPx > 0 ? Math.round(-projectedPx / stepPx) : 0;

    if (deltaCards === 0 && stepPx > 0 && Math.abs(state.dragOffset) >= stepPx * 0.22) {
      deltaCards = state.dragOffset < 0 ? 1 : -1;
    }

    deltaCards = Math.max(-memberCount, Math.min(memberCount, deltaCards));

    setIsDragging(false);
    setDragOffsetPx(0);
    setTransitionEnabled(true);
    setTrackIndex(trackIndexRef.current + deltaCards);
    setTimerResetKey((k) => k + 1);
  };

  const handleViewportClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (performance.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isLoopable) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBy(-1);
    }
  };

  const activeLogicalIndex =
    isLoopable && memberCount > 0
      ? (((trackIndex - cloneCount) % memberCount) + memberCount) % memberCount
      : 0;

  const translateXPx = isLoopable && stepPx > 0 ? -trackIndex * stepPx + dragOffsetPx : 0;
  const progressShouldAnimate = !isAutoStepSuspended && !prefersReducedMotion;

  return (
    <div
      onMouseEnter={() => {
        if (isLoopable) setIsHoverPaused(true);
      }}
      onMouseLeave={() => {
        setIsHoverPaused(false);
      }}
      onFocusCapture={() => {
        if (isLoopable) setIsFocusPaused(true);
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocusPaused(false);
        }
      }}
      onKeyDown={handleKeyDown}
      role="region"
      aria-roledescription="carousel"
      aria-label="Core Team Members"
    >
      {/* Aligned Editorial Header + Architectural Controls */}
      <div className="mb-12 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
            Core Leadership
          </p>
          <h2 className="text-[clamp(2rem,3.6vw,2.9rem)] font-bold tracking-[-0.03em] text-white leading-[1.1]">
            Our <span className="cnx-accent-gradient-dark">Team</span>
          </h2>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {isLoopable && (
            <div className="hidden sm:flex items-center gap-2.5 mr-2">
              <span className="text-[11px] font-medium tabular-nums text-neutral-400">
                {String(activeLogicalIndex + 1).padStart(2, '0')} /{' '}
                {String(memberCount).padStart(2, '0')}
              </span>
              <div
                aria-hidden="true"
                className="relative h-[2px] w-14 overflow-hidden rounded-full bg-white/[0.1]"
              >
                {progressShouldAnimate ? (
                  <span
                    key={`${timerResetKey}-${trackIndex}`}
                    className="cnx-carousel-progress-fill absolute inset-y-0 left-0 w-full rounded-full"
                  />
                ) : (
                  <span
                    className="absolute inset-y-0 left-0 rounded-full bg-white/30 transition-all duration-300"
                    style={{
                      width: isManuallyPaused ? '30%' : '100%',
                    }}
                  />
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => stepBy(-1)}
            disabled={!isLoopable}
            aria-label="Previous team member"
            className="cnx-team-ctrl-btn inline-flex h-10 w-10 items-center justify-center rounded-full disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsManuallyPaused((prev) => !prev);
              setTimerResetKey((k) => k + 1);
            }}
            disabled={!isLoopable}
            aria-label={isManuallyPaused ? 'Resume team auto-advance' : 'Pause team auto-advance'}
            aria-pressed={isManuallyPaused}
            className="cnx-team-ctrl-btn inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold disabled:opacity-35 disabled:cursor-not-allowed"
          >
            {isManuallyPaused ? (
              <>
                <Play className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Play</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => stepBy(1)}
            disabled={!isLoopable}
            aria-label="Next team member"
            className="cnx-team-ctrl-btn inline-flex h-10 w-10 items-center justify-center rounded-full disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <ArrowRight className="w-4 h-4" strokeWidth={1.8} />
          </button>
        </div>
      </div>

      {/* Single-Line Viewport (Strictly Equal-Width Cards Flush With Section Edges) */}
      <div
        ref={viewportRef}
        tabIndex={isLoopable ? 0 : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClickCapture={handleViewportClickCapture}
        style={
          {
            '--slots': visibleSlots,
            '--gap': `${gapPx}px`,
            touchAction: isLoopable ? 'pan-y' : 'auto',
            cursor: !isLoopable ? 'default' : isDragging ? 'grabbing' : 'grab',
          } as React.CSSProperties
        }
        className="relative overflow-hidden py-5 -my-5 px-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4353FF]/60 rounded-[26px]"
      >
        <div
          ref={trackRef}
          onTransitionEnd={handleTrackTransitionEnd}
          style={{
            gap: `${gapPx}px`,
            transform: `translate3d(${translateXPx}px, 0, 0)`,
            transitionProperty:
              transitionEnabled && !isDragging ? 'transform' : 'none',
            transitionDuration: prefersReducedMotion ? '140ms' : `${SLIDE_DURATION_MS}ms`,
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
            justifyContent:
              !isLoopable && memberCount < visibleSlots ? 'center' : 'flex-start',
          }}
          className="flex flex-nowrap items-stretch will-change-transform"
        >
          {slides.map((item) => {
            const slideBasis = hasMeasuredWidth ? `${cardWidthPx}px` : cssCardWidth;
            return (
              <div
                key={item.key}
                style={{
                  flex: `0 0 ${slideBasis}`,
                  width: slideBasis,
                }}
                className="flex min-w-0"
              >
                <TeamMemberCard member={item.member} isClone={item.isClone} />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
