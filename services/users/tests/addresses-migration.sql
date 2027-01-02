BEGIN;

DO $$
DECLARE
    first_user uuid;
    second_user uuid;
BEGIN
    INSERT INTO public.users (provider, provider_subject, email)
    VALUES ('email', 'addresses-a@example.invalid', 'addresses-a@example.invalid')
    RETURNING id INTO first_user;

    INSERT INTO public.users (provider, provider_subject, email)
    VALUES ('email', 'addresses-b@example.invalid', 'addresses-b@example.invalid')
    RETURNING id INTO second_user;

    INSERT INTO public.addresses (user_id, street, street_number, neighborhood, city, state, postal_code)
    VALUES
        (first_user, 'Rua A', '120A', 'Centro', 'São Paulo', 'SP', '01001000'),
        (first_user, 'Rua B', '45', 'Centro', 'São Paulo', 'SP', '01002000'),
        (second_user, 'Rua A', '120A', 'Centro', 'São Paulo', 'SP', '01001000');

    IF (SELECT count(*) FROM public.addresses WHERE user_id = first_user) <> 2 THEN
        RAISE EXCEPTION 'A user must be able to save two addresses';
    END IF;

    BEGIN
        UPDATE public.addresses SET user_id = gen_random_uuid() WHERE user_id = second_user;
        RAISE EXCEPTION 'An address was assigned to a missing user';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;

    BEGIN
        UPDATE public.addresses SET user_id = NULL WHERE user_id = second_user;
        RAISE EXCEPTION 'An address was saved without a user';
    EXCEPTION WHEN not_null_violation THEN NULL;
    END;

    BEGIN
        UPDATE public.addresses SET street = '  ' WHERE user_id = second_user;
        RAISE EXCEPTION 'An address was saved with a blank street';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    UPDATE public.addresses SET address_complement = 'Apto 2' WHERE user_id = second_user;
    IF NOT EXISTS (SELECT 1 FROM public.addresses WHERE user_id = second_user AND updated_at > created_at) THEN
        RAISE EXCEPTION 'Editing an address must refresh its timestamp';
    END IF;

    DELETE FROM public.users WHERE id = first_user;
    IF EXISTS (SELECT 1 FROM public.addresses WHERE user_id = first_user)
        OR NOT EXISTS (SELECT 1 FROM public.addresses WHERE user_id = second_user) THEN
        RAISE EXCEPTION 'Deleting a user must remove only their addresses';
    END IF;
END $$;

ROLLBACK;
