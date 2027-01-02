-- +goose Up
CREATE TABLE public.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider text NOT NULL,
    provider_subject text NOT NULL,
    email varchar(320) NOT NULL,
    name varchar(200),
    image_url text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_subject)
);

-- +goose Down
DROP TABLE public.users;
