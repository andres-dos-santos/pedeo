import assert from 'node:assert/strict'
import test from 'node:test'
import { buildApp } from '../src/adapters/in/http.ts'
import { PedeoAccessTokenIssuer } from '../src/adapters/out/access-token.ts'
import {
  DeviceConflict,
  type DeviceRegistration,
  RegisterDevice
} from '../src/application/register-device.ts'

const device: DeviceRegistration = {
  installationId: '11111111-1111-4111-8111-111111111111',
  platform: 'ios',
  brand: 'Apple',
  model: 'iPhone',
  osVersion: '18',
  appVersion: '1.0',
  notificationPermission: 'granted',
  notificationToken: 'test-registration-token'
}
const userId = '22222222-2222-4222-8222-222222222222'

test('registers either permission for the bearer subject and rejects invalid credentials or consent', async (t) => {
  const tokens = new PedeoAccessTokenIssuer('test-device-registration-secret-32-bytes')
  const { accessToken } = await tokens.issue(userId)
  const writes: { id: string; data: DeviceRegistration }[] = []
  const registration = new RegisterDevice(tokens, {
    save: async (id, data) => {
      writes.push({ id, data })
    }
  })
  const app = await buildApp('development', false, undefined, undefined, undefined, registration)
  t.after(() => app.close())
  const put = (payload: DeviceRegistration, authorization = `Bearer ${accessToken}`) =>
    app.inject({ method: 'PUT', url: '/devices', headers: { authorization }, payload })

  const denied = { ...device, notificationPermission: 'denied', notificationToken: null } as const
  const pending = { ...device, notificationToken: null }
  for (const payload of [device, denied, pending]) {
    const result = await put(payload)
    assert.equal(result.statusCode, 200)
    assert.deepEqual(result.json(), { data: { registered: true }, metadata: {}, error: null })
  }
  for (const header of ['', 'Bearer not-a-session']) {
    assert.equal((await put(device, header)).statusCode, 401)
  }
  assert.equal((await put({ ...denied, notificationToken: 'unexpected' })).statusCode, 400)
  assert.equal((await put({ ...device, installationId: 'invalid' })).statusCode, 400)
  assert.deepEqual(
    writes,
    [device, denied, pending].map((data) => ({ id: userId, data }))
  )
  const spec = (await app.inject('/openapi.json')).json()
  assert.deepEqual(spec.paths['/devices'].put.security, [{ bearerAuth: [] }])
})

test('reports ownership conflicts without returning the other account or token', async (t) => {
  const registration = new RegisterDevice(
    { verify: async () => userId },
    {
      save: async () => {
        throw new DeviceConflict()
      }
    }
  )
  const app = await buildApp(undefined, false, undefined, undefined, undefined, registration)
  t.after(() => app.close())
  const result = await app.inject({
    method: 'PUT',
    url: '/devices',
    headers: { authorization: 'Bearer test' },
    payload: device
  })
  assert.equal(result.statusCode, 409)
  assert.deepEqual(result.json(), {
    data: null,
    metadata: {},
    error: { code: 'device_conflict', message: 'Device already registered to another account.' }
  })
})
