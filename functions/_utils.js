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
    const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return { error: json({ error: "Admin sign-in required." }, 401) };
    const cfg = config(env);
    if (!cfg) return { error: json({ error: "Server setup is incomplete. Check Cloudflare environment variables." }, 500) };

    const userResponse = await fetch(cfg.url + "/auth/v1/user", {
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || cfg.key, Authorization: "Bearer " + token }
    });
    const userBody = await userResponse.text();
    let user = null;
    try { user = userBody ? JSON.parse(userBody) : null; } catch {}
    if (!userResponse.ok || !user?.id) {
      const detail = user?.msg || user?.message || user?.error_description || user?.error || ("HTTP " + userResponse.status);
      return { error: json({ error: "Supabase rejected the admin session: " + detail }, 401) };
    }

    // Read the admin profile with the signed-in user's token, not the
    // service-role database key. This respects the same RLS access as the app.
    const profileResponse = await fetch(cfg.url + "/rest/v1/profiles?select=is_admin&id=eq." +
      encodeURIComponent(user.id) + "&limit=1", {
        headers: {
          apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || cfg.key,
          Authorization: "Bearer " + token
        }
      });
    const profileBody = await profileResponse.text();
    let profiles = null;
    try { profiles = profileBody ? JSON.parse(profileBody) : null; } catch {}
    if (!profileResponse.ok) {
      const detail = profiles?.message || profiles?.hint || profiles?.error || ("HTTP " + profileResponse.status);
      return { error: json({ error: "Could not check admin permission in profiles: " + detail }, 403) };
    }
    if (!profiles?.[0]?.is_admin) return { error: json({ error: "This account is signed in but is not marked as an admin in profiles." }, 403) };
    return { user };
  } catch (error) {
    return { error: json({ error: error.message || "Admin verification failed." }, 500) };
  }
}
