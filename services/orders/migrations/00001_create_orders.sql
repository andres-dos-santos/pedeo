-- +goose Up
CREATE TABLE public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id uuid NOT NULL,
    customer_id uuid,
    customer_name text NOT NULL CHECK (btrim(customer_name) <> ''),
    idempotency_key varchar(128) NOT NULL CHECK (btrim(idempotency_key) <> ''),
    status text NOT NULL DEFAULT 'received'
        CHECK (status IN ('received', 'accepted', 'preparing', 'ready', 'completed', 'rejected', 'cancelled')),
    items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) > 0),
    total_cents bigint NOT NULL CHECK (total_cents >= 0),
    notes text,
    paid_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (restaurant_id, idempotency_key)
);

CREATE INDEX orders_restaurant_status_created_idx
    ON public.orders (restaurant_id, status, created_at DESC, id DESC);

-- +goose StatementBegin
CREATE FUNCTION public.touch_order_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.touch_order_updated_at();

-- +goose Down
DROP TABLE public.orders;
DROP FUNCTION public.touch_order_updated_at();
