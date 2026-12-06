import prisma from "@/lib/prisma";
import type { AllergenKey, MenuItem, MenuOptionGroup } from "@/lib/menu-data";

/**
 * The live menu from the shared database (the same MenuItem table the POS uses), so
 * changes made in the POS admin or the website admin show here straight away.
 * Archived items (active = false) and items not sold online are left out.
 */
type Row = {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  isSpecial: boolean;
  isAvailable: boolean;
  allergens: string[];
  dietary?: string[];
  modifierGroups?: unknown;
};

export function toMenuItem(r: Row): MenuItem {
  const dietary = r.dietary ?? [];
  return {
    id: r.id,
    name: r.name,
    description: r.description ?? "",
    price: Number(r.price),
    category: r.category.toLowerCase() as MenuItem["category"],
    allergens: (r.allergens ?? []) as AllergenKey[],
    isVegan: dietary.includes("vegan"),
    isVegetarian: dietary.includes("vegetarian") || dietary.includes("vegan"),
    isSpicy: dietary.includes("spicy"),
    chefPick: r.isSpecial,
    available: r.isAvailable,
    optionGroups: Array.isArray(r.modifierGroups) ? (r.modifierGroups as MenuOptionGroup[]) : [],
  };
}

export async function getMenu(): Promise<MenuItem[]> {
  try {
    const rows: Row[] = await prisma.menuItem.findMany({
      where: { active: true, availableOnline: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    return rows.map(toMenuItem);
  } catch (err) {
    console.error("[getMenu]", err);
    return [];
  }
}
