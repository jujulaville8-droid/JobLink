-- Country list mirrors src/lib/geo-gate.ts; parity is checked by tests.
BEGIN;
ALTER TABLE public.seeker_profiles
  ADD COLUMN signup_country text CHECK (signup_country ~ '^[A-Z]{2}$'),
  ADD COLUMN geo_gate_paid_at timestamptz,
  ADD COLUMN geo_gate_payment_session_id text UNIQUE,
  ADD CONSTRAINT geo_gate_receipt_complete CHECK ((geo_gate_paid_at IS NULL) = (geo_gate_payment_session_id IS NULL));

-- No backfill: accounts already present are grandfathered. This private capture
-- survives delayed profile creation and prevents later sign-ins changing country.
CREATE TABLE public.geo_signup_captures (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  country text CHECK (country ~ '^[A-Z]{2}$'),
  captured boolean NOT NULL DEFAULT false
);
ALTER TABLE public.geo_signup_captures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.geo_signup_captures FROM anon, authenticated;
GRANT ALL ON public.geo_signup_captures TO service_role;
CREATE FUNCTION public.mark_geo_signup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.geo_signup_captures(user_id) VALUES (NEW.id);
  RETURN NEW;
END $$;
CREATE TRIGGER mark_geo_signup AFTER INSERT ON public.users
FOR EACH ROW EXECUTE FUNCTION public.mark_geo_signup();

CREATE FUNCTION public.capture_geo_signup_country(p_user_id uuid, p_country text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.geo_signup_captures SET country = p_country, captured = true
  WHERE user_id = p_user_id AND NOT captured;
  IF FOUND THEN
    UPDATE public.seeker_profiles SET signup_country = p_country WHERE user_id = p_user_id;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.capture_geo_signup_country(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_geo_signup_country(uuid,text) TO service_role;

CREATE FUNCTION public.guard_geo_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Country is always derived from the private server capture, never metadata.
    SELECT country INTO NEW.signup_country FROM public.geo_signup_captures WHERE user_id = NEW.user_id FOR UPDATE;
    IF coalesce(auth.role(), '') <> 'service_role' THEN
      NEW.geo_gate_paid_at := NULL;
      NEW.geo_gate_payment_session_id := NULL;
    END IF;
  ELSIF coalesce(auth.role(), '') <> 'service_role' AND
    (NEW.signup_country IS DISTINCT FROM OLD.signup_country OR
     NEW.geo_gate_paid_at IS DISTINCT FROM OLD.geo_gate_paid_at OR
     NEW.geo_gate_payment_session_id IS DISTINCT FROM OLD.geo_gate_payment_session_id OR
     NEW.user_id IS DISTINCT FROM OLD.user_id) THEN
    RAISE EXCEPTION 'Geographic gate fields are server managed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_geo_profile BEFORE INSERT OR UPDATE ON public.seeker_profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_geo_profile();

CREATE FUNCTION public.enforce_geo_application() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.seeker_profiles p WHERE p.id = NEW.seeker_id
      AND p.signup_country = ANY(ARRAY['PK','PH','IN','BD','NP','LK'])
        AND p.geo_gate_paid_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM public.seeker_verifications v WHERE v.seeker_id = p.id
          AND v.status = 'approved' AND v.verified_until >= (now() AT TIME ZONE 'America/Antigua')::date)
  ) THEN
    RAISE EXCEPTION 'GEO_GATE_PAYMENT_REQUIRED' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
-- A trigger also covers service-role screening RPCs, unlike an RLS-only check.
CREATE TRIGGER enforce_geo_application BEFORE INSERT OR UPDATE OF seeker_id ON public.applications
FOR EACH ROW EXECUTE FUNCTION public.enforce_geo_application();
COMMIT;
