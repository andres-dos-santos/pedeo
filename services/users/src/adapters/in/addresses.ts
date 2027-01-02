import type { FastifyInstance } from 'fastify'
import { AddressConflict, type SaveAddress } from '../../application/save-address.ts'
import { InvalidSession } from '../../application/session.ts'
import { type Address, InvalidAddress } from '../../domain/address.ts'
import { envelope, errorResponse, failure, metadata, nullObject, success } from './http-response.ts'

const id = { type: 'string', format: 'uuid' }
const nonBlank = { type: 'string', pattern: '\\S' }

export function registerAddresses(
  app: FastifyInstance,
  saveAddress?: Pick<SaveAddress, 'execute'>
) {
  app.put<{ Params: { id: string }; Body: Address }>(
    '/addresses/:id',
    {
      bodyLimit: 16 * 1024,
      schema: {
        operationId: 'saveAddress',
        tags: ['Endereços'],
        summary: 'Salva o endereço do usuário autenticado',
        description:
          'O cliente gera um UUID para cada endereço e o reutiliza em novas tentativas. Chamadas com o mesmo UUID substituem os dados do endereço da própria conta. O CEP é armazenado com oito dígitos.',
        security: [{ bearerAuth: [] }],
        params: { type: 'object', required: ['id'], properties: { id } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['street', 'streetNumber', 'neighborhood', 'city', 'state', 'postalCode'],
          properties: {
            street: nonBlank,
            streetNumber: nonBlank,
            neighborhood: nonBlank,
            city: nonBlank,
            state: { type: 'string', pattern: '^[a-zA-Z]{2}$' },
            postalCode: { type: 'string', pattern: '^\\d{5}-?\\d{3}$' },
            addressComplement: {
              type: 'string',
              nullable: true,
              description: 'Omitido, vazio ou nulo indica endereço sem complemento.'
            }
          },
          examples: [
            {
              street: 'Rua das Flores',
              streetNumber: '123A',
              neighborhood: 'Centro',
              city: 'São Paulo',
              state: 'SP',
              postalCode: '01001-000'
            }
          ]
        },
        response: {
          200: {
            ...envelope,
            description: 'Endereço gravado.',
            properties: {
              data: {
                type: 'object',
                additionalProperties: false,
                required: ['id'],
                properties: { id }
              },
              metadata,
              error: nullObject
            },
            example: success({ id: '11111111-1111-4111-8111-111111111111' })
          },
          400: errorResponse('invalid_request', 'Invalid request.'),
          401: errorResponse('invalid_session', 'Invalid or expired session.'),
          409: errorResponse('address_conflict', 'Address ID unavailable.'),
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
      if (!saveAddress)
        return reply
          .code(503)
          .send(failure('authentication_unavailable', 'Authentication unavailable.'))

      try {
        return success(await saveAddress.execute(token, request.params.id, request.body))
      } catch (error) {
        if (error instanceof InvalidSession)
          return reply.code(401).send(failure('invalid_session', 'Invalid or expired session.'))
        if (error instanceof InvalidAddress)
          return reply.code(400).send(failure('invalid_request', 'Invalid request.'))
        if (error instanceof AddressConflict)
          return reply.code(409).send(failure('address_conflict', 'Address ID unavailable.'))
        throw error
      }
    }
  )
}
