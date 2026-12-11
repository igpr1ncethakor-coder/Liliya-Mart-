import { dbRequest, json, readBody } from "../_utils.js";

export async function onRequestOptions() {
  return new Response(null, { status: 204 });
}

export async function onRequestPost({ request, env }) {
  const { name, phone } = await readBody(request);
  const cleanName = String(name || "").trim().slice(0, 100);
  const cleanPhone = String(phone || "").replace(/\D/g, "");
  if (cleanName.length < 2 || !/^\d{10}$/.test(cleanPhone))
    return json({ error: "Enter your name and a valid 10-digit mobile number." }, 400);

  try {
    const since = new Date(Date.now() - 60 * 1000).toISOString();
    const recent = await dbRequest(env, "/rest/v1/otp_requests?select=id&phone=eq." + encodeURIComponent(cleanPhone) +
      "&created_at=gte." + encodeURIComponent(since) + "&limit=1");
    if (recent?.length) return json({ error: "Please wait one minute before requesting another OTP." }, 429);

    const inserted = await dbRequest(env, "/rest/v1/otp_requests?select=id", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        customer_name: cleanName, phone: cleanPhone, status: "pending",
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString()
      })
    });
    if (!inserted?.[0]?.id) throw new Error("Could not create OTP request.");
    return json({ requestId: inserted[0].id, message: "Request sent to the store owner." });
  } catch (error) {
    return json({ error: error.message || "OTP service is not ready. Check the database setup." }, 500);
  }
}
