-- +goose Up
CREATE TABLE public.devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL UNIQUE REFERENCES public.users (id) ON DELETE CASCADE,
    installation_id uuid NOT NULL UNIQUE,
    notification_token text UNIQUE,
    platform text NOT NULL,
    brand text,
    model text,
    os_version text,
    app_version text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE public.devices;
