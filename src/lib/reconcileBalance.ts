import { supabaseAdminClient as db } from "./supabase/admin";
import { sendCustomerOrderEmail } from "./customerOrderMessage";
import { sendCustomerOrderSummaryEmail } from "./email";
import { invalidateAdminWorkspace } from "./adminWorkspaceCache";
import { websiteBalance } from "./websiteBalance";
import type { OrderRow } from "./data";

export async function reconcileBalance(
  invoiceId: string,
  status: string,
  requests: {
    total_completed_amount_money?: { amount?: number; currency?: string };
  }[],
  paidAt: string,
) {
  const result = await db
    .from("orders")
    .select("*")
    .eq("balance_invoice_id", invoiceId)
    .maybeSingle();
  if (result.error) throw result.error;
  const order = result.data as OrderRow | null;
  if (!order?.balance_request) return;
  const cents = websiteBalance(order);
  const money = requests[0]?.total_completed_amount_money;
  const paid = status === "PAID";
  if (
    paid &&
    (cents <= 0 ||
      requests.length !== 1 ||
      money?.currency !== "AUD" ||
      money.amount !== cents)
  )
    throw new Error("Paid amount differs from outstanding balance");
  if (
    !paid &&
    (status !== "CANCELED" ||
      requests.some((r) => r.total_completed_amount_money?.amount))
  )
    return;

  // Only the first signed event that consumes this invoice may send a receipt.
  const updated = await db
    .from("orders")
    .update({
      balance_request: null,
      balance_invoice_id: null,
      balance_invoice_url: null,
      ...(paid && {
        website_paid_total: order.total_price,
        balance_confirmation_pending: true,
        balance_payments: [
          ...(order.balance_payments ?? []),
          { invoiceId, cents, paidAt },
        ],
      }),
    })
    .eq("id", order.id)
    .eq("balance_invoice_id", invoiceId)
    .eq("balance_request", order.balance_request)
    .is("refunded_at", null)
    .select("*")
    .maybeSingle();
  if (updated.error) throw updated.error;
  if (!updated.data) return;
  invalidateAdminWorkspace();
  if (!paid) return;
  const sent = await sendCustomerOrderEmail(
    updated.data,
    sendCustomerOrderSummaryEmail,
  );
  if (sent && !("skipped" in sent)) {
    const cleared = await db
      .from("orders")
      .update({ balance_confirmation_pending: false })
      .eq("id", order.id)
      .eq("website_paid_total", order.total_price);
    if (cleared.error) throw cleared.error;
  }
}
