import { SpeakerHigh, SpeakerSlash } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { heroMusic, heroSlides } from "../config/site";

const SLIDE_INTERVAL = 6000; // 每帧停留
const BLINK_IN = 150; // 快门落下（黑场合上）
const BLINK_HOLD = 140; // 黑场中的换帧
const MUSIC_KEY = "jiaowai-music";

function readMusicPref(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(MUSIC_KEY) !== "off";
  } catch {
    return true;
  }
}

function writeMusicPref(on: boolean): void {
  try {
    window.localStorage.setItem(MUSIC_KEY, on ? "on" : "off");
  } catch {
    // 隐私模式或受限 WebView 禁用存储时静默回退
  }
}

/**
 * 首屏「一卷正在拍摄的胶片」：
 * 每帧停留 6 秒，切换时黑场一瞬（快门转场，无声；声音换成可选的背景音乐），
 * 右下角胶片帧格指示器可点击跳帧；喇叭按钮控制背景音乐（heroMusic 配置了音频才生效，
 * 偏好存 localStorage）。系统「减弱动态」时：不黑场、不缩放、不自动轮播。
 */
export function HeroCarousel() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [blink, setBlink] = useState(false);
  // 默认开启背景音乐（除非用户此前明确关闭过）
  const [musicOn, setMusicOn] = useState(readMusicPref);
  const activeRef = useRef(0);
  const busy = useRef(false);
  const timers = useRef<number[]>([]);
  const musicRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const cut = useCallback(
    (next: number) => {
      if (busy.current || next === activeRef.current) return;
      activeRef.current = next;
      if (reduce) {
        setActive(next);
        return;
      }
      busy.current = true;
      setBlink(true);
      timers.current.push(window.setTimeout(() => setActive(next), BLINK_IN));
      timers.current.push(
        window.setTimeout(() => {
          setBlink(false);
          busy.current = false;
        }, BLINK_IN + BLINK_HOLD),
      );
    },
    [reduce],
  );

  useEffect(() => {
    if (heroSlides.length < 2 || reduce) return;
    const t = window.setInterval(() => cut((activeRef.current + 1) % heroSlides.length), SLIDE_INTERVAL);
    return () => window.clearInterval(t);
  }, [cut, reduce]);

  // 默认播放与手势解锁逻辑（兼容 Chrome、iOS Safari 及微信内置浏览器）
  useEffect(() => {
    if (!heroMusic || !musicOn) return;
    const el = musicRef.current;
    if (!el) return;

    el.volume = 0.35;

    // 1. 尝试直接起播
    const tryPlay = () => {
      if (!el.paused) return;
      el.play().catch(() => {
        // 浏览器受限于自动播放策略，等待全局手势触发
      });
    };

    tryPlay();

    // 2. 微信内置浏览器特有 Bridge 机制（支持无需手势直接自动播放）
    const onWeixinReady = () => {
      tryPlay();
    };
    try {
      const wxBridge = (window as unknown as { WeixinJSBridge?: { invoke?: (api: string, opts: object, cb: () => void) => void } }).WeixinJSBridge;
      if (wxBridge && typeof wxBridge.invoke === "function") {
        wxBridge.invoke("getNetworkType", {}, tryPlay);
      } else {
        document.addEventListener("WeixinJSBridgeReady", onWeixinReady, { once: true });
      }
    } catch {
      // 非标准 WebView 桥接异常时退回手势解锁
    }

    // 3. 任意首个用户手势（触摸、划屏、点击、按键）触发解锁起播
    const unlockEvents = ["pointerdown", "touchstart", "scroll", "keydown"];
    const unlock = () => {
      tryPlay();
      unlockEvents.forEach((evt) => window.removeEventListener(evt, unlock));
    };

    unlockEvents.forEach((evt) => window.addEventListener(evt, unlock, { once: true, passive: true }));

    return () => {
      document.removeEventListener("WeixinJSBridgeReady", onWeixinReady);
      unlockEvents.forEach((evt) => window.removeEventListener(evt, unlock));
    };
  }, [musicOn]);

  const toggleMusic = () => {
    if (!heroMusic) return;
    const el = musicRef.current;
    setMusicOn((v) => {
      const next = !v;
      writeMusicPref(next);
      if (el) {
        if (next) {
          el.volume = 0.35;
          void el.play().catch(() => {});
        } else {
          el.pause();
        }
      }
      return next;
    });
  };

  if (heroSlides.length === 0) return null;

  return (
    <div className="absolute inset-0 overflow-hidden">
      {heroSlides.map((src, i) => {
        // 手机端使用 9:16 专裁竖版（hero-Nm.jpg），桌面用横版，避免竖屏严重裁切
        const mobileSrc = src.replace(/\.jpg$/, "m.jpg");
        return (
          <picture key={reduce ? src : `${src}-${i === active ? "on" : "off"}`}>
            <source media="(max-width: 767px)" srcSet={mobileSrc} />
            <img
              src={src}
              alt={i === 0 ? "社团作品：黑龙江上空的银河" : ""}
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : undefined}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 motion-reduce:transition-none ${
                i === active ? "opacity-100" : "opacity-0"
              } ${i === active && !reduce ? "hero-zoom" : ""}`}
            />
          </picture>
        );
      })}

      {/* 快门黑场 */}
      <div
        aria-hidden
        className={`absolute inset-0 bg-ink transition-opacity ease-out motion-reduce:transition-none ${
          blink ? "opacity-100 duration-[150ms]" : "opacity-0 duration-300"
        }`}
      />

      {/* 胶片帧格指示 + 背景音乐开关 */}
      <div className="absolute bottom-7 right-4 z-20 flex items-center gap-2 md:bottom-6 md:right-6">
        {heroSlides.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => cut(i)}
            aria-label={`跳到第 ${i + 1} 帧`}
            aria-current={i === active}
            className={`h-3 w-5 border transition-all duration-100 active:scale-90 ${
              i === active ? "border-paper bg-paper/80" : "border-paper/40 hover:bg-paper/20"
            }`}
          />
        ))}
        <button
          type="button"
          onClick={toggleMusic}
          aria-label={heroMusic ? (musicOn ? "关闭背景音乐" : "开启背景音乐") : "背景音乐待接入"}
          aria-pressed={musicOn}
          aria-disabled={!heroMusic}
          title={heroMusic ? undefined : "背景音乐待接入：放入 public/audio/ 并在 src/content/hero.json 填入 heroMusic 路径"}
          className={`ml-1 flex size-8 items-center justify-center border border-paper/40 text-paper/80 backdrop-blur transition-transform duration-100 active:scale-90 ${
            heroMusic ? "" : "opacity-40"
          }`}
        >
          {musicOn ? (
            <SpeakerHigh size={15} weight="regular" aria-hidden />
          ) : (
            <SpeakerSlash size={15} weight="regular" aria-hidden />
          )}
        </button>
      </div>

      {heroMusic ? (
        <audio ref={musicRef} src={heroMusic} loop preload={musicOn ? "auto" : "none"} hidden />
      ) : null}
    </div>
  );
}
