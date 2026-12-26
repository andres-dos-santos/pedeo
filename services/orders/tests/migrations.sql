-- Run only in the disposable integration database.
BEGIN;
DO $$
DECLARE
    restaurant uuid := gen_random_uuid();
    saved public.orders%ROWTYPE;
BEGIN
    INSERT INTO public.orders (restaurant_id, customer_name, idempotency_key, items, total_cents)
    VALUES (restaurant, 'Ana', 'retry-1', '[{"name":"Cafe","quantity":1,"unit_price_cents":350}]', 350)
    RETURNING * INTO saved;

    IF saved.status <> 'received' OR saved.paid_at IS NOT NULL OR saved.total_cents <> 350 THEN
        RAISE EXCEPTION 'Unexpected pickup defaults';
    END IF;

    BEGIN
        INSERT INTO public.orders (restaurant_id, customer_name, idempotency_key, items, total_cents)
        VALUES (restaurant, 'Ana', 'retry-1', saved.items, 350);
        RAISE EXCEPTION 'Duplicate key accepted';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;

    INSERT INTO public.orders (restaurant_id, customer_name, idempotency_key, items, total_cents)
    VALUES (gen_random_uuid(), 'Ana', 'retry-1', saved.items, 350);

    BEGIN
        UPDATE public.orders SET total_cents = -1 WHERE id = saved.id;
        RAISE EXCEPTION 'Negative total accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE public.orders SET items = '[]' WHERE id = saved.id;
        RAISE EXCEPTION 'Empty order accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE public.orders SET status = 'unknown' WHERE id = saved.id;
        RAISE EXCEPTION 'Unknown status accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    UPDATE public.orders SET status = 'accepted' WHERE id = saved.id;
    IF NOT EXISTS (SELECT FROM public.orders WHERE id = saved.id AND status = 'accepted'
                   AND updated_at > saved.updated_at) THEN
        RAISE EXCEPTION 'Missing acceptance update';
    END IF;
END;
$$;
ROLLBACK;
