BEGIN;
DO $$
DECLARE
    job_id uuid := '11111111-1111-4111-8111-111111111111';
    envelope jsonb := '{"algorithm":"A256GCM","iv":"AQEBAQEBAQEBAQEB","ciphertext":"AgICAgIC","tag":"AwMDAwMDAwMDAwMDAwMDAw=="}';
BEGIN
    INSERT INTO public.otp_email_jobs (event_id, challenge_id, email, occurred_at, expires_at, delivery)
    VALUES (job_id, '22222222-2222-4222-8222-222222222222', 'otp@example.com', now(), now() + interval '5 minutes', envelope);
    IF NOT EXISTS (SELECT 1 FROM public.otp_email_jobs WHERE event_id = job_id AND attempt_count = 0 AND next_attempt_at IS NOT NULL AND resend_message_id IS NULL AND discard_reason IS NULL) THEN
        RAISE EXCEPTION 'incorrect default delivery state';
    END IF;
    BEGIN
        UPDATE public.otp_email_jobs SET attempt_count = -1 WHERE event_id = job_id;
        RAISE EXCEPTION 'negative attempts accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE public.otp_email_jobs SET resend_message_id = job_id WHERE event_id = job_id;
        RAISE EXCEPTION 'provider ID without acceptance timestamp';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE public.otp_email_jobs SET discard_reason = 'expired' WHERE event_id = job_id;
        RAISE EXCEPTION 'discard reason without discard timestamp';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE public.otp_email_jobs SET discarded_at = now(), discard_reason = 'unknown' WHERE event_id = job_id;
        RAISE EXCEPTION 'unknown discard reason accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    UPDATE public.otp_email_jobs SET sent_at = now(), resend_message_id = job_id, attempt_count = 1 WHERE event_id = job_id;
    IF NOT EXISTS (SELECT 1 FROM public.otp_email_jobs WHERE event_id = job_id AND sent_at IS NOT NULL AND resend_message_id = job_id AND discarded_at IS NULL AND attempt_count = 1) THEN
        RAISE EXCEPTION 'acceptance not recorded';
    END IF;
END;
$$;
ROLLBACK;
