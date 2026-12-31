BEGIN;
DO $$
DECLARE
    envelope jsonb := '{"algorithm":"A256GCM","iv":"AQEBAQEBAQEBAQEB","ciphertext":"AgICAgIC","tag":"AwMDAwMDAwMDAwMDAwMDAw=="}';
    original_event uuid := '11111111-1111-4111-8111-111111111111';
    original_challenge uuid := '22222222-2222-4222-8222-222222222222';
BEGIN
    INSERT INTO public.otp_email_jobs (event_id, challenge_id, email, occurred_at, expires_at, delivery)
    VALUES (original_event, original_challenge, 'otp@example.com', now(), now() + interval '5 minutes', envelope);
    INSERT INTO public.otp_email_jobs (event_id, challenge_id, email, occurred_at, expires_at, delivery)
    VALUES (original_event, '33333333-3333-4333-8333-333333333333', 'otp@example.com', now(), now() + interval '5 minutes', envelope),
           ('44444444-4444-4444-8444-444444444444', original_challenge, 'otp@example.com', now(), now() + interval '5 minutes', envelope)
    ON CONFLICT DO NOTHING;
    IF (SELECT count(*) FROM public.otp_email_jobs WHERE event_id = original_event OR challenge_id = original_challenge) <> 1 THEN
        RAISE EXCEPTION 'OTP event/challenge deduplication failed';
    END IF;
    INSERT INTO public.otp_email_jobs (event_id, challenge_id, email, occurred_at, expires_at, delivery)
    SELECT '55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666', 'otp@example.com', now() - interval '6 minutes', now() - interval '1 minute', envelope
    WHERE now() - interval '1 minute' > clock_timestamp()
    ON CONFLICT DO NOTHING;
    IF EXISTS (SELECT 1 FROM public.otp_email_jobs WHERE event_id = '55555555-5555-4555-8555-555555555555') THEN
        RAISE EXCEPTION 'expired OTP was queued';
    END IF;
    BEGIN
        UPDATE public.otp_email_jobs SET delivery = envelope || '{"code":"123456"}' WHERE event_id = original_event;
        RAISE EXCEPTION 'plaintext OTP accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE public.otp_email_jobs SET delivery = envelope || '{"algorithm":null}' WHERE event_id = original_event;
        RAISE EXCEPTION 'null algorithm accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE public.otp_email_jobs SET sent_at = now(), discarded_at = now() WHERE event_id = original_event;
        RAISE EXCEPTION 'conflicting delivery states accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END;
$$;
ROLLBACK;
