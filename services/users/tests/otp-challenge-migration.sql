BEGIN;

DO $$
DECLARE
    challenge_id uuid := gen_random_uuid();
    starts timestamptz := clock_timestamp();
    deadline timestamptz := starts + interval '5 minutes';
    event_id uuid;
BEGIN
    INSERT INTO public.otp_challenges (id, email, code_hash, created_at, expires_at)
    VALUES (challenge_id, 'test@example.com', repeat('a', 64), starts, deadline);

    IF NOT EXISTS (
        SELECT 1 FROM public.otp_challenges WHERE id = challenge_id
          AND attempts = 0 AND used_at IS NULL AND expires_at = deadline
    ) THEN
        RAISE EXCEPTION 'Challenge did not start as unused with zero attempts';
    END IF;

    BEGIN
        UPDATE public.otp_challenges SET attempts = 6 WHERE id = challenge_id;
        RAISE EXCEPTION 'Exceeded attempt limit';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    BEGIN
        UPDATE public.otp_challenges SET used_at = deadline WHERE id = challenge_id;
        RAISE EXCEPTION 'Expired challenge was marked used';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    BEGIN
        UPDATE public.otp_challenges SET code_hash = '123456' WHERE id = challenge_id;
        RAISE EXCEPTION 'Invalid digest was accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    INSERT INTO public.user_outbox (event_type, payload, occurred_at, expires_at)
    VALUES (
        'otp.requested.v2',
        jsonb_build_object('challenge_id', challenge_id, 'email', 'test@example.com'),
        starts,
        deadline
    )
    RETURNING id INTO event_id;

    BEGIN
        INSERT INTO public.user_outbox (event_type, payload)
        VALUES ('otp.requested.v2', '{}');
        RAISE EXCEPTION 'Version 2 event without expiry was accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    UPDATE public.user_outbox
    SET discarded_at = clock_timestamp(), discard_reason = 'expired'
    WHERE id = event_id;

    BEGIN
        UPDATE public.user_outbox SET published_at = clock_timestamp() WHERE id = event_id;
        RAISE EXCEPTION 'Discarded event was marked as published';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END $$;

ROLLBACK;
