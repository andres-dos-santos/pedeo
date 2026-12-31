import { setTimeout as delay } from 'node:timers/promises'
import type { RelayUserOutbox } from '../../application/relay-user-outbox.ts'

const pollIntervalMs = 1000
const batchSize = 10

export async function runOutboxWorker(
  relay: Pick<RelayUserOutbox, 'poll'>,
  signal: AbortSignal,
  logger: Pick<Console, 'info' | 'warn'> = console
) {
  logger.info('Polling user_outbox every 1000ms (up to 10 events per poll)')

  // One batch runs at a time. No overlapping interval callbacks.
  while (!signal.aborted) {
    try {
      const result = await relay.poll(batchSize, signal)
      for (const id of result.published) logger.info(`Outbox published event_id=${id}`)
      for (const id of result.discarded) logger.info(`Outbox discarded event_id=${id}`)
      if (result.failedId && !signal.aborted) {
        logger.warn(`Outbox delivery failed event_id=${result.failedId}; will retry`)
      }
    } catch {
      if (!signal.aborted) logger.warn('Outbox poll failed; will retry')
    }

    try {
      await delay(pollIntervalMs, undefined, { signal })
    } catch {
      if (signal.aborted) break
      throw new Error('Outbox polling delay failed')
    }
  }
}
