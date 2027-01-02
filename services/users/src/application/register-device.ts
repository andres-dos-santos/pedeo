import { InvalidSession, type SessionVerifier } from './session.ts'

export { InvalidSession } from './session.ts'

export type DeviceRegistration = {
  installationId: string
  platform: 'android' | 'ios'
  brand: string | null
  model: string | null
  osVersion: string | null
  appVersion: string | null
  notificationPermission: 'granted' | 'denied'
  notificationToken: string | null
}

export class DeviceConflict extends Error {}
export class InvalidDeviceRegistration extends Error {}

export interface DeviceStore {
  save(userId: string, device: DeviceRegistration): Promise<void>
}

export class RegisterDevice {
  private readonly sessions: SessionVerifier
  private readonly devices: DeviceStore

  constructor(sessions: SessionVerifier, devices: DeviceStore) {
    this.sessions = sessions
    this.devices = devices
  }

  async execute(token: string, device: DeviceRegistration) {
    const userId = await this.sessions.verify(token)
    if (!userId) throw new InvalidSession()
    if (device.notificationPermission === 'denied' && device.notificationToken !== null) {
      throw new InvalidDeviceRegistration()
    }

    await this.devices.save(userId, device)
  }
}
