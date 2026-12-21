import type {
  sendCustomerOrderConfirmationEmail,
  sendCustomerOrderSummaryEmail,
} from "./email";
import { buildAdminOrderSummaryEmailPayload } from "./orderEmailSummary";

export async function sendCustomerOrderEmail(
  order: Record<string, unknown>,
  send:
    | typeof sendCustomerOrderConfirmationEmail
    | typeof sendCustomerOrderSummaryEmail,
) {
  const customerEmail =
    typeof order.customer_email === "string" ? order.customer_email.trim() : "";
  if (!customerEmail) return;
  const orderPayloads =
    Array.isArray(order.invoiceOrders) && order.invoiceOrders.length > 0
      ? (order.invoiceOrders as Record<string, unknown>[])
      : [order];
  const pickup = Boolean(order.pickup);
  const billing = {
    address_1:
      typeof order.address_line1 === "string" ? order.address_line1 : "",
    address_2:
      typeof order.address_line2 === "string" ? order.address_line2 : "",
    city: typeof order.suburb === "string" ? order.suburb : "",
    state: typeof order.state === "string" ? order.state : "",
    postcode: typeof order.postcode === "string" ? order.postcode : "",
  };
  const paymentAmount = orderPayloads.reduce((sum, item) => {
    const amount = Number(item.total_price);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
  const emailPreviews = Array.isArray(order.emailPreviews)
    ? order.emailPreviews.filter(
        (
          preview,
        ): preview is {
          orderNumber?: string | null;
          previewSvg?: string | null;
          previewPngDataUrl?: string | null;
        } => Boolean(preview && typeof preview === "object"),
      )
    : [];
  const summary = await buildAdminOrderSummaryEmailPayload({
    orderPayloads,
    orderNumber:
      orderPayloads.length > 1
        ? orderPayloads
            .map((item) =>
              typeof item.order_number === "string" ? item.order_number : null,
            )
            .filter(Boolean)
            .join(", ") || null
        : typeof order.order_number === "string"
          ? order.order_number
          : null,
    requestedDate: typeof order.due_date === "string" ? order.due_date : null,
    billing,
    pickup,
    paymentMethod:
      Array.isArray(order.balance_payments) && order.balance_payments.length
        ? [order.payment_method, "Square additional payment"]
            .filter(Boolean)
            .join(" + ")
        : typeof order.payment_method === "string"
          ? order.payment_method
          : "Square invoice",
    paymentAmount: Number.isFinite(paymentAmount) ? paymentAmount : 0,
    customPreviews: emailPreviews,
  });
  return send([customerEmail], summary);
}
