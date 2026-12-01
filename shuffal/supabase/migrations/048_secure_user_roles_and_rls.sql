ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS profile_image_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS admission_year INTEGER,
  ADD COLUMN IF NOT EXISTS phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  existing_policy RECORD;
BEGIN
  FOR existing_policy IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'users'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.users', existing_policy.policyname);
  END LOOP;
END;
$$;

REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id,
  cse_id,
  name,
  email,
  year,
  role,
  department,
  created_at,
  profile_image_url,
  admission_year,
  phone,
  bio,
  is_verified
) ON TABLE public.users TO anon, authenticated;
GRANT ALL ON TABLE public.users TO service_role;

CREATE POLICY users_read_safe_fields
ON public.users
FOR SELECT
TO anon, authenticated
USING (true);

CREATE TABLE IF NOT EXISTS public.user_role_assignments (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_role_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_role_assignments FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.user_role_assignments TO service_role;

INSERT INTO public.user_role_assignments (user_id, role)
SELECT id, 'admin'
FROM public.users
WHERE id = '70cb33d8-74ec-4bd7-be8c-3230accb9c5b'
  AND cse_id = 'iertcse'
  AND email = 'admin@csesociety.com'
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.role IS DISTINCT FROM 'member'
        OR NEW.is_verified IS DISTINCT FROM FALSE THEN
        RAISE EXCEPTION 'Only privileged server actions may assign roles or verify users';
      END IF;
    ELSIF NEW.role IS DISTINCT FROM OLD.role
      OR NEW.is_verified IS DISTINCT FROM OLD.is_verified THEN
      RAISE EXCEPTION 'Only privileged server actions may change roles or verification status';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_user_privilege_escalation ON public.users;
CREATE TRIGGER trg_prevent_user_privilege_escalation
BEFORE INSERT OR UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.prevent_user_privilege_escalation();
