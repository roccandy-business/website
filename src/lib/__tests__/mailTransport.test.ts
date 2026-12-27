import { expect, it } from "vitest";
import nodemailer from "nodemailer";

it("renders both receipt formats, Reply-To and buffered artwork without connecting to SMTP", async () => {
  const transport = nodemailer.createTransport({ streamTransport: true, buffer: true });
  const result = await transport.sendMail({
    from: "Website <site@example.test>",
    to: "staff@example.test",
    replyTo: "customer@example.test",
    subject: "Enquiry RCQ-TEST",
    text: "Plain text fixture",
    html: "<strong>HTML fixture</strong>",
    attachments: [{ filename: "logo.pdf", content: Buffer.from("%PDF-test") }],
  });
  const mime = result.message.toString();
  expect(mime).toContain("Reply-To: customer@example.test");
  expect(mime).toContain("Plain text fixture");
  expect(mime).toContain("HTML fixture");
  expect(mime).toContain("logo.pdf");
  expect(mime).toContain(Buffer.from("%PDF-test").toString("base64"));
});
