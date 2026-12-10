import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "node:crypto";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

function reply(statusCode, body) {
  return { statusCode, headers, body: JSON.stringify(body) };
}
function parseBody(event) {
  try { return JSON.parse(event.body || "{}"); } catch { return {}; }
}
function envReady() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.OTP_PEPPER &&
    (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY));
}
function customerEmail(phone) {
  return "customer-" + phone + "@accounts.liliyamart.com";
}
function customerPassword(phone) {
  return createHash("sha256")
    .update("liliya-customer-login:" + phone + ":" + process.env.OTP_PEPPER)
    .digest("hex");
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers };
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });
  if (!envReady()) return reply(500, { error: "Customer login service is not configured. Check the Supabase publishable/anon key and server environment variables." });

  const { requestId, otp } = parseBody(event);
  if (!requestId || !/^\d{6}$/.test(String(otp || "")))
    return reply(400, { error: "Enter the six-digit OTP." });

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const auth = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: row, error } = await admin.from("otp_requests")
    .select("id,phone,customer_name,otp_hash,status,expires_at,attempts")
    .eq("id", requestId).maybeSingle();
  if (error || !row) return reply(404, { error: "OTP request not found. Request a new code." });
  if (row.status !== "code_ready" || !row.otp_hash)
    return reply(400, { error: "The store owner has not sent your OTP yet." });
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await admin.from("otp_requests").update({ status: "expired" }).eq("id", requestId);
    return reply(400, { error: "OTP expired. Request a new one." });
  }
  if (Number(row.attempts || 0) >= 5) {
    await admin.from("otp_requests").update({ status: "locked" }).eq("id", requestId);
    return reply(429, { error: "Too many incorrect attempts. Request a new OTP." });
  }

  const candidate = createHash("sha256").update(String(otp) + process.env.OTP_PEPPER).digest("hex");
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(row.otp_hash, "hex");
  const valid = a.length === b.length && timingSafeEqual(a, b);
  if (!valid) {
    const attempts = Number(row.attempts || 0) + 1;
    await admin.from("otp_requests").update({ attempts, status: attempts >= 5 ? "locked" : "code_ready" }).eq("id", requestId);
    return reply(400, { error: "Incorrect OTP. Check the code and try again." });
  }

  const phone = String(row.phone || "").replace(/\D/g, "");
  if (!/^\d{10}$/.test(phone)) return reply(400, { error: "This OTP request has an invalid mobile number." });

  // Reuse the existing customer UUID when possible. Existing orders remain
  // attached to that UUID, so converting an anonymous account does not orphan them.
  const { data: existingProfile, error: profileError } = await admin.from("profiles")
    .select("id,is_admin").eq("phone", phone).limit(1).maybeSingle();
  if (profileError) return reply(500, { error: "Could not locate the existing customer account. No customer data was changed." });
  if (existingProfile?.is_admin) return reply(403, { error: "This number belongs to a store administrator. Use the admin sign-in." });

  const email = customerEmail(phone);
  const password = customerPassword(phone);
  let userId = existingProfile?.id || null;

  if (userId) {
    const { error: updateError } = await admin.auth.admin.updateUserById(userId, {
      email, email_confirm: true, password,
      user_metadata: { full_name: row.customer_name, phone }
    });
    if (updateError) return reply(500, { error: "Could not secure the existing customer account: " + updateError.message });
    await admin.from("profiles").update({ email, full_name: row.customer_name, phone }).eq("id", userId);
  } else {
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, email_confirm: true, password,
      user_metadata: { full_name: row.customer_name, phone }
    });
    if (createError) return reply(500, { error: "Could not create the customer account: " + createError.message });
    userId = created.user?.id;
    if (!userId) return reply(500, { error: "Customer account was created but its ID could not be read. Contact the store owner before retrying." });
    await admin.from("profiles").update({ email, full_name: row.customer_name, phone }).eq("id", userId);
  }

  // The verified phone OTP is the credential check. The server signs into the
  // same permanent Supabase account and returns only the short-lived session.
  const { data: signedIn, error: signInError } = await auth.auth.signInWithPassword({ email, password });
  if (signInError || !signedIn.session) {
    return reply(500, { error: "Your number was verified, but the customer session could not be created. Please retry verification." });
  }

  await admin.from("otp_requests").delete().eq("id", requestId);
  return reply(200, {
    verified: true,
    session: {
      access_token: signedIn.session.access_token,
      refresh_token: signedIn.session.refresh_token
    },
    customer: { id: userId, name: row.customer_name, phone }
  });
}
