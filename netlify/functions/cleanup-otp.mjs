import { createClient } from "@supabase/supabase-js";

const headers = {
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

function reply(statusCode, body = {}) {
  return { statusCode, headers, body: JSON.stringify(body) };
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers };
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return reply(500, { error: "OTP cleanup is not configured." });
  }

  const token = String(event.headers.authorization || event.headers.Authorization || "")
    .replace(/^Bearer\\s+/i, "");
  if (!token) return reply(401, { error: "Admin sign-in required." });

  const admin = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  );

  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return reply(401, { error: "Admin session expired. Sign in again." });

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profileError || profile?.is_admin !== true) {
    return reply(403, { error: "Admin access required." });
  }

  const now = new Date().toISOString();
  const { error: expiredError, count: expiredCount } = await admin
    .from("otp_requests")
    .delete({ count: "exact" })
    .lt("expires_at", now);

  if (expiredError) return reply(500, { error: "Could not remove expired OTP requests." });

  const { error: verifiedError, count: verifiedCount } = await admin
    .from("otp_requests")
    .delete({ count: "exact" })
    .eq("status", "verified");

  if (verifiedError) return reply(500, { error: "Could not remove completed OTP requests." });

  return reply(200, {
    cleaned: true,
    expiredRemoved: expiredCount || 0,
    verifiedRemoved: verifiedCount || 0
  });
}
