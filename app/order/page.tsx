import type { Metadata } from "next";
import OrderClient from "@/components/order/OrderClient";
import { getMenu } from "@/lib/menu-db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order Online — Delivery & Takeaway | JK Curryhouse Chippenham",
  description:
    "Order Indian food online from JK Curryhouse in Chippenham. Delivery across SN15 or collect in 20–30 minutes. Pay when you collect or on delivery.",
};

export default async function OrderPage() {
  return <OrderClient menu={await getMenu()} />;
}
