import { getDb, json, readBody, hashOtp, safeEqual } from "../_utils.js";

export async function onRequestOptions() { return new Response(null, { status: 204 }); }

export async function onRequestPost({ request, env }) {
  const db = getDb(env);
  if (!db) return json({ error: "OTP service is not configured yet." }, 500);
  const { requestId, otp } = await readBody(request);
  if (!requestId || !/^\\d{6}$/.test(String(otp || "")))
    return json({ error: "Enter the six-digit OTP." }, 400);

  const { data: row, error } = await db.from("otp_requests")
    .select("id,otp_hash,status,expires_at,attempts").eq("id", requestId).maybeSingle();
  if (error || !row) return json({ error: "OTP request not found. Request a new code." }, 404);
  if (row.status !== "code_ready" || !row.otp_hash)
    return json({ error: "The store owner has not sent your OTP yet." }, 400);
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.from("otp_requests").update({ status: "expired" }).eq("id", requestId);
    return json({ error: "OTP expired. Request a new one." }, 400);
  }
  if (Number(row.attempts || 0) >= 5) {
    await db.from("otp_requests").update({ status: "locked" }).eq("id", requestId);
    return json({ error: "Too many incorrect attempts. Request a new OTP." }, 429);
  }

  const candidate = await hashOtp(otp, env.OTP_PEPPER);
  if (!safeEqual(candidate, row.otp_hash)) {
    const attempts = Number(row.attempts || 0) + 1;
    await db.from("otp_requests").update({ attempts, status: attempts >= 5 ? "locked" : "code_ready" }).eq("id", requestId);
    return json({ error: "Incorrect OTP. Check the code and try again." }, 400);
  }
  await db.from("otp_requests").update({ status: "verified", otp_hash: null }).eq("id", requestId);
  return json({ verified: true });
}
