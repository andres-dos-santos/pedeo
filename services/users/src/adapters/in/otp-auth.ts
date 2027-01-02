import type { FastifyInstance } from 'fastify'
import type { RequestOtp } from '../../application/request-otp.ts'
import type { VerifyOtp } from '../../application/verify-otp.ts'
import { InvalidOtpEmail } from '../../domain/otp-email.ts'
import { envelope, errorResponse, failure, metadata, nullObject, success } from './http-response.ts'
import { sessionResponse } from './session-response.ts'

const acceptedExample = {
  status: 'accepted',
  challengeId: '00000000-0000-4000-8000-000000000001',
  expiresAt: '2026-12-31T12:05:00.000Z'
}

export function registerOtpAuth(
  app: FastifyInstance,
  requestOtp?: Pick<RequestOtp, 'execute'>,
  verifyOtp?: Pick<VerifyOtp, 'execute'>
) {
  app.post<{ Body: { email: string } }>(
    '/auth/otp/request',
    {
      bodyLimit: 4096,
      onRequest: async (_request, reply) => {
        reply.header('Cache-Control', 'no-store')
      },
      preValidation: async (request, reply) => {
        const body = request.body
        if (
          !body ||
          typeof body !== 'object' ||
          Array.isArray(body) ||
          Object.keys(body).length !== 1 ||
          typeof body.email !== 'string'
        ) {
          return reply.code(400).send(failure('invalid_request', 'Invalid request.'))
        }
      },
      schema: {
        operationId: 'requestOtp',
        tags: ['Autenticação'],
        summary: 'Solicita autenticação por OTP',
        description:
          'Cria um desafio OTP válido por cinco minutos e um evento de entrega protegido na mesma transação. Aceita endereços ASCII independentemente da existência de uma conta. A confirmação não indica envio de e-mail nem autenticação. Novas solicitações criam desafios distintos.',
        security: [],
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['email'],
          properties: {
            email: {
              type: 'string',
              format: 'email',
              minLength: 3,
              maxLength: 254,
              description:
                'Endereço de e-mail sem espaços, caracteres internacionais ou local part entre aspas.'
            }
          },
          examples: [{ email: 'user@example.com' }]
        },
        response: {
          202: {
            ...envelope,
            description: 'Desafio e evento gravados atomicamente. Não confirma entrega.',
            properties: {
              metadata,
              error: nullObject,
              data: {
                type: 'object',
                additionalProperties: false,
                required: ['status', 'challengeId', 'expiresAt'],
                properties: {
                  status: { type: 'string', enum: ['accepted'] },
                  challengeId: { type: 'string', format: 'uuid' },
                  expiresAt: { type: 'string', format: 'date-time' }
                }
              }
            },
            example: success(acceptedExample)
          },
          400: errorResponse('invalid_request', 'Invalid request.'),
          413: errorResponse('invalid_request', 'Invalid request.'),
          415: errorResponse('invalid_request', 'Invalid request.'),
          500: errorResponse('internal_error', 'Internal server error.'),
          503: errorResponse('authentication_unavailable', 'Authentication unavailable.')
        }
      }
    },
    async (request, reply) => {
      if (!requestOtp) {
        return reply
          .code(503)
          .send(failure('authentication_unavailable', 'Authentication unavailable.'))
      }

      try {
        const result = await requestOtp.execute(request.body.email)

        return reply.code(202).send(success(result))
      } catch (error) {
        if (error instanceof InvalidOtpEmail) {
          return reply.code(400).send(failure('invalid_request', 'Invalid request.'))
        }

        throw error
      }
    }
  )

  app.post<{ Body: { challengeId: string; code: string } }>(
    '/auth/otp/verify',
    {
      bodyLimit: 4096,
      onRequest: async (_request, reply) => {
        reply.header('Cache-Control', 'no-store')
      },
      preValidation: async ({ body }, reply) => {
        if (
          !body ||
          typeof body.code !== 'string' ||
          typeof body.challengeId !== 'string' ||
          Object.keys(body).length !== 2
        ) {
          return reply.code(400).send(failure('invalid_request', 'Invalid request.'))
        }
      },
      schema: {
        operationId: 'verifyOtp',
        tags: ['Autenticação'],
        summary: 'Confirma o código recebido por e-mail',
        description:
          'O desafio expira em cinco minutos e admite cinco tentativas. Um acerto consome o código, cria ou reutiliza a identidade de e-mail e emite uma sessão de 15 minutos. Contas Google permanecem independentes.',
        security: [],
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['challengeId', 'code'],
          properties: {
            challengeId: { type: 'string', format: 'uuid', minLength: 36, maxLength: 36 },
            code: { type: 'string', pattern: '^[0-9]{6}$', minLength: 6, maxLength: 6 }
          },
          examples: [{ challengeId: acceptedExample.challengeId, code: '012345' }]
        },
        response: {
          200: sessionResponse,
          400: errorResponse('invalid_request', 'Invalid request.'),
          401: errorResponse('invalid_otp', 'Invalid or expired code.'),
          413: errorResponse('invalid_request', 'Invalid request.'),
          415: errorResponse('invalid_request', 'Invalid request.'),
          500: errorResponse('internal_error', 'Internal server error.'),
          503: errorResponse('authentication_unavailable', 'Authentication unavailable.')
        }
      }
    },
    async ({ body }, reply) => {
      if (!verifyOtp)
        return reply
          .code(503)
          .send(failure('authentication_unavailable', 'Authentication unavailable.'))

      const session = await verifyOtp.execute(body.challengeId, body.code)
      if (!session) return reply.code(401).send(failure('invalid_otp', 'Invalid or expired code.'))

      return reply.send(success(session))
    }
  )
}
