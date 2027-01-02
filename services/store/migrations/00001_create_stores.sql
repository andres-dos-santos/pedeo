-- +goose Up
CREATE TABLE public.stores (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by uuid NOT NULL,
    name text NOT NULL CHECK (btrim(name) <> ''),
    street text NOT NULL CHECK (btrim(street) <> ''),
    street_number text NOT NULL CHECK (btrim(street_number) <> ''),
    address_complement text,
    neighborhood text NOT NULL CHECK (btrim(neighborhood) <> ''),
    city text NOT NULL CHECK (btrim(city) <> ''),
    state text NOT NULL CHECK (state ~ '^[A-Z]{2}$'),
    postal_code text NOT NULL CHECK (postal_code ~ '^[0-9]{8}$'),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.store_delivery_fees (
    store_id uuid PRIMARY KEY REFERENCES public.stores (id) ON DELETE CASCADE,
    fee_cents integer NOT NULL CHECK (fee_cents >= 0)
);

-- +goose Down
DROP TABLE public.store_delivery_fees;
DROP TABLE public.stores;
