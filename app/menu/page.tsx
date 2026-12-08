import type { Metadata } from "next";
import MenuClient from "@/components/menu/MenuClient";
import { getMenu } from "@/lib/menu-db";

// The menu is read from the database on every visit, so POS/admin changes show at once.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Menu — Indian Food in Chippenham SN15 | JK Curryhouse",
  description:
    "Browse JK Curryhouse's full menu: starters, curries, biryanis, breads and today's specials. All allergens clearly labelled. Online ordering available.",
  alternates: { canonical: "https://www.jkcurryhouse.co.uk/menu" },
  openGraph: {
    title: "JK Curryhouse Menu — Indian Restaurant Chippenham",
    description: "Authentic Indian dishes made with love, from starters to biryani. All allergens labelled.",
    type: "website",
  },
};

export default async function MenuPage() {
  return <MenuClient items={await getMenu()} />;
}
