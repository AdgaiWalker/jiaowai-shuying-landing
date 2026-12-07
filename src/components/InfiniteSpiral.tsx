import { useEffect, useMemo, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';

export interface InfiniteSpiralItem {
  id?: string | number;
  src: string;
  alt?: string;
  href?: string;
  target?: '_blank' | '_self' | '_parent' | '_top';
  label?: string;
}

export interface InfiniteSpiralProps {
  items?: Array<string | InfiniteSpiralItem>;
  speed?: number;
  direction?: 'up' | 'down';
  animationMode?: 'auto' | 'drag' | 'scroll' | 'all';
  radius?: number;
  cardWidth?: number;
  cardHeight?: number;
  verticalSpacing?: number;
  perspective?: number;
  cardsPerTurn?: number;
  rotation?: number;
  cardTilt?: number;
  cardRadius?: number;
  centerScale?: number;
  edgeFade?: number;
  edgeBlur?: number;
  pauseOnHover?: boolean;
  imageFit?: CSSProperties['objectFit'];
  grayscale?: number;
  className?: string;
  onItemClick?: (index: number, item: NormalizedItem) => void;
}

type NormalizedItem = InfiniteSpiralItem & { alt: string };

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const modulo = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor;
const smoothstep = (min: number, max: number, value: number) => {
  const x = clamp((value - min) / (max - min || 1), 0, 1);
  return x * x * (3 - 2 * x);
};

const InfiniteSpiral = ({
  items = [],
  speed = 0.65,
  direction = 'up',
  animationMode = 'auto',
  radius = 260,
  cardWidth = 210,
  cardHeight = 270,
  verticalSpacing = 135,
  perspective = 1000,
  cardsPerTurn = 6,
  rotation = 0,
  cardTilt = 0,
  cardRadius = 0,
  centerScale = 1.25,
  edgeFade = 0.35,
  edgeBlur = 4,
  pauseOnHover = false,
  imageFit = 'cover',
  grayscale = 0,
  className = '',
  onItemClick
}: InfiniteSpiralProps) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLAnchorElement | HTMLDivElement | HTMLButtonElement | null>>([]);
  const progressRef = useRef(0);
  const targetProgressRef = useRef(0);
  const autoSpeedRef = useRef(0);
  const hoveredRef = useRef(false);
  const visibleRef = useRef(true);
  const draggingRef = useRef(false);
  const lastPointerYRef = useRef(0);
  const dragMovedRef = useRef(false);
  const wakeRef = useRef<(() => void) | null>(null);

  const normalizedItems = useMemo<NormalizedItem[]>(
    () =>
      items.map((item, index) =>
        typeof item === 'string'
          ? { src: item, alt: `Spiral image ${index + 1}` }
          : { alt: `Spiral image ${index + 1}`, ...item }
      ),
    [items]
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root || normalizedItems.length === 0) return;

    let frameId = 0;
    let previousTime = performance.now();
    let bounds = root.getBoundingClientRect();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scrollEnabled = animationMode === 'scroll' || animationMode === 'all';
    const autoEnabled = animationMode === 'auto' || animationMode === 'all';
    const scrollSpeedMultiplier = Math.max(speed, 0) / 0.55;
    let lastScrollY = window.scrollY;

    const applyLayout = () => {
      const count = normalizedItems.length;
      const half = count / 2;
      const width = Math.max(bounds.width, 1);
      const height = Math.max(bounds.height, 1);
      const fit = Math.min(1, width / (cardWidth * 2.8), height / (cardHeight * 2.35));
      const responsiveRadius = Math.min(radius, Math.max(72, width * 0.36)) * fit;
      const fadeStart = clamp(1 - edgeFade, 0, 0.98);
      const turnSize = Math.max(cardsPerTurn, 1);
      const effectiveBlur = reducedMotion.matches ? 0 : edgeBlur;

      cardRefs.current.forEach((card, index) => {
        if (!card) return;
        const offset = modulo(index - progressRef.current + half, count) - half;
        const edge = Math.min(Math.abs(offset) / Math.max(half, 1), 1);
        const opacity = 1 - smoothstep(fadeStart, 1, edge);
        const focus = 1 - Math.min(Math.abs(offset) / Math.max(turnSize * 0.65, 1), 1);
        const scale = (1 + (centerScale - 1) * focus) * fit;
        const angle = offset * (360 / turnSize) + rotation;
        const angleRadians = (angle * Math.PI) / 180;
        const x = Math.sin(angleRadians) * responsiveRadius;
        const z = Math.cos(angleRadians) * responsiveRadius;
        const depthScale = clamp(perspective / Math.max(perspective - z, 1), 0.72, 1.45);
        const visualScale = scale * depthScale;
        const depth = (z / Math.max(responsiveRadius, 1) + 1) / 2;
        const blur = effectiveBlur * smoothstep(0.35, 1, edge);
        card.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${offset * verticalSpacing * fit}px, 0) rotateZ(${cardTilt}deg) scale(${visualScale})`;
        card.style.opacity = opacity.toFixed(3);
        card.style.filter = blur > 0.01 ? `blur(${blur.toFixed(2)}px)` : 'none';
        card.style.zIndex = String(Math.round(depth * 100000) + index);
        card.style.pointerEvents = opacity > 0.25 ? 'auto' : 'none';
      });
    };

    const stopLoop = () => {
      if (frameId) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    const render = (time: number) => {
      frameId = 0;
      const delta = Math.min((time - previousTime) / 1000, 0.05);
      previousTime = time;
      const motionPaused = draggingRef.current || (pauseOnHover && hoveredRef.current);
      const directionMultiplier = direction === 'down' ? -1 : 1;
      const desiredAutoSpeed =
        autoEnabled && visibleRef.current && !reducedMotion.matches && !motionPaused
          ? speed * directionMultiplier
          : 0;
      const speedBlend = 1 - Math.exp(-delta * 7);
      autoSpeedRef.current += (desiredAutoSpeed - autoSpeedRef.current) * speedBlend;
      targetProgressRef.current += autoSpeedRef.current * delta;

      if (reducedMotion.matches) {
        autoSpeedRef.current = 0;
        progressRef.current = targetProgressRef.current;
      } else {
        const followBlend = 1 - Math.exp(-delta * (draggingRef.current ? 22 : 11));
        progressRef.current += (targetProgressRef.current - progressRef.current) * followBlend;
      }

      applyLayout();

      const stillMoving =
        draggingRef.current ||
        (!reducedMotion.matches &&
          visibleRef.current &&
          !document.hidden &&
          (Math.abs(desiredAutoSpeed) > 0.0005 ||
            Math.abs(autoSpeedRef.current) > 0.0005 ||
            Math.abs(targetProgressRef.current - progressRef.current) > 0.0005));

      if (stillMoving) {
        frameId = requestAnimationFrame(render);
      }
    };

    const scheduleFrame = () => {
      if (frameId || document.hidden) return;
      previousTime = performance.now();
      frameId = requestAnimationFrame(render);
    };
    wakeRef.current = scheduleFrame;

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            bounds = root.getBoundingClientRect();
            applyLayout();
          })
        : null;
    resizeObserver?.observe(root);

    const onWindowResize = () => {
      bounds = root.getBoundingClientRect();
      applyLayout();
    };
    window.addEventListener('resize', onWindowResize, { passive: true });

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            visibleRef.current = entry.isIntersecting;
            if (entry.isIntersecting && !reducedMotion.matches) {
              scheduleFrame();
            } else if (!entry.isIntersecting) {
              stopLoop();
            }
          })
        : null;
    intersectionObserver?.observe(root);

    const handleScroll = () => {
      const nextScrollY = window.scrollY;
      const scrollDelta = nextScrollY - lastScrollY;
      lastScrollY = nextScrollY;
      if (!scrollEnabled || !visibleRef.current || scrollDelta === 0 || reducedMotion.matches) return;
      targetProgressRef.current += clamp(
        (scrollDelta * scrollSpeedMultiplier) / Math.max(verticalSpacing * 2, 1),
        -1.5,
        1.5
      );
      scheduleFrame();
    };
    window.addEventListener('scroll', handleScroll, { passive: true });

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (visibleRef.current && !reducedMotion.matches) {
        scheduleFrame();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onReducedMotionChange = () => {
      if (reducedMotion.matches) {
        stopLoop();
        autoSpeedRef.current = 0;
        progressRef.current = targetProgressRef.current;
        applyLayout();
      } else {
        applyLayout();
        if (visibleRef.current && !document.hidden) {
          scheduleFrame();
        }
      }
    };
    if (typeof reducedMotion.addEventListener === 'function') {
      reducedMotion.addEventListener('change', onReducedMotionChange);
    } else if (typeof reducedMotion.addListener === 'function') {
      reducedMotion.addListener(onReducedMotionChange);
    }

    // 首次立即排版，并在允许动效时启动循环
    applyLayout();
    if (!reducedMotion.matches) {
      scheduleFrame();
    }

    return () => {
      wakeRef.current = null;
      stopLoop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (typeof reducedMotion.removeEventListener === 'function') {
        reducedMotion.removeEventListener('change', onReducedMotionChange);
      } else if (typeof reducedMotion.removeListener === 'function') {
        reducedMotion.removeListener(onReducedMotionChange);
      }
    };
  }, [
    normalizedItems,
    speed,
    direction,
    animationMode,
    radius,
    perspective,
    cardWidth,
    cardHeight,
    verticalSpacing,
    cardsPerTurn,
    rotation,
    cardTilt,
    centerScale,
    edgeFade,
    edgeBlur,
    pauseOnHover
  ]);

  const rootStyle = {
    perspective: `${perspective}px`,
    '--spiral-width': `${cardWidth}px`,
    '--spiral-height': `${cardHeight}px`,
    '--spiral-radius': `${cardRadius}px`,
    cursor: animationMode === 'drag' || animationMode === 'all' ? 'grab' : 'default',
    touchAction: 'pan-y',
    userSelect: animationMode === 'drag' || animationMode === 'all' ? 'none' : 'auto'
  } as CSSProperties;

  const dragEnabled = animationMode === 'drag' || animationMode === 'all';

  const stopDragging = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // 部分移动端 WebView 指针已释放时静默忽略
    }
    event.currentTarget.style.cursor = dragEnabled ? 'grab' : 'default';
    window.setTimeout(() => {
      dragMovedRef.current = false;
    }, 0);
    wakeRef.current?.();
  };

  const setCardRef = (index: number) => (node: HTMLAnchorElement | HTMLDivElement | HTMLButtonElement | null) => {
    cardRefs.current[index] = node;
  };

  const cardStyle: CSSProperties = { width: cardWidth, height: cardHeight, borderRadius: cardRadius };
  const imageStyle: CSSProperties = {
    width: cardWidth,
    height: cardHeight,
    maxWidth: 'none',
    maxHeight: 'none',
    objectFit: imageFit,
    filter: `grayscale(${Math.min(1, Math.max(0, grayscale))})`
  };

  const itemClassName =
    'absolute left-1/2 top-1/2 block h-[var(--spiral-height)] w-[var(--spiral-width)] overflow-hidden border border-line/90 bg-ink-soft shadow-[0_20px_40px_rgba(0,0,0,0.6)] [backface-visibility:hidden] [transform-style:preserve-3d] [will-change:transform,opacity] motion-reduce:transition-none';

  return (
    <div
      ref={rootRef}
      className={`relative isolate h-full min-h-[460px] w-full overflow-hidden ${className}`}
      style={rootStyle}
      onMouseEnter={() => {
        hoveredRef.current = true;
      }}
      onMouseLeave={() => {
        hoveredRef.current = false;
        wakeRef.current?.();
      }}
      onPointerDown={event => {
        if (!dragEnabled || event.button !== 0) return;
        draggingRef.current = true;
        dragMovedRef.current = false;
        lastPointerYRef.current = event.clientY;
        targetProgressRef.current = progressRef.current;
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // 兼容不支持 pointer capture 的旧版 WebView
        }
        event.currentTarget.style.cursor = 'grabbing';
        wakeRef.current?.();
      }}
      onPointerMove={event => {
        if (!draggingRef.current) return;
        const pointerDelta = event.clientY - lastPointerYRef.current;
        lastPointerYRef.current = event.clientY;
        if (Math.abs(pointerDelta) > 0.5) dragMovedRef.current = true;
        targetProgressRef.current -= pointerDelta / Math.max(verticalSpacing, 1);
        wakeRef.current?.();
      }}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onClickCapture={event => {
        if (!dragMovedRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        dragMovedRef.current = false;
      }}
    >
      <div className="absolute inset-0 [transform-style:preserve-3d]" role="list" aria-label="Infinite spiral gallery">
        {normalizedItems.map((item, index) => {
          const content = (
            <>
              <img
                className="absolute inset-0 block h-full w-full select-none object-center"
                src={item.src}
                alt={item.alt}
                loading={index < 6 ? 'eager' : 'lazy'}
                draggable={false}
                style={imageStyle}
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/90 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100 md:block">
                {item.label && (
                  <p className="absolute bottom-2 left-2 right-2 truncate font-serif text-xs text-paper">
                    {item.label}
                  </p>
                )}
              </div>
            </>
          );

          return item.href ? (
            <a
              key={item.id ?? `${item.src}-${index}`}
              ref={setCardRef(index) as (node: HTMLAnchorElement | null) => void}
              className={itemClassName}
              style={cardStyle}
              href={item.href}
              target={item.target}
              rel={item.target === '_blank' ? 'noreferrer' : undefined}
              role="listitem"
              aria-label={item.label ?? item.alt}
            >
              {content}
            </a>
          ) : onItemClick ? (
            <button
              type="button"
              key={item.id ?? `${item.src}-${index}`}
              ref={setCardRef(index) as (node: HTMLButtonElement | null) => void}
              className={`${itemClassName} group cursor-zoom-in text-left transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink`}
              style={cardStyle}
              onClick={() => {
                if (!dragMovedRef.current) {
                  onItemClick(index, item);
                }
              }}
              role="listitem"
              aria-label={`查看大图：${item.label ?? item.alt}`}
            >
              {content}
            </button>
          ) : (
            <div
              key={item.id ?? `${item.src}-${index}`}
              ref={setCardRef(index) as (node: HTMLDivElement | null) => void}
              className={itemClassName}
              style={cardStyle}
              role="listitem"
              aria-label={item.label ?? item.alt}
            >
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default InfiniteSpiral;
