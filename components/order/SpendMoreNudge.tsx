"use client";
import { useEffect, useRef, useState } from "react";
import { Gift, X } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/components/ui/Toast";
import { autoOfferBenefit } from "@/lib/auto-offers";
import { formatPrice } from "@/lib/utils";
import Button from "@/components/ui/Button";

/**
 * Collection orders: when the food subtotal reaches an automatic offer's "popup from"
 * amount (e.g. £35), pop up "make it £50 and get 10% off". Shown once per offer while
 * the customer stays in that range; a toast confirms when the discount kicks in.
 */
export default function SpendMoreNudge() {
  const { nextOffer, autoOfferApplied } = useCart();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const shownFor = useRef<string | null>(null);
  const lastApplied = useRef<string | null>(null);

  const code = nextOffer?.offer.code ?? null;
  useEffect(() => {
    if (code && shownFor.current !== code) {
      shownFor.current = code;
      setOpen(true);
    }
    if (!code) {
      setOpen(false);
      shownFor.current = null; // dropped below the range: show again if they come back up
    }
  }, [code]);

  useEffect(() => {
    const applied = autoOfferApplied?.code ?? null;
    if (applied && applied !== lastApplied.current) {
      toast(`${autoOfferApplied!.label} — ${autoOfferBenefit(autoOfferApplied!)} applied!`, "success");
    }
    lastApplied.current = applied;
  }, [autoOfferApplied, toast]);

  if (!open || !nextOffer) return null;
  const { offer, spendMore } = nextOffer;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="nudge-title">
      <button className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} aria-label="Close" />
      <div className="relative bg-white max-w-sm w-full shadow-2xl border-t-4 border-gold">
        <button onClick={() => setOpen(false)} className="absolute top-3 right-3 text-gray-400 hover:text-gray-600" aria-label="Close">
          <X size={18} />
        </button>
        <div className="p-6 text-center">
          <Gift size={36} className="mx-auto text-spice-500 mb-3" />
          <h2 id="nudge-title" className="font-display text-2xl text-charcoal-900 mb-2">
            Make it {formatPrice(offer.minSpend)} and save!
          </h2>
          <p className="text-gray-600 text-sm font-body leading-relaxed">
            You&apos;re only <strong>{formatPrice(spendMore)}</strong> away from{" "}
            <strong>{autoOfferBenefit(offer)}</strong> your collection order.
            Reach {formatPrice(offer.minSpend)} and the discount is applied automatically.
          </p>
          <Button onClick={() => setOpen(false)} className="w-full mt-5">
            Add more dishes
          </Button>
        </div>
      </div>
    </div>
  );
}
