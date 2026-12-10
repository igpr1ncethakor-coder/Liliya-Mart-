import { createClient } from "@supabase/supabase-js";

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

export function getDb(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.OTP_PEPPER) return null;
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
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

export async function requireAdmin(request, env, db) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
  if (!token) return { error: json({ error: "Admin sign-in required." }, 401) };
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return { error: json({ error: "Admin session expired. Sign in again." }, 401) };
  const { data: profile, error: profileError } = await db.from("profiles")
    .select("is_admin").eq("id", data.user.id).maybeSingle();
  if (profileError || profile?.is_admin !== true) return { error: json({ error: "Admin access required." }, 403) };
  return { user: data.user };
}
