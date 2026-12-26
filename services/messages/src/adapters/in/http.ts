import swagger from '@fastify/swagger'
import swaggerUI from '@fastify/swagger-ui'
import Fastify from 'fastify'

export function docsEnabled(environment?: string) {
  return environment === 'development'
}

export async function buildApp(environment?: string, logger = false) {
  const app = Fastify({ logger })

  if (docsEnabled(environment)) {
    await app.register(swagger, {
      openapi: {
        openapi: '3.0.3',
        info: {
          title: 'Pedeo Messages',
          version: '0.1.0',
          description: 'API do serviço de mensagens do Pedeo.'
        },
        servers: [{ url: '/', description: 'Instância atual' }]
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
        operationId: 'getMessagesHealth',
        tags: ['Operação'],
        summary: 'Verifica se o serviço de mensagens responde',
        description:
          'Leitura pública sem parâmetros ou efeitos colaterais. Não verifica banco de dados nem filas.',
        security: [],
        response: {
          200: {
            description: 'O processo está respondendo a requisições HTTP.',
            type: 'object',
            additionalProperties: false,
            required: ['service', 'status'],
            properties: {
              service: {
                type: 'string',
                description: 'Identificador do serviço.',
                enum: ['messages']
              },
              status: { type: 'string', description: 'Estado do processo HTTP.', enum: ['ok'] }
            },
            example: { service: 'messages', status: 'ok' }
          }
        }
      }
    },
    async () => ({ service: 'messages', status: 'ok' })
  )

  return app
}
