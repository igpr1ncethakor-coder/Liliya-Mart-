import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "node:crypto";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
export function reply(statusCode, body) {
  return { statusCode, headers, body: JSON.stringify(body) };
}
export function parseBody(event) {
  try { return JSON.parse(event.body || "{}"); } catch { return {}; }
}
export function envReady() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.OTP_PEPPER);
}
export async function handler(event) {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers };
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });
  if (!envReady()) return reply(500, { error: "OTP service is not configured yet." });
  const { requestId, otp } = parseBody(event);
  if (!requestId || !/^\d{6}$/.test(String(otp || ""))) return reply(400, { error: "Enter the six-digit OTP." });
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: row, error } = await db.from("otp_requests").select("id,otp_hash,status,expires_at,attempts").eq("id", requestId).maybeSingle();
  if (error || !row) return reply(404, { error: "OTP request not found. Request a new code." });
  if (row.status !== "code_ready" || !row.otp_hash) return reply(400, { error: "The store owner has not sent your OTP yet." });
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.from("otp_requests").update({ status: "expired" }).eq("id", requestId);
    return reply(400, { error: "OTP expired. Request a new one." });
  }
  if (Number(row.attempts || 0) >= 5) {
    await db.from("otp_requests").update({ status: "locked" }).eq("id", requestId);
    return reply(429, { error: "Too many incorrect attempts. Request a new OTP." });
  }
  const candidate = createHash("sha256").update(String(otp) + process.env.OTP_PEPPER).digest("hex");
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(row.otp_hash, "hex");
  const valid = a.length === b.length && timingSafeEqual(a, b);
  if (!valid) {
    const attempts = Number(row.attempts || 0) + 1;
    await db.from("otp_requests").update({ attempts, status: attempts >= 5 ? "locked" : "code_ready" }).eq("id", requestId);
    return reply(400, { error: "Incorrect OTP. Check the code and try again." });
  }
  // A successful one-time code has served its purpose. Remove the request
  // instead of keeping a permanent "verified" row in the admin queue.
  const { error: cleanupError } = await db.from("otp_requests").delete().eq("id", requestId);
  if (cleanupError) {
    // Verification remains successful even if cleanup has a temporary DB issue;
    // the admin cleanup endpoint will remove verified rows on its next run.
    await db.from("otp_requests").update({ status: "verified", otp_hash: null }).eq("id", requestId);
  }
  return reply(200, { verified: true });
}