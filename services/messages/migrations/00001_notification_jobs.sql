-- +goose Up
CREATE TABLE notification_jobs (
    event_id text PRIMARY KEY,
    order_id text NOT NULL,
    restaurant_id text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE notification_jobs;
