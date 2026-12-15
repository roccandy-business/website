"use server";

import { revalidateAdminPath } from "@/lib/adminRevalidation";
import { logAdminActivity } from "@/lib/adminActivity";
import { requireAdminWriteAccess } from "@/lib/adminAuth";
import { supabaseAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import {
  WEBSITE_REQUESTS_BUCKET,
  getWebsiteRequestNotificationRecipient,
  type WebsiteRequestStatus,
  type WebsiteRequestType,
} from "@/lib/websiteRequests";
import {
  isOptimizableWebImageMimeType,
  optimizeServerImageForWeb,
} from "@/lib/serverImageOptimization";

const REQUESTS_PATH = "/admin";
const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;

export type WebsiteRequestActionState = {
  error: string | null;
  success: string | null;
};

const initialState: WebsiteRequestActionState = { error: null, success: null };
export { initialState as websiteRequestInitialState };

function text(value: FormDataEntryValue | null, maxLength: number) {
  return (value?.toString() ?? "").replace(/\r\n/g, "\n").trim().slice(0, maxLength);
}

function requestType(value: string): WebsiteRequestType | null {
  return value === "feature" || value === "fix" ? value : null;
}

function requestStatus(value: string): WebsiteRequestStatus | null {
  return value === "open" || value === "in-progress" || value === "done" ? value : null;
}

async function notifyOfWebsiteRequest(input: {
  type: WebsiteRequestType;
  title: string;
  details: string;
  submittedBy: string;
  hasScreenshot: boolean;
}) {
  try {
    const recipient = await getWebsiteRequestNotificationRecipient();
    const safeTitle = input.title.replace(/[\r\n]+/g, " ").trim();
    await sendEmail({
      to: [recipient],
      subject: `[Roc Candy] New ${input.type} request: ${safeTitle}`,
      text: [
        `A new ${input.type} request was added to the Roc Candy admin dashboard.`,
        "",
        `Title: ${input.title}`,
        `Submitted by: ${input.submittedBy}`,
        `Screenshot attached in admin: ${input.hasScreenshot ? "Yes" : "No"}`,
        "",
        input.details || "No additional details provided.",
        "",
        "Open the request board: https://roccandy.com.au/admin",
      ].join("\n"),
    });
  } catch (error) {
    console.error("Failed to send website request notification:", error);
  }
}

export async function createWebsiteRequest(
  _previous: WebsiteRequestActionState,
  formData: FormData,
): Promise<WebsiteRequestActionState> {
  try {
    const session = await requireAdminWriteAccess();
    const type = requestType(text(formData.get("request_type"), 20));
    const title = text(formData.get("title"), 180);
    const details = text(formData.get("details"), 4_000);
    if (!type) return { error: "Choose whether this is a feature or a fix.", success: null };
    if (!title) return { error: "Add a short request title.", success: null };

    const screenshot = formData.get("screenshot");
    let screenshotPath: string | null = null;
    if (screenshot instanceof File && screenshot.size > 0) {
      if (screenshot.size > MAX_SCREENSHOT_BYTES) {
        return { error: "Screenshots must be 5MB or smaller.", success: null };
      }
      if (!isOptimizableWebImageMimeType(screenshot.type)) {
        return { error: "Screenshots must be PNG, JPG, or WebP files.", success: null };
      }
      const optimized = await optimizeServerImageForWeb(screenshot, {
        maxWidth: 2400,
        maxHeight: 2400,
        quality: 82,
      });
      const id = crypto.randomUUID();
      screenshotPath = `${id}/screenshot.${optimized.extension}`;
      const { error } = await supabaseAdminClient.storage
        .from(WEBSITE_REQUESTS_BUCKET)
        .upload(screenshotPath, optimized.buffer, { contentType: optimized.contentType, upsert: false });
      if (error) throw new Error("Unable to save the screenshot. Please try again.");
    }

    const { data, error } = await supabaseAdminClient
      .from("website_requests")
      .insert({
        request_type: type,
        title,
        details,
        screenshot_path: screenshotPath,
        created_by_name: session.user.name?.trim() || null,
        created_by_email: session.user.email?.trim() || null,
      })
      .select("id")
      .single();
    if (error) {
      if (screenshotPath) await supabaseAdminClient.storage.from(WEBSITE_REQUESTS_BUCKET).remove([screenshotPath]);
      throw new Error("Unable to save the request. Please try again.");
    }

    await logAdminActivity({
      area: "admin",
      action: "created",
      entityType: "website-request",
      entityId: data.id,
      entityLabel: title,
      summary: `Added ${type} request "${title}".`,
      path: REQUESTS_PATH,
      changedFields: ["Request type", "Title", "Details", ...(screenshotPath ? ["Screenshot"] : [])],
    });
    await notifyOfWebsiteRequest({
      type,
      title,
      details,
      submittedBy: session.user.name?.trim() || session.user.email?.trim() || "Admin",
      hasScreenshot: Boolean(screenshotPath),
    });
    revalidateAdminPath(REQUESTS_PATH);
    return { error: null, success: "Request added." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unable to add the request.", success: null };
  }
}

export async function updateWebsiteRequestStatus(formData: FormData) {
  const session = await requireAdminWriteAccess();
  const id = text(formData.get("id"), 50);
  const status = requestStatus(text(formData.get("status"), 20));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !status) throw new Error("Invalid request update.");

  const { data: existing, error: readError } = await supabaseAdminClient
    .from("website_requests")
    .select("id,title,status")
    .eq("id", id)
    .maybeSingle();
  if (readError || !existing) throw new Error("Request not found.");

  const { error } = await supabaseAdminClient
    .from("website_requests")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error("Unable to update the request.");

  await logAdminActivity({
    area: "admin",
    action: "updated",
    entityType: "website-request",
    entityId: id,
    entityLabel: existing.title,
    summary: `Marked website request "${existing.title}" as ${status}.`,
    path: REQUESTS_PATH,
    changedFields: ["Request status"],
    metadata: { previousStatus: existing.status, status, actor: session.user.email ?? null },
  });
  revalidateAdminPath(REQUESTS_PATH);
}
