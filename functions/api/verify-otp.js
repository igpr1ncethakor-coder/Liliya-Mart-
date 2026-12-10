import { dbRequest, json, readBody, hashOtp, safeEqual } from "../_utils.js";

export async function onRequestOptions() { return new Response(null, { status: 204 }); }

export async function onRequestPost({ request, env }) {
  const { requestId, otp } = await readBody(request);
  if (!requestId || !/^\d{6}$/.test(String(otp || "")))
    return json({ error: "Enter the six-digit OTP." }, 400);

  try {
    const rows = await dbRequest(env, "/rest/v1/otp_requests?select=id,otp_hash,status,expires_at,attempts&id=eq." +
      encodeURIComponent(requestId) + "&limit=1");
    const row = rows?.[0];
    if (!row) return json({ error: "OTP request not found. Request a new code." }, 404);
    if (row.status !== "code_ready" || !row.otp_hash)
      return json({ error: "The store owner has not sent your OTP yet." }, 400);
    if (new Date(row.expires_at).getTime() < Date.now()) {
      await dbRequest(env, "/rest/v1/otp_requests?id=eq." + encodeURIComponent(requestId), {
        method: "PATCH", body: JSON.stringify({ status: "expired" })
      });
      return json({ error: "OTP expired. Request a new one." }, 400);
    }
    if (Number(row.attempts || 0) >= 5) {
      await dbRequest(env, "/rest/v1/otp_requests?id=eq." + encodeURIComponent(requestId), {
        method: "PATCH", body: JSON.stringify({ status: "locked" })
      });
      return json({ error: "Too many incorrect attempts. Request a new OTP." }, 429);
    }

    const candidate = await hashOtp(otp, env.OTP_PEPPER);
    if (!safeEqual(candidate, row.otp_hash)) {
      const attempts = Number(row.attempts || 0) + 1;
      await dbRequest(env, "/rest/v1/otp_requests?id=eq." + encodeURIComponent(requestId), {
        method: "PATCH",
        body: JSON.stringify({ attempts, status: attempts >= 5 ? "locked" : "code_ready" })
      });
      return json({ error: "Incorrect OTP. Check the code and try again." }, 400);
    }
    await dbRequest(env, "/rest/v1/otp_requests?id=eq." + encodeURIComponent(requestId), {
      method: "PATCH", body: JSON.stringify({ status: "verified", otp_hash: null })
    });
    return json({ verified: true });
  } catch (error) {
    return json({ error: error.message || "OTP verification failed." }, 500);
  }
}
