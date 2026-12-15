import { AiSection } from "@/components/home/ai-section";
import { GamesSection } from "@/components/home/games-section";
import { Hero } from "@/components/home/hero";
import { PromoCarousel } from "@/components/home/promo-carousel";
import { ToolsSection } from "@/components/home/tools-section";
import { WhySection } from "@/components/home/why-section";

export default function Home() {
  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-10 pb-4 sm:gap-14">
      <Hero />
      <PromoCarousel />
      <ToolsSection />
      <AiSection />
      <GamesSection />
      <WhySection />
    </div>
  );
}
