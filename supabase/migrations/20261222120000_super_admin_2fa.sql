-- Super Admin Second-Level Authentication (TOTP + Security PIN + Security Audit Logs) (Idempotent)

CREATE TABLE IF NOT EXISTS public.super_admin_security (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  totp_secret TEXT NULL,
  totp_enabled BOOLEAN NOT NULL DEFAULT false,
  security_pin_hash TEXT NULL,
  pin_enabled BOOLEAN NOT NULL DEFAULT false,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TIMESTAMPTZ NULL,
  last_verified_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_security_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  detail TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_security_logs_user_created
  ON public.admin_security_logs (user_id, created_at DESC);

ALTER TABLE public.super_admin_security ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_security_logs ENABLE ROW LEVEL SECURITY;

-- Restrict direct client access; all 2FA verification runs through backend service_role
REVOKE ALL ON public.super_admin_security FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_security_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.super_admin_security TO service_role;
GRANT ALL ON public.admin_security_logs TO service_role;
