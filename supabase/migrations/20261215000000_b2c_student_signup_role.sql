-- Prayas Prep: Allow B2C self-registered students to receive STUDENT role & student_profiles
-- while preserving strict B2B school activation checks.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_student_role_id uuid;
    v_student_id text;
BEGIN
    -- Every authenticated account receives a general profile.
    INSERT INTO public.profiles (
        id,
        full_name,
        avatar_url
    )
    VALUES (
        NEW.id,
        NEW.raw_user_meta_data ->> 'full_name',
        NEW.raw_user_meta_data ->> 'avatar_url'
    )
    ON CONFLICT (id) DO NOTHING;

    -- B2B School Student activation path (unchanged)
    IF NEW.raw_app_meta_data ->> 'provisioning_source' = 'student_activation' THEN
        v_student_id := NEW.raw_app_meta_data ->> 'student_id';

        IF v_student_id IS NULL OR NOT EXISTS (
            SELECT 1
            FROM public.school_students AS s
            WHERE s.id::text = v_student_id
              AND s.status = 'ACTIVE'
              AND s.linked_user_id IS NULL
        ) THEN
            RAISE EXCEPTION 'Invalid or unavailable student provisioning record.';
        END IF;

        SELECT id INTO v_student_role_id FROM public.roles WHERE name = 'STUDENT';
        IF v_student_role_id IS NULL THEN
            RAISE EXCEPTION 'STUDENT role does not exist.';
        END IF;

        INSERT INTO public.student_profiles (user_id)
        VALUES (NEW.id)
        ON CONFLICT (user_id) DO NOTHING;

        INSERT INTO public.user_roles (user_id, role_id)
        VALUES (NEW.id, v_student_role_id)
        ON CONFLICT DO NOTHING;

    -- B2C Individual Student self-signup path
    ELSIF COALESCE(NEW.raw_user_meta_data ->> 'signup_channel', '') = 'B2C_STUDENT' THEN
        SELECT id INTO v_student_role_id FROM public.roles WHERE name = 'STUDENT';
        IF v_student_role_id IS NOT NULL THEN
            INSERT INTO public.student_profiles (user_id)
            VALUES (NEW.id)
            ON CONFLICT (user_id) DO NOTHING;

            INSERT INTO public.user_roles (user_id, role_id)
            VALUES (NEW.id, v_student_role_id)
            ON CONFLICT DO NOTHING;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- Backfill any existing self-registered B2C accounts that were created without a role
DO $$
DECLARE
    v_student_role_id uuid;
BEGIN
    SELECT id INTO v_student_role_id FROM public.roles WHERE name = 'STUDENT';
    IF v_student_role_id IS NOT NULL THEN
        INSERT INTO public.profiles (id, full_name, avatar_url)
        SELECT
            u.id,
            u.raw_user_meta_data ->> 'full_name',
            u.raw_user_meta_data ->> 'avatar_url'
        FROM auth.users u
        WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.student_profiles (user_id)
        SELECT u.id
        FROM auth.users u
        WHERE NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id)
          AND NOT EXISTS (SELECT 1 FROM public.school_memberships sm WHERE sm.user_id = u.id)
          AND NOT EXISTS (SELECT 1 FROM public.school_students ss WHERE ss.linked_user_id = u.id)
          AND COALESCE(u.email, '') NOT LIKE '%@students.prayasprep.invalid'
          AND NOT EXISTS (SELECT 1 FROM public.student_profiles sp WHERE sp.user_id = u.id)
        ON CONFLICT (user_id) DO NOTHING;

        INSERT INTO public.user_roles (user_id, role_id)
        SELECT u.id, v_student_role_id
        FROM auth.users u
        WHERE NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id)
          AND NOT EXISTS (SELECT 1 FROM public.school_memberships sm WHERE sm.user_id = u.id)
          AND NOT EXISTS (SELECT 1 FROM public.school_students ss WHERE ss.linked_user_id = u.id)
          AND COALESCE(u.email, '') NOT LIKE '%@students.prayasprep.invalid'
        ON CONFLICT DO NOTHING;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
