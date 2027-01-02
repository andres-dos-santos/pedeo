-- +goose Up
ALTER TABLE public.devices
    ADD COLUMN notification_permission text
        CHECK (notification_permission IN ('granted', 'denied')),
    ADD CONSTRAINT devices_denied_without_token
        CHECK (notification_permission <> 'denied' OR notification_token IS NULL);

-- +goose Down
ALTER TABLE public.devices DROP COLUMN notification_permission;
