"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/guard";
import { cancelAndRestock } from "@/lib/orders/service";
import { appendTimelineSafe } from "@/lib/orders/timeline";
import { limitBy } from "@/lib/rate-limit";
import { canCustomerCancel } from "./order-rules";
import { getOwnOrder } from "./orders";
import { requireAccountUser } from "./session";

export async function cancelOwnOrder(formData: FormData): Promise<void> {
  const user = await requireAccountUser();
  const id = String(formData.get("id") ?? "");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) redirect("/account/orders");
  const page = `/account/orders/${id}`;
  if (!(await limitBy("order-cancel", user.id, 5, 300))) redirect(`${page}?cancel=busy`);

  // Ownership is enforced here: someone else's order id resolves to null.
  const order = await getOwnOrder(user, id);
  if (!order) redirect("/account/orders");
  if (!canCustomerCancel(order.status, order.shipments.length)) redirect(`${page}?cancel=denied`);

  // Atomic: refuses if the order stopped being PENDING or a payment arrived in the meantime.
  if (!(await cancelAndRestock(id, { failPayments: true }))) redirect(`${page}?cancel=denied`);
  await audit(user.id, "order.cancel", { type: "Order", id }, { by: "customer" });
  await appendTimelineSafe(id, { by: user.id, type: "status", text: "Order cancelled by the customer; stock restored" });
  revalidatePath("/account/orders");
  revalidatePath("/admin/orders");
  redirect(`${page}?cancel=ok`);
}
