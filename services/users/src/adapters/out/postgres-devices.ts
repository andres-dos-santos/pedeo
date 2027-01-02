import type { Pool } from 'pg'
import {
  DeviceConflict,
  type DeviceRegistration,
  type DeviceStore,
  InvalidSession
} from '../../application/register-device.ts'

export class PostgresDevices implements DeviceStore {
  private readonly pool: Pick<Pool, 'query'>

  constructor(pool: Pick<Pool, 'query'>) {
    this.pool = pool
  }

  async save(userId: string, device: DeviceRegistration) {
    try {
      await this.pool.query(
        `INSERT INTO public.devices
           (user_id, installation_id, platform, brand, model, os_version, app_version,
            notification_permission, notification_token)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (user_id) DO UPDATE SET
           installation_id = EXCLUDED.installation_id, platform = EXCLUDED.platform,
           brand = EXCLUDED.brand, model = EXCLUDED.model, os_version = EXCLUDED.os_version,
           app_version = EXCLUDED.app_version, notification_permission = EXCLUDED.notification_permission,
           notification_token = CASE
             WHEN EXCLUDED.notification_permission = 'granted'
               AND devices.installation_id = EXCLUDED.installation_id
             THEN COALESCE(EXCLUDED.notification_token, devices.notification_token)
             ELSE EXCLUDED.notification_token
           END, updated_at = now()`,
        [
          userId,
          device.installationId,
          device.platform,
          device.brand,
          device.model,
          device.osVersion,
          device.appVersion,
          device.notificationPermission,
          device.notificationToken
        ]
      )
    } catch (error) {
      if (error instanceof Error && 'code' in error) {
        if (error.code === '23505') throw new DeviceConflict()
        if (error.code === '23503') throw new InvalidSession()
      }
      throw error
    }
  }
}
