BEGIN;

DO $$
DECLARE
    first_id uuid;
    second_id uuid;
    other_id uuid;
BEGIN
    INSERT INTO users (provider, provider_subject, email, name)
    VALUES ('google', 'test-subject', 'original@example.com', 'Original')
    RETURNING id INTO first_id;

    INSERT INTO users (provider, provider_subject, email, name, image_url)
    VALUES ('google', 'test-subject', 'new@example.com', 'Updated', 'https://example.com/avatar.jpg')
    ON CONFLICT (provider, provider_subject) DO UPDATE
    SET email = EXCLUDED.email, name = EXCLUDED.name, image_url = EXCLUDED.image_url, updated_at = now()
    RETURNING id INTO second_id;

    IF first_id <> second_id THEN
        RAISE EXCEPTION 'Repeated Google login generated a different user';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM users WHERE id = first_id AND email = 'new@example.com'
            AND name = 'Updated' AND image_url = 'https://example.com/avatar.jpg'
    ) THEN
        RAISE EXCEPTION 'Updated Google profile was not persisted';
    END IF;

    INSERT INTO users (provider, provider_subject, email)
    VALUES ('google', 'different-subject', 'new@example.com')
    RETURNING id INTO other_id;

    IF other_id = first_id THEN
        RAISE EXCEPTION 'Distinct Google identities were linked by email';
    END IF;

    BEGIN
        INSERT INTO users (provider, provider_subject, email) VALUES ('google', 'test-subject', 'duplicate@example.com');
        RAISE EXCEPTION 'Duplicate Google subject was accepted';
    EXCEPTION WHEN unique_violation THEN
        NULL;
    END;

    INSERT INTO users (provider, provider_subject, email) VALUES ('ios', 'test-subject', 'new@example.com');
END $$;

ROLLBACK;
