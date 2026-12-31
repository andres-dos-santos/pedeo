-- +goose Up
CREATE TABLE public.otp_challenges (
    id uuid PRIMARY KEY,
    email varchar(254) NOT NULL,
    code_hash varchar(64) NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
    used_at timestamptz CHECK (used_at IS NULL OR (used_at >= created_at AND used_at < expires_at))
);

ALTER TABLE public.user_outbox
    ADD COLUMN expires_at timestamptz,
    ADD COLUMN discarded_at timestamptz,
    ADD COLUMN discard_reason text,
    ADD CONSTRAINT user_outbox_otp_expiry CHECK (event_type <> 'otp.requested.v2' OR expires_at IS NOT NULL),
    ADD CONSTRAINT user_outbox_discard_state CHECK (
        (discarded_at IS NULL AND discard_reason IS NULL)
        OR (discarded_at IS NOT NULL AND discard_reason IS NOT NULL AND published_at IS NULL)
    );

DROP INDEX public.user_outbox_pending_idx;
CREATE INDEX user_outbox_pending_idx
    ON public.user_outbox (occurred_at, id)
    WHERE published_at IS NULL AND discarded_at IS NULL;

-- +goose Down
-- +goose StatementBegin
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.otp_challenges)
        OR EXISTS (SELECT 1 FROM public.user_outbox WHERE event_type = 'otp.requested.v2' OR discarded_at IS NOT NULL) THEN
        RAISE EXCEPTION 'Cannot downgrade with OTP challenges or discarded events; archive them safely first';
    END IF;
END $$;
-- +goose StatementEnd

DROP INDEX public.user_outbox_pending_idx;

ALTER TABLE public.user_outbox
    DROP CONSTRAINT user_outbox_otp_expiry,
    DROP CONSTRAINT user_outbox_discard_state,
    DROP COLUMN expires_at,
    DROP COLUMN discarded_at,
    DROP COLUMN discard_reason;

CREATE INDEX user_outbox_pending_idx
    ON public.user_outbox (occurred_at, id) WHERE published_at IS NULL;

DROP TABLE public.otp_challenges;
