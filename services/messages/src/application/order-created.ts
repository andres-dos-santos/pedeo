export type NotificationJob = { eventId: string; orderId: string; restaurantId: string }
export type Enqueue = (job: NotificationJob) => Promise<void>

export async function processOrder(
  job: NotificationJob,
  enqueue: Enqueue,
  wait: (ms: number) => Promise<void>
): Promise<'saved' | 'exhausted'> {
  for (const delay of [0, 1000, 2000, 4000]) {
    if (delay) await wait(delay)
    try {
      await enqueue(job)
      return 'saved'
    } catch {
      // A failed write, including an ambiguous commit, is safe to retry by event ID.
    }
  }
  return 'exhausted'
}
