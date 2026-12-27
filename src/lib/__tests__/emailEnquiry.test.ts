import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { sendMail } = vi.hoisted(() => ({
  sendMail: vi.fn(),
}));

vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail,
    })),
  },
}));

import { sendWebsiteEnquiryEmails } from "@/lib/email";

describe("sendWebsiteEnquiryEmails", () => {
  const originalEnv = {
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    SMTP_FROM: process.env.SMTP_FROM,
    SMTP_ENABLED: process.env.SMTP_ENABLED,
    ENQUIRIES_EMAIL: process.env.ENQUIRIES_EMAIL,
  };

  beforeAll(() => {
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_USER = "mailer@example.com";
    process.env.SMTP_PASS = "test-password";
    process.env.SMTP_FROM = "Roc Candy <mailer@example.com>";
    process.env.SMTP_ENABLED = "true";
    process.env.ENQUIRIES_EMAIL = "enquiries@roccandy.com.au";
  });

  beforeEach(() => {
    sendMail.mockReset();
    sendMail.mockResolvedValue({ messageId: "message-1" });
  });

  afterAll(() => {
    Object.entries(originalEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  });

  function sample(message: string) {
    return {
      reference: "RCQ-ABC12345",
      receivedAt: "2026-07-19T04:00:00.000Z",
      enquiry: {
        name: "Jane Smith",
        email: "jane@example.com",
        phone: "0412 345 678",
        organisation: "Example Co",
        interest: "branded" as const,
        requiredDate: "2026-09-10",
        quantity: "200 bags",
        message,
        productContext: "Branded logo candy",
        sourcePage: "/design/branded-logo-candy",
      },
      attachments: [
        {
          filename: "logo.pdf",
          contentType: "application/pdf",
          content: Buffer.from("%PDF-test"),
        },
      ],
    };
  }

  it("delivers the inbox email with customer Reply-To and sends a reference-only receipt", async () => {
    await sendWebsiteEnquiryEmails(sample("We would like branded candy for our event. https://example.test/design"));

    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        from: "Roc Candy Enquiries <enquiries@roccandy.com.au>",
        to: ["enquiries@roccandy.com.au"],
        replyTo: "jane@example.com",
        subject: expect.stringContaining("RCQ-ABC12345"),
        text: expect.stringContaining("Product or page context: Branded logo candy"),
        attachments: [
          expect.objectContaining({
            filename: "logo.pdf",
            contentType: "application/pdf",
            contentDisposition: "attachment",
          }),
        ],
      }),
    );
    expect(sendMail).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        from: "Roc Candy Enquiries <enquiries@roccandy.com.au>",
        to: ["jane@example.com"],
        replyTo: "enquiries@roccandy.com.au",
        subject: expect.stringContaining("RCQ-ABC12345"),
        attachments: undefined,
        html: expect.stringContaining("RCQ-ABC12345"),
        text: expect.stringContaining("RCQ-ABC12345"),
      }),
    );
    const [staff, receipt] = sendMail.mock.calls.map(([mail]) => mail);
    expect(staff.subject).not.toContain("[Review]");
    for (const format of ["text", "html"]) {
      expect(staff[format]).toContain("Verify the sender");
      expect(staff[format]).toContain("https://example.test/design");
      expect(receipt[format]).not.toMatch(/example\.test|Jane Smith|logo\.pdf|Example Co|Branded logo candy/i);
    }
  });

  it.each(["Claim it", "exclusive reward", "Your status is qualified for a new tier"])(
    "flags link plus incentive language in staff mail and keeps a generic receipt (%s)",
    async (phrase) => {
      const info = vi.spyOn(console, "info").mockImplementation(() => {});
      await sendWebsiteEnquiryEmails(sample(`https://example.test/page ${phrase} www.example.test/more`));
      const [staff, receipt] = sendMail.mock.calls.map(([mail]) => mail);
      expect(staff.subject).toMatch(/^\[Review\] Website enquiry RCQ-/);
      for (const format of ["text", "html"]) {
        expect(staff[format]).toContain("[link withheld]");
        expect(staff[format]).toContain("Review before replying");
        expect(staff[format]).not.toContain("example.test");
        expect(receipt[format]).not.toContain(phrase);
        expect(receipt[format]).not.toContain("example.test");
      }
      expect(info.mock.calls).toEqual(["staff_review", "receipt_sent"].map(
        outcome => [JSON.stringify({ event: "website_enquiry", outcome })],
      ));
    },
  );

  it("keeps the staff delivery successful and omits SMTP details from error logs", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    sendMail.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Private email address"));
    await expect(sendWebsiteEnquiryEmails(sample("Exclusive reward candy for staff")))
      .resolves.toEqual({ reference: "RCQ-ABC12345" });
    expect(sendMail.mock.calls[0][0].subject).not.toContain("[Review]");
    expect(error.mock.calls).toEqual([[JSON.stringify({ event: "website_enquiry", outcome: "receipt_failed" })]]);
  });
});
