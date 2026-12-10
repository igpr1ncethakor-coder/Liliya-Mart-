import { dbRequest, json, readBody, hashOtp, requireAdmin } from "../_utils.js";

export async function onRequestOptions() { return new Response(null, { status: 204 }); }

export async function onRequestPost({ request, env }) {
  const auth = await requireAdmin(request, env);
  if (auth.error) return auth.error;

  const { requestId, otp } = await readBody(request);
  if (!requestId || !/^\d{6}$/.test(String(otp || "")))
    return json({ error: "Enter a valid six-digit OTP." }, 400);

  try {
    const rows = await dbRequest(env, "/rest/v1/otp_requests?select=id,status,expires_at&id=eq." +
      encodeURIComponent(requestId) + "&limit=1");
    const row = rows?.[0];
    if (!row) return json({ error: "OTP request not found." }, 404);
    if (row.status !== "pending" || new Date(row.expires_at).getTime() < Date.now())
      return json({ error: "This request has expired or was already handled." }, 400);

    const otpHash = await hashOtp(otp, env.OTP_PEPPER);
    await dbRequest(env, "/rest/v1/otp_requests?id=eq." + encodeURIComponent(requestId), {
      method: "PATCH",
      body: JSON.stringify({
        otp_hash: otpHash, status: "code_ready",
        expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(), attempts: 0
      })
    });
    const full = await dbRequest(env, "/rest/v1/otp_requests?select=phone,customer_name&id=eq." +
      encodeURIComponent(requestId) + "&limit=1");
    return json({ phone: full[0].phone, name: full[0].customer_name, expiresInMinutes: 5 });
  } catch (error) {
    return json({ error: error.message || "Could not save the OTP." }, 500);
  }
}
