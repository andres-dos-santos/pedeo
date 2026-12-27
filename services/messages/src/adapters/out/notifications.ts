import type { Pool } from 'pg'
import type { Enqueue } from '../../application/order-created.ts'

export function notificationStore(pool: Pool): Enqueue {
  return async ({ eventId, orderId, restaurantId }) => {
    await pool.query(
      'INSERT INTO notification_jobs(event_id,order_id,restaurant_id) VALUES ($1,$2,$3) ON CONFLICT (event_id) DO NOTHING',
      [eventId, orderId, restaurantId]
    )
  }
}
