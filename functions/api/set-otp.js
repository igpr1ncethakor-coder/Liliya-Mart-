import { getDb, json, readBody, hashOtp, requireAdmin } from "../_utils.js";

export async function onRequestOptions() { return new Response(null, { status: 204 }); }

export async function onRequestPost({ request, env }) {
  const db = getDb(env);
  if (!db) return json({ error: "Server setup is incomplete." }, 500);
  const auth = await requireAdmin(request, env, db);
  if (auth.error) return auth.error;

  const { requestId, otp } = await readBody(request);
  if (!requestId || !/^\\d{6}$/.test(String(otp || "")))
    return json({ error: "Enter a valid six-digit OTP." }, 400);
  const { data: row, error } = await db.from("otp_requests")
    .select("id,status,expires_at").eq("id", requestId).maybeSingle();
  if (error || !row) return json({ error: "OTP request not found." }, 404);
  if (row.status !== "pending" || new Date(row.expires_at).getTime() < Date.now())
    return json({ error: "This request has expired or was already handled." }, 400);

  const otpHash = await hashOtp(otp, env.OTP_PEPPER);
  const { error: updateError } = await db.from("otp_requests").update({
    otp_hash: otpHash, status: "code_ready",
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(), attempts: 0
  }).eq("id", requestId);
  if (updateError) return json({ error: "Could not save the OTP." }, 500);
  const { data: fullRequest } = await db.from("otp_requests")
    .select("phone,customer_name").eq("id", requestId).single();
  return json({ phone: fullRequest.phone, name: fullRequest.customer_name, expiresInMinutes: 5 });
}
