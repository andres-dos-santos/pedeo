import swagger from '@fastify/swagger'
import swaggerUI from '@fastify/swagger-ui'
import Fastify from 'fastify'
import type { RegisterDevice } from '../../application/register-device.ts'
import type { RequestOtp } from '../../application/request-otp.ts'
import type { SaveAddress } from '../../application/save-address.ts'
import type { SignInWithGoogle } from '../../application/sign-in-with-google.ts'
import type { VerifyOtp } from '../../application/verify-otp.ts'
import { registerAddresses } from './addresses.ts'
import { registerDevices } from './devices.ts'
import { registerGoogleAuth } from './google-auth.ts'

import { failure, success } from './http-response.ts'
import { registerOtpAuth } from './otp-auth.ts'

export function docsEnabled(environment?: string) {
  return environment === 'development'
}

export async function buildApp(
  environment?: string,
  logger = false,
  signIn?: Pick<SignInWithGoogle, 'execute'>,
  requestOtp?: Pick<RequestOtp, 'execute'>,
  verifyOtp?: Pick<VerifyOtp, 'execute'>,
  deviceRegistration?: Pick<RegisterDevice, 'execute'>,
  saveAddress?: Pick<SaveAddress, 'execute'>
) {
  const app = Fastify({ logger })

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send(failure('not_found', 'Route not found.'))
  )
  app.setErrorHandler((error, _request, reply) => {
    const status =
      error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number'
        ? error.statusCode
        : 500
    if (status >= 400 && status < 500) {
      return reply.code(status).send(failure('invalid_request', 'Invalid request.'))
    }
    return reply.code(500).send(failure('internal_error', 'Internal server error.'))
  })

  if (docsEnabled(environment)) {
    await app.register(swagger, {
      openapi: {
        openapi: '3.0.3',
        info: {
          title: 'Pedeo Users',
          version: '0.2.0',
          description: 'API do serviço de usuários do Pedeo.'
        },
        servers: [{ url: '/', description: 'Instância atual' }],
        components: {
          securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } }
        }
      }
    })
    await app.register(swaggerUI, {
      routePrefix: '/docs',
      uiConfig: { validatorUrl: null }
    })
    app.get('/openapi.json', { schema: { hide: true } }, async () => app.swagger())
  }

  app.get(
    '/health',
    {
      schema: {
        operationId: 'getUsersHealth',
        tags: ['Operação'],
        summary: 'Verifica se o serviço de usuários responde',
        description:
          'Leitura pública sem parâmetros ou efeitos colaterais. Não verifica banco de dados nem filas.',
        security: [],
        response: {
          200: {
            description: 'O processo está respondendo a requisições HTTP.',
            type: 'object',
            additionalProperties: false,
            required: ['data', 'metadata', 'error'],
            properties: {
              metadata: {
                type: 'object',
                additionalProperties: false,
                description: 'Sem paginação nesta operação.'
              },
              error: { type: 'object', nullable: true, enum: [null] },
              data: {
                type: 'object',
                additionalProperties: false,
                required: ['service', 'status'],
                properties: {
                  service: {
                    type: 'string',
                    description: 'Identificador do serviço.',
                    enum: ['users']
                  },
                  status: { type: 'string', description: 'Estado do processo HTTP.', enum: ['ok'] }
                }
              }
            },
            example: success({ service: 'users', status: 'ok' })
          }
        }
      }
    },
    async () => success({ service: 'users', status: 'ok' })
  )

  registerGoogleAuth(app, signIn)
  registerOtpAuth(app, requestOtp, verifyOtp)
  registerDevices(app, deviceRegistration)
  registerAddresses(app, saveAddress)

  return app
}
