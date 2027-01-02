-- +goose Up
CREATE TABLE public.addresses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    street text NOT NULL CHECK (btrim(street) <> ''),
    street_number text NOT NULL CHECK (btrim(street_number) <> ''),
    address_complement text,
    neighborhood text NOT NULL CHECK (btrim(neighborhood) <> ''),
    city text NOT NULL CHECK (btrim(city) <> ''),
    state text NOT NULL CHECK (btrim(state) <> ''),
    postal_code text NOT NULL CHECK (btrim(postal_code) <> ''),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX addresses_user_id_idx ON public.addresses (user_id);

-- +goose StatementBegin
CREATE FUNCTION public.touch_address_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER addresses_updated_at BEFORE UPDATE ON public.addresses
    FOR EACH ROW EXECUTE FUNCTION public.touch_address_updated_at();

-- +goose Down
DROP TABLE public.addresses;
DROP FUNCTION public.touch_address_updated_at();
