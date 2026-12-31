export type UserOutboxEvent = {
  id: string
  eventType: string
  occurredAt: Date
  payload: Record<string, unknown>
}

export interface PendingUserOutbox {
  pendingIds(limit: number): Promise<string[]>
  withPending(id: string, deliver: (event: UserOutboxEvent) => Promise<void>): Promise<boolean>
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

    for (const id of ids) {
      if (signal.aborted) break

      try {
        const delivered = await this.store.withPending(id, async (event) => {
          signal.throwIfAborted()
          await this.publisher.publish(event, signal)
        })

        if (delivered) published.push(id)
      } catch {
        // Retry in the next poll rather than starting many connections during an outage.
        // Do not log the exception or payload, which may contain personal data.
        return { published, failedId: id }
      }
    }

    return { published, failedId: null }
  }
}
