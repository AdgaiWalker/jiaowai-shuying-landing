import { useEffect } from "react";
import { MobileCtaBar } from "./components/MobileCtaBar";
import { SiteHeader } from "./components/SiteHeader";
import { OpticalBokehField } from "./components/OpticalBokehField";
import { About } from "./sections/About";
import { Activities } from "./sections/Activities";
import { Faq } from "./sections/Faq";
import { Hero } from "./sections/Hero";
import { Highlights } from "./sections/Highlights";
import { Join } from "./sections/Join";
import { SiteFooter } from "./sections/SiteFooter";
import { StatsStrip } from "./sections/StatsStrip";
import { Works } from "./sections/Works";
import { WhyJoin } from "./sections/WhyJoin";

export default function App() {
  // 直链带锚点（如 /#join）时，等 React 渲染完成再滚动到位；用 getElementById 避免微信等外链非法 hash 导致 querySelector 抛错
  useEffect(() => {
    const { hash } = window.location;
    if (!hash || hash.length <= 1) return;
    const t = window.setTimeout(() => {
      try {
        const id = decodeURIComponent(hash.slice(1));
        document.getElementById(id)?.scrollIntoView();
      } catch {
        // 忽略非法或畸形编码的 hash 片段
      }
    }, 80);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="grain relative min-h-[100dvh] overflow-x-hidden">
      {/* 统领全站的实时光子焦外散景引擎 */}
      <OpticalBokehField />

      <SiteHeader />
      <main className="relative z-10">
        <Hero />
        <StatsStrip />
        <About />
        <WhyJoin />
        <Highlights />
        <Activities />
        <Works />
        <Faq />
        <Join />
      </main>
      <SiteFooter />
      <MobileCtaBar />
    </div>
  );
}
