import "server-only";

import { supabaseAdminClient } from "@/lib/supabase/admin";

const WEBSITE_REQUESTS_TABLE = "website_requests";

export type WebsiteRequestType = "feature" | "fix";
export type WebsiteRequestStatus = "open" | "in-progress" | "done";

export type WebsiteRequest = {
  id: string;
  requestType: WebsiteRequestType;
  status: WebsiteRequestStatus;
  title: string;
  details: string;
  screenshotPath: string | null;
  createdByName: string | null;
  createdByEmail: string | null;
  createdAt: string;
  updatedAt: string;
};

type WebsiteRequestRow = {
  id: string;
  request_type: WebsiteRequestType;
  status: WebsiteRequestStatus;
  title: string;
  details: string;
  screenshot_path: string | null;
  created_by_name: string | null;
  created_by_email: string | null;
  created_at: string;
  updated_at: string;
};

function mapRequest(row: WebsiteRequestRow): WebsiteRequest {
  return {
    id: row.id,
    requestType: row.request_type,
    status: row.status,
    title: row.title,
    details: row.details,
    screenshotPath: row.screenshot_path,
    createdByName: row.created_by_name,
    createdByEmail: row.created_by_email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const statusOrder: Record<WebsiteRequestStatus, number> = {
  open: 0,
  "in-progress": 1,
  done: 2,
};

export async function listWebsiteRequests(limit = 20): Promise<WebsiteRequest[]> {
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 100);
  const { data, error } = await supabaseAdminClient
    .from(WEBSITE_REQUESTS_TABLE)
    .select("id,request_type,status,title,details,screenshot_path,created_by_name,created_by_email,created_at,updated_at")
    .order("updated_at", { ascending: false })
    .limit(safeLimit);
  if (error) throw new Error(error.message);

  return ((data ?? []) as WebsiteRequestRow[])
    .map(mapRequest)
    .sort((left, right) => statusOrder[left.status] - statusOrder[right.status] || right.updatedAt.localeCompare(left.updatedAt));
}

export const WEBSITE_REQUESTS_BUCKET = "website-request-screenshots";

export const DEFAULT_WEBSITE_REQUEST_NOTIFICATION_EMAIL = "joe.conlin@icloud.com";

export async function getWebsiteRequestNotificationRecipient() {
  const { data, error } = await supabaseAdminClient
    .from("website_request_notification_settings")
    .select("recipient_email")
    .eq("singleton", true)
    .maybeSingle();
  if (error || !data?.recipient_email?.trim()) {
    return DEFAULT_WEBSITE_REQUEST_NOTIFICATION_EMAIL;
  }
  return data.recipient_email.trim();
}
