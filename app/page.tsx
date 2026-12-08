import type { Metadata } from "next";
import Hero from "@/components/home/Hero";
import About from "@/components/home/About";
import FeaturedDishes from "@/components/home/FeaturedDishes";
import OpeningHours from "@/components/home/OpeningHours";
import CTABar from "@/components/home/CTABar";
import Location from "@/components/home/Location";
import { getMenu } from "@/lib/menu-db";

// Featured dishes come from the live menu.
export const revalidate = 300;

export const metadata: Metadata = {
  title: "JK Curryhouse — The Real Indian Kitchen | Chippenham SN15",
  description:
    "JK Curryhouse — authentic Indian cuisine in Chippenham, Wiltshire. Traditional, home-style dishes made with love. Dine in, order delivery or takeaway online. SN15 1HA.",
  alternates: { canonical: "https://www.jkcurryhouse.co.uk" },
};

export default async function HomePage() {
  const menu = await getMenu();
  return (
    <>
      <Hero />
      <About />
      <FeaturedDishes menu={menu} />
      <CTABar />
      <OpeningHours />
      <Location />
    </>
  );
}
