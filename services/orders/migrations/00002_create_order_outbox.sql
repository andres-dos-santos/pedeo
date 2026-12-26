-- +goose Up
CREATE TABLE public.order_outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL REFERENCES public.orders (id),
    event_type text NOT NULL,
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    occurred_at timestamptz NOT NULL,
    published_at timestamptz,
    UNIQUE (order_id, event_type)
);

CREATE INDEX order_outbox_pending_idx
    ON public.order_outbox (occurred_at, id) WHERE published_at IS NULL;

-- +goose Down
DROP TABLE public.order_outbox;
