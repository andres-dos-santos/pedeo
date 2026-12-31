-- +goose Up
CREATE TABLE public.otp_email_jobs (
    event_id uuid PRIMARY KEY,
    challenge_id uuid NOT NULL UNIQUE,
    email varchar(254) NOT NULL,
    occurred_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL CHECK (expires_at > occurred_at),
    delivery jsonb NOT NULL CHECK (
        jsonb_typeof(delivery) = 'object'
        AND delivery ?& ARRAY['algorithm', 'iv', 'ciphertext', 'tag']
        AND (delivery - ARRAY['algorithm', 'iv', 'ciphertext', 'tag']) = '{}'::jsonb
        AND jsonb_typeof(delivery->'algorithm') = 'string'
        AND delivery->>'algorithm' = 'A256GCM'
        AND jsonb_typeof(delivery->'iv') = 'string'
        AND jsonb_typeof(delivery->'ciphertext') = 'string'
        AND jsonb_typeof(delivery->'tag') = 'string'
    ),
    created_at timestamptz NOT NULL DEFAULT now(),
    sent_at timestamptz,
    discarded_at timestamptz,
    CHECK (sent_at IS NULL OR discarded_at IS NULL)
);

CREATE INDEX otp_email_jobs_pending_idx ON public.otp_email_jobs (expires_at, event_id)
    WHERE sent_at IS NULL AND discarded_at IS NULL;

-- +goose Down
DROP TABLE public.otp_email_jobs;
