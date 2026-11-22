import prisma from "@/lib/prisma";
import type { MenuItem } from "@/lib/menu-data";

/**
 * Public menu from the shared database (same table the POS uses). Archived items and
 * items switched off for the website are excluded; items the kitchen has marked
 * out of stock are included with isAvailable=false so they show as "Sold out".
 * Server-side only.
 */
export async function getMenu(): Promise<MenuItem[]> {
  try {
    const rows = await prisma.menuItem.findMany({
      where: { active: true, availableOnline: true },
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    });
    return rows.map((r: {
      id: string; name: string; description: string; price: number; category: string; allergens: string[];
      dietary: string[]; isSpecial: boolean; isAvailable: boolean; imageUrl: string | null;
    }) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      price: r.price,
      category: r.category.toLowerCase() as MenuItem["category"],
      allergens: r.allergens as MenuItem["allergens"],
      isVegan: r.dietary.includes("vegan"),
      isVegetarian: r.dietary.includes("vegetarian") || r.dietary.includes("vegan"),
      isSpicy: r.dietary.includes("spicy"),
      chefPick: r.isSpecial,
      isAvailable: r.isAvailable,
      imageUrl: r.imageUrl,
    }));
  } catch (err) {
    console.error("[getMenu]", err);
    return [];
  }
}
