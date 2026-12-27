// This is a triage hint. Customers routinely include links to artwork.
const link = /\b(?:https?:\/\/|www\.)[^\s<>]+/gi;
const incentive = /\b(?:claim (?:it|your)|exclusive reward|bonus on your|status (?:is|has been) qualified|won a prize)\b/i;

export function staffMessage(message: string) {
  const normalized = message.normalize("NFKC").replace(/[\u200b-\u200d\ufeff]/g, "");
  if (!incentive.test(normalized.replace(/\s+/g, " ")) || !normalized.match(link)) {
    return { review: false, message };
  }
  return { review: true, message: normalized.replace(link, "[link withheld]") };
}

type Outcome =
  | "rate_limited" | "too_large" | "attachment_rejected" | "filtered"
  | "invalid" | "unavailable" | "staff_failed" | "staff_sent" | "staff_review"
  | "receipt_failed" | "receipt_sent";

// Never log form fields, tokens, addresses, IPs or raw SMTP exceptions.
export function recordEnquiry(outcome: Outcome) {
  const event = JSON.stringify({ event: "website_enquiry", outcome });
  if (outcome.endsWith("_failed") || outcome === "unavailable") console.error(event);
  else console.info(event);
}
