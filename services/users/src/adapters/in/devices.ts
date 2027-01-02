import type { FastifyInstance } from 'fastify'
import {
  DeviceConflict,
  type DeviceRegistration,
  InvalidDeviceRegistration,
  InvalidSession,
  type RegisterDevice
} from '../../application/register-device.ts'
import { envelope, errorResponse, failure, metadata, nullObject, success } from './http-response.ts'

const profileText = { type: 'string', maxLength: 255, nullable: true }
const fields = {
  installationId: { type: 'string', format: 'uuid' },
  platform: { type: 'string', enum: ['android', 'ios'] },
  brand: profileText,
  model: profileText,
  osVersion: profileText,
  appVersion: profileText,
  notificationPermission: { type: 'string', enum: ['granted', 'denied'] },
  notificationToken: { type: 'string', minLength: 1, maxLength: 4096, nullable: true }
}

export function registerDevices(
  app: FastifyInstance,
  registration?: Pick<RegisterDevice, 'execute'>
) {
  app.put<{ Body: DeviceRegistration }>(
    '/devices',
    {
      bodyLimit: 16 * 1024,
      schema: {
        operationId: 'registerDevice',
        tags: ['Dispositivos'],
        summary: 'Registra ou atualiza o aparelho do usuário autenticado',
        description:
          'Repetir a chamada atualiza o mesmo cadastro. Informe a decisão do sistema e use token nulo em caso de recusa ou enquanto o Firebase prepara o token.',
        security: [{ bearerAuth: [] }],
        body: {
          type: 'object',
          additionalProperties: false,
          required: Object.keys(fields),
          properties: fields,
          examples: [
            {
              installationId: '11111111-1111-4111-8111-111111111111',
              platform: 'android',
              brand: 'Google',
              model: 'Pixel',
              osVersion: '16',
              appVersion: '1.0.0',
              notificationPermission: 'denied',
              notificationToken: null
            }
          ]
        },
        response: {
          200: {
            ...envelope,
            description: 'Aparelho registrado.',
            properties: {
              metadata,
              error: nullObject,
              data: {
                type: 'object',
                additionalProperties: false,
                required: ['registered'],
                properties: { registered: { type: 'boolean', enum: [true] } }
              }
            },
            example: success({ registered: true })
          },
          400: errorResponse('invalid_request', 'Invalid request.'),
          401: errorResponse('invalid_session', 'Invalid or expired session.'),
          409: errorResponse('device_conflict', 'Device already registered to another account.'),
          413: errorResponse('invalid_request', 'Invalid request.'),
          415: errorResponse('invalid_request', 'Invalid request.'),
          500: errorResponse('internal_error', 'Internal server error.'),
          503: errorResponse('authentication_unavailable', 'Authentication unavailable.')
        }
      }
    },
    async (request, reply) => {
      const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '')?.[1]
      if (!token)
        return reply.code(401).send(failure('invalid_session', 'Invalid or expired session.'))
      if (!registration)
        return reply
          .code(503)
          .send(failure('authentication_unavailable', 'Authentication unavailable.'))
      try {
        await registration.execute(token, request.body)
        return success({ registered: true })
      } catch (error) {
        if (error instanceof InvalidSession)
          return reply.code(401).send(failure('invalid_session', 'Invalid or expired session.'))
        if (error instanceof InvalidDeviceRegistration)
          return reply.code(400).send(failure('invalid_request', 'Invalid request.'))
        if (error instanceof DeviceConflict)
          return reply
            .code(409)
            .send(failure('device_conflict', 'Device already registered to another account.'))
        throw error
      }
    }
  )
}
