"use server";

import { redirect } from "next/navigation";
import { logAdminActivity } from "@/lib/adminActivity";
import { requireAdminRole } from "@/lib/adminAuth";
import { revalidateAdminPath } from "@/lib/adminRevalidation";
import { supabaseAdminClient } from "@/lib/supabase/admin";

const PATH = "/admin/settings/requests";

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function saveWebsiteRequestNotificationRecipient(formData: FormData) {
  const session = await requireAdminRole("admin");
  const recipient = formData.get("recipient_email")?.toString().trim().toLowerCase() ?? "";
  if (!isEmail(recipient)) {
    redirect(`${PATH}?error=Enter+a+valid+notification+email+address.`);
  }

  const { error } = await supabaseAdminClient
    .from("website_request_notification_settings")
    .upsert({
      singleton: true,
      recipient_email: recipient,
      updated_at: new Date().toISOString(),
      updated_by: session.user.email?.trim() || null,
    }, { onConflict: "singleton" });
  if (error) throw new Error("Unable to save the notification recipient.");

  await logAdminActivity({
    area: "admin",
    action: "updated",
    entityType: "website-request-notifications",
    entityLabel: "Website request notifications",
    summary: "Updated the website request notification recipient.",
    path: PATH,
    changedFields: ["Notification recipient"],
  });
  revalidateAdminPath(PATH);
  redirect(`${PATH}?updated=1`);
}
