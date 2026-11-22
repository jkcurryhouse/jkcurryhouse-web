export type AllergenKey =
  | "gluten" | "dairy" | "nuts" | "peanuts" | "egg" | "soy" | "shellfish" | "fish"
  | "celery" | "mustard" | "sesame" | "sulphites" | "lupin" | "molluscs";

export const ALLERGEN_LABELS: Record<AllergenKey, { label: string; emoji: string; color: string }> = {
  gluten:   { label: "Gluten",   emoji: "🌾", color: "bg-yellow-100 text-yellow-800" },
  dairy:    { label: "Dairy",    emoji: "🥛", color: "bg-blue-100 text-blue-800" },
  nuts:     { label: "Nuts",     emoji: "🥜", color: "bg-orange-100 text-orange-800" },
  egg:      { label: "Egg",      emoji: "🥚", color: "bg-yellow-50 text-yellow-700" },
  soy:      { label: "Soy",      emoji: "🫘", color: "bg-green-100 text-green-800" },
  shellfish:{ label: "Shellfish",emoji: "🦐", color: "bg-red-100 text-red-800" },
  fish:     { label: "Fish",     emoji: "🐟", color: "bg-cyan-100 text-cyan-800" },
  celery:   { label: "Celery",   emoji: "🥬", color: "bg-green-50 text-green-700" },
  mustard:  { label: "Mustard",  emoji: "🟡", color: "bg-yellow-100 text-yellow-700" },
  sesame:   { label: "Sesame",   emoji: "🌰", color: "bg-amber-100 text-amber-800" },
  peanuts:  { label: "Peanuts",  emoji: "🥜", color: "bg-orange-100 text-orange-900" },
  sulphites:{ label: "Sulphites",emoji: "🍷", color: "bg-purple-100 text-purple-800" },
  lupin:    { label: "Lupin",    emoji: "🌼", color: "bg-yellow-100 text-yellow-900" },
  molluscs: { label: "Molluscs", emoji: "🦪", color: "bg-slate-100 text-slate-800" },
};

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: "starter" | "main" | "side" | "rice" | "bread" | "special" | "dessert" | "drink";
  allergens: AllergenKey[];
  isVegan?: boolean;
  isVegetarian?: boolean;
  isSpicy?: boolean;
  chefPick?: boolean;
  /** false = sold out right now (set from the POS or admin) */
  isAvailable?: boolean;
  imageUrl?: string | null;
}

// The dishes themselves now live in the shared database (MenuItem table), edited from the
// website admin or the POS admin. Load them on the server with getMenu() from lib/menu.ts.

export const categoryOrder = ["special", "starter", "main", "side", "rice", "bread", "dessert", "drink"] as const;

export const categoryLabels: Record<string, string> = {
  special: "Today's Specials",
  starter: "Starters",
  main: "Main Course",
  side: "Side Dishes",
  rice: "Rice & Biryani",
  bread: "Breads",
  dessert: "Desserts",
  drink: "Drinks & Bar",
};
