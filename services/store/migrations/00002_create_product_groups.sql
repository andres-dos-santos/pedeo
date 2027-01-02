-- +goose Up
CREATE TABLE public.product_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id uuid NOT NULL REFERENCES public.stores (id) ON DELETE CASCADE,
    name text NOT NULL CHECK (btrim(name) <> ''),
    position integer NOT NULL CHECK (position >= 1)
);

CREATE INDEX product_groups_store_position_idx
    ON public.product_groups (store_id, position, id);

-- +goose Down
DROP TABLE public.product_groups;
