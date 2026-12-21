import type { OrderRow } from "./data";

export function websiteBalance(order: OrderRow) {
  if (
    !order.paid_at ||
    order.refunded_at ||
    order.square_invoice_id ||
    !["square", "paypal", "woocommerce"].includes(
      order.payment_provider || "",
    ) ||
    order.website_paid_total == null ||
    order.total_price == null
  )
    return 0;
  return (
    Math.round(Number(order.total_price) * 100) -
    Math.round(Number(order.website_paid_total) * 100)
  );
}

export function balanceInvoice(order: OrderRow, request: string) {
  const cents = websiteBalance(order);
  if (!(cents > 0) || !order.customer_email)
    throw new Error("No payable website order balance.");
  const reference = order.order_number || order.id.slice(0, 8);
  return {
    ...order,
    id: request,
    balanceOnly: true,
    order_number: reference + "-ADJ-" + request.slice(0, 8),
    title: "Additional payment for order #" + reference,
    square_invoice_title: "Additional payment for order #" + reference,
    order_description: "Additional payment for order #" + reference,
    square_customer_id: null,
    square_invoice_id: null,
    square_invoice_version: null,
    packaging_option_id: null,
    quantity: 1,
    total_price: cents / 100,
    customer_note: `Revised total $${Number(order.total_price).toFixed(2)}. Already paid $${Number(order.website_paid_total).toFixed(2)}. Balance $${(cents / 100).toFixed(2)}.`,
  };
}
