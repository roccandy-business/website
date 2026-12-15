import { getAdminSession } from "@/lib/adminAuth";
import { supabaseAdminClient } from "@/lib/supabase/admin";
import { WEBSITE_REQUESTS_BUCKET } from "@/lib/websiteRequests";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAdminSession();
  if (!session) return new Response("Not authorised", { status: 401, headers: { "Cache-Control": "no-store" } });

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const { data, error } = await supabaseAdminClient
    .from("website_requests")
    .select("screenshot_path")
    .eq("id", id)
    .maybeSingle();
  if (error || !data?.screenshot_path) return new Response("Not found", { status: 404 });

  const download = await supabaseAdminClient.storage.from(WEBSITE_REQUESTS_BUCKET).download(data.screenshot_path);
  if (download.error || !download.data) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(await download.data.arrayBuffer()), {
    headers: {
      "Content-Type": download.data.type || "application/octet-stream",
      "Content-Disposition": "inline; filename=website-request-screenshot",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=30",
      Vary: "Cookie",
    },
  });
}
