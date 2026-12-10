-- Liliya Mart manual WhatsApp OTP request storage
-- Run this once in Supabase SQL Editor.
create table if not exists public.otp_requests (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  status text not null default 'pending'
    check (status in ('pending','code_ready','verified','expired','locked')),
  otp_hash text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '10 minutes')
);

create index if not exists otp_requests_phone_created_idx
  on public.otp_requests (phone, created_at desc);

alter table public.otp_requests enable row level security;

-- No anon/authenticated policies: only Netlify Functions using the
-- server-side service-role key can read or modify OTP requests.
revoke all on public.otp_requests from anon, authenticated;
grant all on public.otp_requests to service_role;

-- Allow signed-in admins to view pending OTP requests in the dashboard.
grant select on public.otp_requests to authenticated;
drop policy if exists "Admins can view OTP requests" on public.otp_requests;
create policy "Admins can view OTP requests"
  on public.otp_requests
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.is_admin = true
    )
  );
