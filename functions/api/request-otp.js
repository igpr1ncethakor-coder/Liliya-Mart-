import { getDb, json, readBody } from "../_utils.js";

export async function onRequestOptions() {
  return new Response(null, { status: 204 });
}

export async function onRequestPost({ request, env }) {
  const db = getDb(env);
  if (!db) return json({ error: "Server setup is incomplete. Contact the store owner." }, 500);
  const { name, phone } = await readBody(request);
  const cleanName = String(name || "").trim().slice(0, 100);
  const cleanPhone = String(phone || "").replace(/\\D/g, "");
  if (cleanName.length < 2 || !/^\\d{10}$/.test(cleanPhone))
    return json({ error: "Enter your name and a valid 10-digit mobile number." }, 400);

  const since = new Date(Date.now() - 60 * 1000).toISOString();
  const { data: recent, error: recentError } = await db.from("otp_requests")
    .select("id").eq("phone", cleanPhone).gte("created_at", since).limit(1);
  if (recentError) return json({ error: "OTP service is not ready. The owner must finish the database setup." }, 500);
  if (recent?.length) return json({ error: "Please wait one minute before requesting another OTP." }, 429);

  const { data, error } = await db.from("otp_requests").insert({
    customer_name: cleanName, phone: cleanPhone, status: "pending",
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString()
  }).select("id").single();
  if (error) return json({ error: "Could not create OTP request. Please try again later." }, 500);
  return json({ requestId: data.id, message: "Request sent to the store owner." });
}
