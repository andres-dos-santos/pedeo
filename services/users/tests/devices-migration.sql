BEGIN;

DO $$
DECLARE
    first_user uuid;
    second_user uuid;
    installation uuid := gen_random_uuid();
BEGIN
    INSERT INTO public.users (provider, provider_subject, email)
    VALUES ('email', 'a@example.invalid', 'a@example.invalid') RETURNING id INTO first_user;
    INSERT INTO public.users (provider, provider_subject, email)
    VALUES ('email', 'b@example.invalid', 'b@example.invalid') RETURNING id INTO second_user;

    INSERT INTO public.devices (user_id, installation_id, platform, brand, model, os_version, app_version)
    VALUES (first_user, installation, 'android', 'Google', 'Pixel', '16', '1.0.0');

    BEGIN
        INSERT INTO public.devices (user_id, installation_id, platform)
        VALUES (first_user, gen_random_uuid(), 'ios');
        RAISE EXCEPTION 'A user registered two devices';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;

    BEGIN
        INSERT INTO public.devices (user_id, installation_id, platform)
        VALUES (second_user, installation, 'android');
        RAISE EXCEPTION 'Two users registered the same installation';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;

    BEGIN
        INSERT INTO public.devices (user_id, installation_id, platform)
        VALUES (gen_random_uuid(), gen_random_uuid(), 'ios');
        RAISE EXCEPTION 'A device was registered for a missing user';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;

    INSERT INTO public.devices (user_id, installation_id, platform)
    VALUES (second_user, gen_random_uuid(), 'ios');
    UPDATE public.devices SET notification_token = 'test-token' WHERE user_id = first_user;
    BEGIN
        UPDATE public.devices SET notification_token = 'test-token' WHERE user_id = second_user;
        RAISE EXCEPTION 'Two devices registered the same notification token';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;

    DELETE FROM public.users WHERE id = first_user;
    IF EXISTS (SELECT 1 FROM public.devices WHERE user_id = first_user)
        OR NOT EXISTS (SELECT 1 FROM public.devices WHERE user_id = second_user) THEN
        RAISE EXCEPTION 'Deleting a user must remove only their device';
    END IF;
END $$;

ROLLBACK;
