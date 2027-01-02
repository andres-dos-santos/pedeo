import swagger from '@fastify/swagger'
import swaggerUI from '@fastify/swagger-ui'
import Fastify from 'fastify'
import type { Stores } from '../../application/stores.ts'
import { InvalidMenuItem } from '../../domain/menu.ts'
import { InvalidStore } from '../../domain/store.ts'
import { failure, success, successResponse } from './http-response.ts'
import { registerStores, type VerifySession } from './stores.ts'

export async function buildApp(
  stores: Stores,
  verify?: VerifySession,
  environment?: string,
  logger = false
) {
  const app = Fastify({
    logger,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } }
  })
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send(failure('not_found', 'Route not found.'))
  )
  app.setErrorHandler((error, request, reply) => {
    const status =
      error instanceof InvalidStore || error instanceof InvalidMenuItem
        ? 400
        : (error as { statusCode?: number }).statusCode
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send(failure('invalid_request', 'Invalid request.'))
    }
    request.log.error({ err: error }, 'Store request failed')
    return reply.code(500).send(failure('internal_error', 'Internal server error.'))
  })

  if (environment === 'development') {
    await app.register(swagger, {
      openapi: {
        openapi: '3.0.3',
        info: {
          title: 'Pedeo Store',
          version: '0.1.0',
          description: 'Cadastro e consulta de lojas do Pedeo.'
        },
        servers: [{ url: '/', description: 'Instância atual' }],
        components: {
          securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } }
        }
      }
    })
    await app.register(swaggerUI, { routePrefix: '/docs', uiConfig: { validatorUrl: null } })
    app.get('/openapi.json', { schema: { hide: true } }, async () => app.swagger())
  }

  const health = { service: 'store', status: 'ok' }
  app.get(
    '/health',
    {
      schema: {
        operationId: 'getStoreHealth',
        tags: ['Operação'],
        summary: 'Verifica se o processo HTTP responde',
        security: [],
        response: {
          200: successResponse(
            'Processo em execução.',
            {
              type: 'object',
              additionalProperties: false,
              required: ['service', 'status'],
              properties: {
                service: { type: 'string', enum: ['store'] },
                status: { type: 'string', enum: ['ok'] }
              }
            },
            health
          )
        }
      }
    },
    async () => success(health)
  )

  registerStores(app, stores, verify)
  return app
}
