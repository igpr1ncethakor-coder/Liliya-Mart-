import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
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
  if (!envReady()) return reply(500, { error: "Server setup is incomplete." });
  const token = String(event.headers.authorization || event.headers.Authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return reply(401, { error: "Admin sign-in required." });
  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return reply(401, { error: "Admin session expired. Sign in again." });
  const { data: profile, error: profileError } = await admin.from("profiles").select("is_admin").eq("id", authData.user.id).maybeSingle();
  if (profileError || profile?.is_admin !== true) return reply(403, { error: "Admin access required." });
  const { requestId, otp } = parseBody(event);
  if (!requestId || !/^\d{6}$/.test(String(otp || ""))) return reply(400, { error: "Enter a valid six-digit OTP." });
  const { data: request, error } = await admin.from("otp_requests").select("id,status,expires_at").eq("id", requestId).maybeSingle();
  if (error || !request) return reply(404, { error: "OTP request not found." });
  if (request.status !== "pending" || new Date(request.expires_at).getTime() < Date.now()) return reply(400, { error: "This request has expired or was already handled." });
  const otpHash = createHash("sha256").update(String(otp) + process.env.OTP_PEPPER).digest("hex");
  const { error: updateError } = await admin.from("otp_requests").update({
    otp_hash: otpHash, status: "code_ready",
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    attempts: 0
  }).eq("id", requestId);
  if (updateError) return reply(500, { error: "Could not save the OTP." });
  const { data: fullRequest } = await admin.from("otp_requests").select("phone,customer_name").eq("id", requestId).single();
  return reply(200, { phone: fullRequest.phone, name: fullRequest.customer_name, expiresInMinutes: 5 });
}