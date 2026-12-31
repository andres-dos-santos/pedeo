import type { FastifyInstance } from 'fastify'
import {
  AuthenticationUnavailable,
  InvalidGoogleToken,
  type SignInWithGoogle
} from '../../application/sign-in-with-google.ts'

const envelope = {
  type: 'object',
  additionalProperties: false,
  required: ['data', 'metadata', 'error']
}
const metadata = { type: 'object', additionalProperties: false }
const nullObject = { type: 'object', nullable: true, enum: [null] }

function failure(code: string, message: string) {
  return { data: null, metadata: {}, error: { code, message } }
}

function errorResponse(code: string, message: string) {
  return {
    ...envelope,
    description: message,
    properties: {
      data: nullObject,
      metadata,
      error: {
        type: 'object',
        additionalProperties: false,
        required: ['code', 'message'],
        properties: {
          code: { type: 'string', enum: [code] },
          message: { type: 'string' }
        }
      }
    },
    example: failure(code, message)
  }
}

export function registerGoogleAuth(
  app: FastifyInstance,
  signIn?: Pick<SignInWithGoogle, 'execute'>
) {
  app.post<{ Body: { idToken: string } }>(
    '/auth/google',
    {
      bodyLimit: 16 * 1024,
      preValidation: async (request, reply) => {
        const body = request.body
        if (
          !body ||
          typeof body !== 'object' ||
          Array.isArray(body) ||
          Object.keys(body).length !== 1 ||
          typeof body.idToken !== 'string'
        ) {
          return reply.code(400).send(failure('invalid_request', 'Invalid request.'))
        }
      },
      onRequest: async (_request, reply) => {
        reply.header('Cache-Control', 'no-store')
      },
      schema: {
        operationId: 'signInWithGoogle',
        tags: ['Autenticação'],
        summary: 'Autentica com Google',
        description:
          'Valida o ID token do Google, cria ou atualiza o usuário pelo subject do Google e emite um access token Pedeo com validade de 15 minutos. Não vincula contas por e-mail.',
        security: [],
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['idToken'],
          properties: { idToken: { type: 'string', minLength: 1, maxLength: 8192 } },
          examples: [{ idToken: 'GOOGLE_ID_TOKEN' }]
        },
        response: {
          200: {
            ...envelope,
            description: 'Usuário autenticado.',
            properties: {
              metadata,
              error: nullObject,
              data: {
                type: 'object',
                additionalProperties: false,
                required: ['user', 'accessToken', 'tokenType', 'expiresIn'],
                properties: {
                  user: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['id', 'email', 'name'],
                    properties: {
                      id: { type: 'string', format: 'uuid' },
                      email: { type: 'string' },
                      name: { type: 'string', nullable: true }
                    }
                  },
                  accessToken: { type: 'string' },
                  tokenType: { type: 'string', enum: ['Bearer'] },
                  expiresIn: { type: 'integer', enum: [900], description: 'Segundos.' }
                }
              }
            },
            example: {
              data: {
                user: {
                  id: '00000000-0000-4000-8000-000000000001',
                  email: 'user@example.com',
                  name: 'Example'
                },
                accessToken: 'PEDEO_ACCESS_TOKEN',
                tokenType: 'Bearer',
                expiresIn: 900
              },
              metadata: {},
              error: null
            }
          },
          400: errorResponse('invalid_request', 'Invalid request.'),
          401: errorResponse('invalid_google_token', 'Invalid Google ID token.'),
          413: errorResponse('invalid_request', 'Invalid request.'),
          415: errorResponse('invalid_request', 'Invalid request.'),
          500: errorResponse('internal_error', 'Internal server error.'),
          503: errorResponse('authentication_unavailable', 'Authentication unavailable.')
        }
      }
    },
    async (request, reply) => {
      if (!signIn) {
        return reply
          .code(503)
          .send(failure('authentication_unavailable', 'Authentication unavailable.'))
      }

      try {
        const data = await signIn.execute(request.body.idToken)

        return reply.code(200).send({ data, metadata: {}, error: null })
      } catch (error) {
        if (error instanceof InvalidGoogleToken) {
          return reply.code(401).send(failure('invalid_google_token', 'Invalid Google ID token.'))
        }
        if (error instanceof AuthenticationUnavailable) {
          return reply
            .code(503)
            .send(failure('authentication_unavailable', 'Authentication unavailable.'))
        }

        throw error
      }
    }
  )
}
