import React, { useEffect, useRef } from 'react';

interface DraggableMarqueeProps {
  children: React.ReactNode;
  speed?: number;
  repeatCount?: number;
  groupClassName?: string;
  className?: string;
  ariaLabel?: string;
}

const MAX_FLICK_SPEED = 1800;
const DAMPING_RATE = 3.8;
const CLICK_SUPPRESS_THRESHOLD_PX = 5;

export const DraggableMarquee: React.FC<DraggableMarqueeProps> = ({
  children,
  speed = 42,
  repeatCount = 4,
  groupClassName = 'flex items-center gap-3 pr-3 shrink-0',
  className = '',
  ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const firstGroupRef = useRef<HTMLDivElement>(null);

  const offsetRef = useRef(0);
  const velocityRef = useRef(speed);
  const groupWidthRef = useRef(0);

  const isDraggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const lastPointerXRef = useRef(0);
  const lastPointerTimeRef = useRef(0);
  const movedPxRef = useRef(0);
  const smoothedVxRef = useRef(0);
  const suppressClickRef = useRef(false);

  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef(0);
  const isInViewRef = useRef(true);
  const reducedMotionRef = useRef(false);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const containerEl = containerRef.current;
    const trackEl = trackRef.current;
    const firstGroupEl = firstGroupRef.current;
    if (!containerEl || !trackEl || !firstGroupEl) return;

    const applyTransform = () => {
      const width = groupWidthRef.current;
      if (width > 0) {
        offsetRef.current = ((offsetRef.current % width) + width) % width;
      }
      trackEl.style.transform = `translate3d(${-offsetRef.current}px, 0, 0)`;
    };

    const measureGroup = () => {
      const measured = firstGroupEl.getBoundingClientRect().width;
      if (measured > 0) {
        groupWidthRef.current = measured;
        applyTransform();
      }
    };

    measureGroup();

    const ro = new ResizeObserver(() => {
      measureGroup();
    });
    ro.observe(firstGroupEl);

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = motionQuery.matches;
    if (reducedMotionRef.current) {
      velocityRef.current = 0;
    }

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      if (e.matches && !isDraggingRef.current) {
        velocityRef.current = 0;
      }
    };
    motionQuery.addEventListener('change', onMotionChange);

    const stopLoop = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameTimeRef.current = 0;
    };

    const tick = (now: number) => {
      if (document.hidden || !isInViewRef.current) {
        stopLoop();
        return;
      }

      if (lastFrameTimeRef.current === 0) {
        lastFrameTimeRef.current = now;
      }

      const dt = Math.min((now - lastFrameTimeRef.current) / 1000, 0.05);
      lastFrameTimeRef.current = now;

      if (!isDraggingRef.current && groupWidthRef.current > 0) {
        const cruiseSpeed = reducedMotionRef.current ? 0 : speedRef.current;
        const blend = 1 - Math.exp(-dt * DAMPING_RATE);
        velocityRef.current += (cruiseSpeed - velocityRef.current) * blend;
        offsetRef.current += velocityRef.current * dt;
        applyTransform();
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafRef.current === null && !document.hidden && isInViewRef.current) {
        lastFrameTimeRef.current = 0;
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        isInViewRef.current = visible;
        if (visible) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { rootMargin: '100px' },
    );
    io.observe(containerEl);

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 0.5) {
        return;
      }
      if (groupWidthRef.current <= 0) return;

      offsetRef.current += e.deltaX * 0.85;
      const wheelImpulse = Math.max(
        -MAX_FLICK_SPEED,
        Math.min(MAX_FLICK_SPEED, velocityRef.current + e.deltaX * 10),
      );
      velocityRef.current = wheelImpulse;
      applyTransform();
    };
    containerEl.addEventListener('wheel', onWheel, { passive: true });

    startLoop();

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      containerEl.removeEventListener('wheel', onWheel);
    };
  }, []);

  const finishDrag = (pointerId?: number) => {
    if (!isDraggingRef.current) return;
    if (pointerId !== undefined && activePointerIdRef.current !== pointerId) return;

    const containerEl = containerRef.current;
    if (containerEl) {
      containerEl.removeAttribute('data-dragging');
      if (
        pointerId !== undefined &&
        containerEl.hasPointerCapture &&
        containerEl.hasPointerCapture(pointerId)
      ) {
        containerEl.releasePointerCapture(pointerId);
      }
    }

    isDraggingRef.current = false;
    activePointerIdRef.current = null;

    const timeSinceMove = performance.now() - lastPointerTimeRef.current;
    const rawReleaseVx = timeSinceMove > 80 ? 0 : smoothedVxRef.current;
    velocityRef.current = Math.max(-MAX_FLICK_SPEED, Math.min(MAX_FLICK_SPEED, rawReleaseVx));

    if (movedPxRef.current > CLICK_SUPPRESS_THRESHOLD_PX) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const containerEl = containerRef.current;
    if (!containerEl) return;

    isDraggingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    lastPointerXRef.current = e.clientX;
    lastPointerTimeRef.current = performance.now();
    movedPxRef.current = 0;
    smoothedVxRef.current = 0;
    suppressClickRef.current = false;

    containerEl.setAttribute('data-dragging', 'true');
    containerEl.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || activePointerIdRef.current !== e.pointerId) return;
    const trackEl = trackRef.current;
    if (!trackEl) return;

    const now = performance.now();
    const dx = e.clientX - lastPointerXRef.current;
    const dt = Math.max((now - lastPointerTimeRef.current) / 1000, 0.001);

    lastPointerXRef.current = e.clientX;
    lastPointerTimeRef.current = now;
    movedPxRef.current += Math.abs(dx);

    const width = groupWidthRef.current;
    offsetRef.current -= dx;
    if (width > 0) {
      offsetRef.current = ((offsetRef.current % width) + width) % width;
    }
    trackEl.style.transform = `translate3d(${-offsetRef.current}px, 0, 0)`;

    const instantVx = -dx / dt;
    smoothedVxRef.current = smoothedVxRef.current * 0.72 + instantVx * 0.28;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    finishDrag(e.pointerId);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    finishDrag(e.pointerId);
  };

  const handleLostPointerCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    finishDrag(e.pointerId);
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  return (
    <div
      ref={containerRef}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
      onClickCapture={handleClickCapture}
      onDragStart={(e) => e.preventDefault()}
      className={`cnx-marquee-viewport cnx-marquee-mask overflow-hidden touch-pan-y select-none ${className}`}
    >
      <div ref={trackRef} className="cnx-marquee-track">
        {Array.from({ length: repeatCount }).map((_, idx) => (
          <div
            key={idx}
            ref={idx === 0 ? firstGroupRef : undefined}
            aria-hidden={idx > 0 ? true : undefined}
            className={groupClassName}
          >
            {children}
          </div>
        ))}
      </div>
    </div>
  );
};
