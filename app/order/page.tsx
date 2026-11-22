import type { Metadata } from "next";
import OrderClient from "@/components/order/OrderClient";
import { getMenu } from "@/lib/menu";

export const metadata: Metadata = {
  title: "Order Online — Delivery & Takeaway | JK Curryhouse Chippenham",
  description:
    "Order Indian food online from JK Curryhouse in Chippenham. Delivery across SN15 or collect in 20–30 minutes. Pay securely online.",
};

export const dynamic = "force-dynamic";

export default async function OrderPage() {
  const menu = await getMenu();
  return <OrderClient menu={menu} />;
}
