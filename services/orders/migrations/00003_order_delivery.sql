-- +goose Up
ALTER TABLE public.orders ADD COLUMN delivery jsonb
    CHECK (jsonb_typeof(delivery) = 'object');

-- +goose Down
ALTER TABLE public.orders DROP COLUMN delivery;
