export type UserOutboxEvent = {
  id: string
  eventType: string
  occurredAt: Date
  expiresAt: Date | null
  payload: Record<string, unknown>
}

export type DeliveryOutcome = 'published' | 'discarded' | 'skipped'

export interface PendingUserOutbox {
  pendingIds(limit: number): Promise<string[]>
  withPending(
    id: string,
    deliver: (event: UserOutboxEvent) => Promise<void>
  ): Promise<DeliveryOutcome>
}

export interface UserEventPublisher {
  publish(event: UserOutboxEvent, signal: AbortSignal): Promise<void>
}

export class RelayUserOutbox {
  private readonly store: PendingUserOutbox
  private readonly publisher: UserEventPublisher

  constructor(store: PendingUserOutbox, publisher: UserEventPublisher) {
    this.store = store
    this.publisher = publisher
  }

  async poll(limit: number, signal: AbortSignal) {
    signal.throwIfAborted()
    const ids = await this.store.pendingIds(limit)
    const published: string[] = []
    const discarded: string[] = []

    for (const id of ids) {
      if (signal.aborted) break

      try {
        const delivered = await this.store.withPending(id, async (event) => {
          signal.throwIfAborted()
          await this.publisher.publish(event, signal)
        })

        if (delivered === 'published') published.push(id)
        if (delivered === 'discarded') discarded.push(id)
      } catch {
        // Retry in the next poll rather than starting many connections during an outage.
        // Do not log the exception or payload, which may contain personal data.
        return { published, discarded, failedId: id }
      }
    }

    return { published, discarded, failedId: null }
  }
}
