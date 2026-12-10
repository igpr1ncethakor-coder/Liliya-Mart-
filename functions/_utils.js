export const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers });
}

export async function readBody(request) {
  try { return await request.json(); } catch { return {}; }
}

function config(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.OTP_PEPPER) return null;
  return {
    url: env.SUPABASE_URL.replace(/\/$/, ""),
    key: env.SUPABASE_SERVICE_ROLE_KEY
  };
}

export async function dbRequest(env, path, options = {}) {
  const cfg = config(env);
  if (!cfg) throw new Error("Server setup is incomplete.");
  const response = await fetch(cfg.url + path, {
    ...options,
    headers: {
      apikey: cfg.key,
      Authorization: "Bearer " + cfg.key,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  if (!response.ok) throw new Error(data?.message || data?.error_description || data?.hint || "Database request failed.");
  return data;
}

export async function hashOtp(otp, pepper) {
  const bytes = new TextEncoder().encode(String(otp) + pepper);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function requireAdmin(request, env) {
  try {
    const token = (request.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
    if (!token) return { error: json({ error: "Admin sign-in required." }, 401) };
    const cfg = config(env);
    if (!cfg) return { error: json({ error: "Server setup is incomplete. Check Cloudflare environment variables." }, 500) };

    const userResponse = await fetch(cfg.url + "/auth/v1/user", {
      headers: { apikey: cfg.key, Authorization: "Bearer " + token }
    });
    const user = userResponse.ok ? await userResponse.json() : null;
    if (!user?.id) return { error: json({ error: "Admin session expired. Sign in again." }, 401) };

    const profiles = await dbRequest(env, "/rest/v1/profiles?select=is_admin&id=eq." + encodeURIComponent(user.id) + "&limit=1");
    if (!profiles?.[0]?.is_admin) return { error: json({ error: "Admin access required." }, 403) };
    return { user };
  } catch (error) {
    return { error: json({ error: error.message || "Admin verification failed." }, 500) };
  }
}
