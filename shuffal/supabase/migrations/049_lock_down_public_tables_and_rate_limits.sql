CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  rate_limit_key TEXT PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_expires_at
  ON public.api_rate_limits (expires_at);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.api_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_api_rate_limit(
  p_key TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS TABLE (allowed BOOLEAN, retry_after INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_count INTEGER;
  current_window_start TIMESTAMPTZ;
  v_now TIMESTAMPTZ := pg_catalog.clock_timestamp();
BEGIN
  IF p_key IS NULL OR pg_catalog.length(p_key) > 200
    OR p_limit < 1 OR p_window_seconds < 1 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'Invalid rate-limit parameters';
  END IF;

  INSERT INTO public.api_rate_limits AS existing (rate_limit_key, window_started_at, request_count, expires_at)
  VALUES (p_key, v_now, 1, v_now + pg_catalog.make_interval(secs => p_window_seconds))
  ON CONFLICT (rate_limit_key) DO UPDATE
  SET window_started_at = CASE
        WHEN existing.window_started_at
          + pg_catalog.make_interval(secs => p_window_seconds) <= v_now
        THEN v_now
        ELSE existing.window_started_at
      END,
      request_count = CASE
        WHEN existing.window_started_at
          + pg_catalog.make_interval(secs => p_window_seconds) <= v_now
        THEN 1
        ELSE existing.request_count + 1
      END,
      expires_at = CASE
        WHEN existing.window_started_at
          + pg_catalog.make_interval(secs => p_window_seconds) <= v_now
        THEN v_now + pg_catalog.make_interval(secs => p_window_seconds)
        ELSE existing.expires_at
      END
  RETURNING request_count, window_started_at
  INTO current_count, current_window_start;

  allowed := current_count <= p_limit;
  retry_after := GREATEST(
    1,
    pg_catalog.ceil(EXTRACT(
      epoch FROM current_window_start
        + pg_catalog.make_interval(secs => p_window_seconds)
        - pg_catalog.clock_timestamp()
    ))::INTEGER
  );
  RETURN NEXT;

  IF pg_catalog.random() < 0.01 THEN
    DELETE FROM public.api_rate_limits WHERE expires_at <= v_now;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_api_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;

DO $$
DECLARE
  relation RECORD;
  sequence_record RECORD;
  function_record RECORD;
  policy_record RECORD;
BEGIN
  FOR relation IN
    SELECT c.relname
    FROM pg_catalog.pg_class AS c
    JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_depend AS d
        JOIN pg_catalog.pg_extension AS e ON e.oid = d.refobjid
        WHERE d.classid = 'pg_catalog.pg_class'::regclass
          AND d.objid = c.oid
          AND d.refclassid = 'pg_catalog.pg_extension'::regclass
          AND d.deptype = 'e'
      )
  LOOP
    EXECUTE pg_catalog.format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', relation.relname);
    EXECUTE pg_catalog.format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', relation.relname);
    EXECUTE pg_catalog.format('GRANT ALL ON TABLE public.%I TO service_role', relation.relname);
    FOR policy_record IN
      SELECT policyname
      FROM pg_catalog.pg_policies
      WHERE schemaname = 'public'
        AND tablename = relation.relname
    LOOP
      EXECUTE pg_catalog.format('DROP POLICY %I ON public.%I', policy_record.policyname, relation.relname);
    END LOOP;
    EXECUTE pg_catalog.format(
      'CREATE POLICY app_browser_access_denied ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
      relation.relname
    );
  END LOOP;

  FOR sequence_record IN
    SELECT c.relname
    FROM pg_catalog.pg_class AS c
    JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'S'
      AND NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_depend AS d
        JOIN pg_catalog.pg_extension AS e ON e.oid = d.refobjid
        WHERE d.classid = 'pg_catalog.pg_class'::regclass
          AND d.objid = c.oid
          AND d.refclassid = 'pg_catalog.pg_extension'::regclass
          AND d.deptype = 'e'
      )
  LOOP
    EXECUTE pg_catalog.format('REVOKE ALL ON SEQUENCE public.%I FROM PUBLIC, anon, authenticated', sequence_record.relname);
    EXECUTE pg_catalog.format('GRANT ALL ON SEQUENCE public.%I TO service_role', sequence_record.relname);
  END LOOP;

  FOR relation IN
    SELECT c.relname
    FROM pg_catalog.pg_class AS c
    JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('v', 'm')
      AND NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_depend AS d
        JOIN pg_catalog.pg_extension AS e ON e.oid = d.refobjid
        WHERE d.classid = 'pg_catalog.pg_class'::regclass
          AND d.objid = c.oid
          AND d.refclassid = 'pg_catalog.pg_extension'::regclass
          AND d.deptype = 'e'
      )
  LOOP
    EXECUTE pg_catalog.format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', relation.relname);
    EXECUTE pg_catalog.format('GRANT SELECT ON TABLE public.%I TO service_role', relation.relname);
  END LOOP;

  FOR function_record IN
    SELECT p.oid::pg_catalog.regprocedure AS signature,
      CASE p.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END AS object_type
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind IN ('f', 'p')
      AND NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_depend AS d
        JOIN pg_catalog.pg_extension AS e ON e.oid = d.refobjid
        WHERE d.classid = 'pg_catalog.pg_proc'::regclass
          AND d.objid = p.oid
          AND d.refclassid = 'pg_catalog.pg_extension'::regclass
          AND d.deptype = 'e'
      )
  LOOP
    EXECUTE pg_catalog.format('REVOKE ALL ON %s %s FROM PUBLIC, anon, authenticated', function_record.object_type, function_record.signature);
    EXECUTE pg_catalog.format('GRANT EXECUTE ON %s %s TO service_role', function_record.object_type, function_record.signature);
  END LOOP;
END;
$$;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;
