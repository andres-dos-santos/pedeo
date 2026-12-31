BEGIN;

DO $$
DECLARE
    first_id uuid;
    second_id uuid;
BEGIN
    INSERT INTO public.user_outbox (event_type, payload)
    VALUES ('otp.requested.v1', '{"email":"user@example.com"}')
    RETURNING id INTO first_id;

    INSERT INTO public.user_outbox (event_type, payload)
    VALUES ('otp.requested.v1', '{"email":"user@example.com"}')
    RETURNING id INTO second_id;

    IF first_id = second_id THEN
        RAISE EXCEPTION 'Separate OTP requests share an event ID';
    END IF;

    IF (SELECT count(*) FROM public.user_outbox
        WHERE id IN (first_id, second_id)
          AND event_type = 'otp.requested.v1'
          AND payload = '{"email":"user@example.com"}'::jsonb
          AND occurred_at IS NOT NULL
          AND published_at IS NULL) <> 2 THEN
        RAISE EXCEPTION 'OTP requests were not stored as separate pending events';
    END IF;

    IF to_regclass('public.user_outbox_pending_idx') IS NULL THEN
        RAISE EXCEPTION 'Pending outbox index is missing';
    END IF;

    BEGIN
        INSERT INTO public.user_outbox (event_type, payload)
        VALUES ('otp.requested.v1', '[]');
        RAISE EXCEPTION 'Invalid non-object payload was accepted';
    EXCEPTION WHEN check_violation THEN
        NULL;
    END;
END $$;

ROLLBACK;
