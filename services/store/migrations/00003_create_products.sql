-- +goose Up
CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id uuid NOT NULL REFERENCES public.product_groups (id) ON DELETE CASCADE,
    name text NOT NULL CHECK (btrim(name) <> '' AND char_length(name) <= 160),
    description text NOT NULL DEFAULT '',
    price_cents integer NOT NULL CHECK (price_cents BETWEEN 0 AND 100000000)
);

CREATE INDEX products_group_id_idx ON public.products (group_id);

-- +goose Down
DROP TABLE public.products;
