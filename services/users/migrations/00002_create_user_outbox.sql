-- +goose Up
CREATE TABLE public.user_outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type text NOT NULL,
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    occurred_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz
);

CREATE INDEX user_outbox_pending_idx
    ON public.user_outbox (occurred_at, id) WHERE published_at IS NULL;

-- +goose Down
DROP TABLE public.user_outbox;
