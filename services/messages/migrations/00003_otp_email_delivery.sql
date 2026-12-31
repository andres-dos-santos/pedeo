-- +goose Up
ALTER TABLE public.otp_email_jobs
    ADD COLUMN attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    ADD COLUMN next_attempt_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN resend_message_id uuid CHECK (resend_message_id IS NULL OR sent_at IS NOT NULL),
    ADD COLUMN discard_reason text CHECK (
        discard_reason IS NULL OR (
            discarded_at IS NOT NULL AND discard_reason IN ('expired', 'invalid_delivery', 'provider_rejected')
        )
    );

CREATE INDEX otp_email_jobs_due_idx ON public.otp_email_jobs (next_attempt_at, expires_at, event_id)
    WHERE sent_at IS NULL AND discarded_at IS NULL;

-- +goose Down
DROP INDEX public.otp_email_jobs_due_idx;
ALTER TABLE public.otp_email_jobs
    DROP COLUMN discard_reason,
    DROP COLUMN resend_message_id,
    DROP COLUMN next_attempt_at,
    DROP COLUMN attempt_count;
