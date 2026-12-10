import { createClient } from "@supabase/supabase-js";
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
  if (!envReady()) return reply(500, { error: "Server setup is incomplete. Contact the store owner." });
  const { name, phone } = parseBody(event);
  const cleanName = String(name || "").trim().slice(0, 100);
  const cleanPhone = String(phone || "").replace(/\D/g, "");
  if (cleanName.length < 2 || !/^\d{10}$/.test(cleanPhone)) return reply(400, { error: "Enter your name and a valid 10-digit mobile number." });
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: blocked, error: blockedError } = await db.from('profiles')
    .select('id').eq('phone', cleanPhone).eq('is_banned', true).limit(1);
  if (blockedError) return reply(500, { error: "Customer status could not be checked. Please try again later." });
  if (blocked?.length) return reply(403, { error: "This mobile number is blocked from using Liliya Mart. Contact the store owner." });
  const since = new Date(Date.now() - 60 * 1000).toISOString();
  const { data: recent, error: recentError } = await db.from("otp_requests").select("id").eq("phone", cleanPhone).gte("created_at", since).limit(1);
  if (recentError) return reply(500, { error: "OTP service is not ready. The owner must finish the database setup." });
  if (recent?.length) return reply(429, { error: "Please wait one minute before requesting another OTP." });
  const { data, error } = await db.from("otp_requests").insert({
    customer_name: cleanName, phone: cleanPhone, status: "pending",
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString()
  }).select("id").single();
  if (error) return reply(500, { error: "Could not create OTP request. Please try again later." });
  return reply(200, { requestId: data.id, message: "Request sent to the store owner." });
}