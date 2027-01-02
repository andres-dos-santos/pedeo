-- Dados locais de demonstração. Os IDs correspondem aos cardápios do aplicativo.
BEGIN;

WITH inserted_stores AS (
    INSERT INTO public.stores (
        id, created_by, name, street, street_number, neighborhood, city, state, postal_code
    ) VALUES
        ('764aae53-aaf1-439b-a204-958d7f868151', 'f4f806d1-2506-4e80-8e5d-fab39bc651aa',
         'Forno da Vila', 'Rua das Flores', '42', 'Centro', 'São Paulo', 'SP', '01001000'),
        ('253c65d1-98b9-4e17-a7eb-6ddcd401762d', 'f4f806d1-2506-4e80-8e5d-fab39bc651aa',
         'Chapa do Beco', 'Rua Harmonia', '125', 'Vila Madalena', 'São Paulo', 'SP', '05435000')
    ON CONFLICT (id) DO NOTHING
    RETURNING id
)
INSERT INTO public.store_delivery_fees (store_id, fee_cents)
SELECT id, 1500 FROM inserted_stores;

INSERT INTO public.product_groups (id, store_id, name, position) VALUES
    ('ed328648-7cfc-42a2-b121-5d75883a5ef1', '764aae53-aaf1-439b-a204-958d7f868151', 'Pizzas',       1),
    ('aae839e3-6885-4b43-af0d-a7bf1fd294f8', '764aae53-aaf1-439b-a204-958d7f868151', 'Porções',      2),
    ('531df45d-fba4-40a4-ab61-0ca9e12a8bc0', '764aae53-aaf1-439b-a204-958d7f868151', 'Bebidas',      3),
    ('9f69cfd9-7914-4dd7-ac7e-ea584eb7137e', '253c65d1-98b9-4e17-a7eb-6ddcd401762d', 'Hambúrgueres', 1),
    ('141b753b-d2c9-4204-97ad-415909af9d38', '253c65d1-98b9-4e17-a7eb-6ddcd401762d', 'Porções',      2),
    ('a597cdb4-dec6-4ad9-99d2-9c55af94fa20', '253c65d1-98b9-4e17-a7eb-6ddcd401762d', 'Bebidas',      3)
ON CONFLICT (id) DO NOTHING;

COMMIT;
