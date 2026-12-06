"use client";
import { useState } from "react";
import { useCart } from "@/context/CartContext";
import { categoryOrder, categoryLabels, ALLERGEN_LABELS, type MenuItem, type AllergenKey, type ChosenOption } from "@/lib/menu-data";
import { formatPrice } from "@/lib/utils";
import { Plus, Minus, Flame, Leaf, Star, X } from "lucide-react";

export default function MenuSection({ menu: menuItems }: { menu: MenuItem[] }) {
  const { items: cartItems, add, increment, decrement } = useCart();
  const [activeCategory, setActiveCategory] = useState<string>("all");
  // Dish whose choices are being picked (e.g. Chicken / Lamb), and the picks so far
  const [choosing, setChoosing] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, string[]>>({});

  const categories = ["all", ...categoryOrder.filter((c) => menuItems.some((i) => i.category === c))];

  const hasChoices = (d: MenuItem) => (d.optionGroups ?? []).length > 0;
  const startChoosing = (d: MenuItem) => {
    setChoosing(choosing === d.id ? null : d.id);
    setPicked({});
  };
  const togglePick = (groupId: string, optionId: string, multi: boolean) =>
    setPicked((p) => {
      const cur = p[groupId] ?? [];
      if (!multi) return { ...p, [groupId]: cur[0] === optionId ? [] : [optionId] };
      return { ...p, [groupId]: cur.includes(optionId) ? cur.filter((x) => x !== optionId) : [...cur, optionId] };
    });
  const choiceReady = (d: MenuItem) =>
    (d.optionGroups ?? []).every((g) => !g.required || (picked[g.id] ?? []).length > 0);
  const chosenFor = (d: MenuItem): ChosenOption[] =>
    (d.optionGroups ?? []).flatMap((g) =>
      g.options
        .filter((o) => (picked[g.id] ?? []).includes(o.id))
        .map((o) => ({ groupId: g.id, groupLabel: g.label, optionId: o.id, optionLabel: o.label, priceDelta: o.priceDelta }))
    );
  const addWithChoices = (d: MenuItem) => {
    const chosen = chosenFor(d);
    const price = +(d.price + chosen.reduce((s, c) => s + c.priceDelta, 0)).toFixed(2);
    add({
      ...d,
      id: `${d.id}::${chosen.map((c) => c.optionId).join("+")}`,
      name: chosen.length ? `${d.name} (${chosen.map((c) => c.optionLabel).join(", ")})` : d.name,
      price,
      baseId: d.id,
      chosen,
      optionGroups: [],
    });
    setChoosing(null);
    setPicked({});
  };
  const qtyOfDish = (d: MenuItem) =>
    cartItems.filter((ci) => (ci.item.baseId ?? ci.item.id) === d.id).reduce((n, ci) => n + ci.quantity, 0);

  const filtered = activeCategory === "all"
    ? menuItems
    : menuItems.filter((i) => i.category === activeCategory);

  const grouped = categoryOrder.reduce<Record<string, MenuItem[]>>((acc, cat) => {
    const items = filtered.filter((i) => i.category === cat);
    if (items.length) acc[cat] = items;
    return acc;
  }, {});

  const getCartQty = (id: string) =>
    cartItems.find((ci) => ci.item.id === id)?.quantity ?? 0;

  return (
    <div>
      {/* Category tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-6 scrollbar-none">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-4 py-2 text-xs font-body tracking-wide uppercase whitespace-nowrap shrink-0 transition-colors border ${
              activeCategory === cat
                ? "bg-spice-500 text-white border-spice-500"
                : "border-gray-300 text-gray-600 hover:border-spice-300 hover:text-spice-500"
            }`}
          >
            {cat === "all" ? "All" : categoryLabels[cat]}
          </button>
        ))}
      </div>

      {/* Items by category */}
      <div className="space-y-8">
        {Object.entries(grouped).map(([cat, items]) => (
          <div key={cat}>
            <div className="flex items-center gap-3 mb-3">
              <h3 className="font-display text-xl text-charcoal-900">
                {categoryLabels[cat]}
              </h3>
              {cat === "special" && (
                <span className="bg-saffron-500 text-charcoal-900 text-xs font-semibold px-2 py-0.5 font-body uppercase tracking-wider">
                  Today
                </span>
              )}
              <div className="flex-1 h-px bg-gray-100" />
            </div>

            <div className="space-y-2">
              {items.map((dish) => {
                const qty = hasChoices(dish) ? qtyOfDish(dish) : getCartQty(dish.id);
                return (
                  <div key={dish.id}>
                  <div
                    className={`flex items-center gap-3 p-4 border transition-all ${
                      qty > 0 ? "border-spice-200 bg-spice-50/40" : "border-gray-100 bg-white hover:border-gray-200"
                    }`}
                  >
                    {/* Dish info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <p className="font-body font-medium text-charcoal-800 text-sm leading-tight">{dish.name}</p>
                        {dish.chefPick && <Star size={11} className="text-gold fill-gold shrink-0" />}
                        {dish.isSpicy && <Flame size={11} className="text-spice-500 shrink-0" />}
                        {dish.isVegan && <Leaf size={11} className="text-green-600 shrink-0" />}
                      </div>
                      <p className="text-xs text-gray-400 font-body leading-snug line-clamp-2">{dish.description}</p>
                      {dish.allergens.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {dish.allergens.slice(0, 3).map((a) => {
                            const al = ALLERGEN_LABELS[a as AllergenKey];
                            return al ? (
                              <span key={a} className="text-xs text-gray-400 font-body" title={al.label}>
                                {al.emoji}
                              </span>
                            ) : null;
                          })}
                          {dish.allergens.length > 3 && (
                            <span className="text-xs text-gray-400 font-body">+{dish.allergens.length - 3}</span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Price + qty control */}
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-display text-base font-bold text-charcoal-900">
                        {formatPrice(dish.price)}
                      </span>
                      {dish.available === false ? (
                        <span className="text-xs text-gray-400 font-body w-20 text-right">Unavailable</span>
                      ) : hasChoices(dish) ? (
                        <button
                          onClick={() => startChoosing(dish)}
                          className="relative w-8 h-8 bg-spice-500 text-white flex items-center justify-center hover:bg-spice-600 transition-colors"
                          aria-label={`Choose options for ${dish.name}`}
                        >
                          {choosing === dish.id ? <X size={16} /> : <Plus size={16} />}
                          {qty > 0 && (
                            <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-charcoal-900 text-white text-[10px] font-bold flex items-center justify-center">
                              {qty}
                            </span>
                          )}
                        </button>
                      ) : qty === 0 ? (
                        <button
                          onClick={() => add(dish)}
                          className="w-8 h-8 bg-spice-500 text-white flex items-center justify-center hover:bg-spice-600 transition-colors"
                          aria-label={`Add ${dish.name}`}
                        >
                          <Plus size={16} />
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => decrement(dish.id)}
                            className="w-8 h-8 border border-spice-300 text-spice-500 flex items-center justify-center hover:bg-spice-50 transition-colors"
                            aria-label="Remove one"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="w-6 text-center font-body font-bold text-charcoal-900 text-sm">{qty}</span>
                          <button
                            onClick={() => increment(dish.id)}
                            className="w-8 h-8 bg-spice-500 text-white flex items-center justify-center hover:bg-spice-600 transition-colors"
                            aria-label="Add one more"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {choosing === dish.id && (
                    <div className="border border-t-0 border-spice-200 bg-white p-4 space-y-3">
                      {(dish.optionGroups ?? []).map((g) => (
                        <div key={g.id}>
                          <p className="text-xs font-body uppercase tracking-wide text-gray-500 mb-2">
                            {g.label}
                            {g.required && <span className="text-spice-500"> · required</span>}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {g.options.map((o) => {
                              const on = (picked[g.id] ?? []).includes(o.id);
                              return (
                                <button
                                  key={o.id}
                                  onClick={() => togglePick(g.id, o.id, g.multiSelect)}
                                  className={`px-3 py-1.5 text-sm font-body border transition-colors ${
                                    on ? "bg-spice-500 text-white border-spice-500" : "border-gray-300 text-charcoal-800 hover:border-spice-300"
                                  }`}
                                >
                                  {o.label}
                                  {o.priceDelta > 0 && <span className={on ? "text-white/80" : "text-gray-400"}> +{formatPrice(o.priceDelta)}</span>}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                      <button
                        onClick={() => addWithChoices(dish)}
                        disabled={!choiceReady(dish)}
                        className="w-full py-2.5 bg-spice-500 text-white text-sm font-body font-semibold hover:bg-spice-600 transition-colors disabled:opacity-40"
                      >
                        Add to order · {formatPrice(dish.price + chosenFor(dish).reduce((s, c) => s + c.priceDelta, 0))}
                      </button>
                    </div>
                  )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
