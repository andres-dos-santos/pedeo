import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acknowledgeOrder, queueOrders } from '../src/models/order-cart.ts';

const address = {
  street: 'Rua das Flores',
  streetNumber: '12',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'SP',
  postalCode: '01001-000',
};
const cafe = {
  id: 'cafe',
  name: 'Cafeteria',
  deliveryFeeCents: 1500,
  items: [
    { product: { id: 'coffee', name: 'Café', priceCents: 350 }, quantity: 2 },
  ],
};
const drafts = {
  carts: { cafe: { coffee: 2 }, bakery: { bread: 1 } },
  pending: [],
};

test('restores the confirmed snapshot and key while keeping the other draft editable', () => {
  const queued = queueOrders(drafts, [cafe], 'Ana', address, () => 'first-key');
  const restored = JSON.parse(JSON.stringify(queued));
  assert.deepEqual(restored.carts, { bakery: { bread: 1 } });
  assert.deepEqual(restored.pending, [
    {
      key: 'first-key',
      restaurantName: 'Cafeteria',
      body: {
        restaurant_id: 'cafe',
        customer_name: 'Ana',
        items: [{ name: 'Café', quantity: 2, unit_price_cents: 350 }],
        delivery: {
          street: 'Rua das Flores',
          street_number: '12',
          neighborhood: 'Centro',
          city: 'São Paulo',
          state: 'SP',
          postal_code: '01001000',
          fee_cents: 1500,
        },
      },
    },
  ]);
  const tappedTwice = queueOrders(restored, [cafe], 'Ana', address, () =>
    assert.fail('duplicate key'),
  );
  assert.deepEqual(tappedTwice, restored);
});

test('confirming an earlier order preserves later purchases, even from the same restaurant', () => {
  const first = queueOrders(drafts, [cafe], 'Ana', address, () => 'first');
  const next = queueOrders(
    { ...first, carts: drafts.carts },
    [cafe],
    'Ana',
    address,
    () => 'second',
  );
  const current = { ...next, carts: drafts.carts };
  const confirmed = acknowledgeOrder(current, 'first');
  assert.deepEqual(confirmed.carts, drafts.carts);
  assert.deepEqual(
    confirmed.pending.map((order) => order.key),
    ['second'],
  );
  assert.deepEqual(acknowledgeOrder(confirmed, 'first'), confirmed);
});
