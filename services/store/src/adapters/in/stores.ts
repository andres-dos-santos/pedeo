import type { FastifyInstance, FastifyReply } from 'fastify'
import type { Stores } from '../../application/stores.ts'
import {
  type GroupInput,
  maxGroupPosition,
  maxProductNameLength,
  maxProductPriceCents,
  type ProductInput
} from '../../domain/menu.ts'
import type { StoreInput } from '../../domain/store.ts'
import { errorResponse, failure, success, successResponse } from './http-response.ts'

const uuid = {
  type: 'string',
  format: 'uuid',
  pattern: '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
}
const text = { type: 'string', pattern: '\\S' }
const address = {
  type: 'object',
  additionalProperties: false,
  required: ['street', 'streetNumber', 'neighborhood', 'city', 'state', 'postalCode'],
  properties: {
    street: text,
    streetNumber: text,
    neighborhood: text,
    city: text,
    state: { type: 'string', pattern: '^[a-zA-Z]{2}$' },
    postalCode: { type: 'string', pattern: '^[0-9]{5}-?[0-9]{3}$' },
    addressComplement: { type: 'string', nullable: true }
  }
}
const deliveryFeeCents = {
  type: 'integer',
  minimum: 0,
  maximum: 2147483647,
  nullable: true,
  description:
    'Frete fixo em centavos de real. Zero indica entrega grátis. Ausente ou nulo indica somente retirada.'
}
const fields = { name: text, address, deliveryFeeCents }
const example = {
  name: 'Forno da Vila',
  address: {
    street: 'Rua das Flores',
    streetNumber: '42',
    neighborhood: 'Centro',
    city: 'São Paulo',
    state: 'SP',
    postalCode: '01001-000'
  },
  deliveryFeeCents: 1500
}
const storeResponse = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'name', 'address', 'deliveryFeeCents'],
  properties: {
    ...fields,
    id: uuid,
    address: {
      ...address,
      required: [...address.required, 'addressComplement'],
      properties: {
        ...address.properties,
        postalCode: { type: 'string', pattern: '^[0-9]{8}$' },
        state: { type: 'string', pattern: '^[A-Z]{2}$' }
      }
    }
  }
}
const stored = {
  ...example,
  id: '764aae53-aaf1-439b-a204-958d7f868151',
  address: { ...example.address, addressComplement: null, postalCode: '01001000' }
}
const invalid = errorResponse('invalid_request', 'Invalid request.')
const internal = errorResponse('internal_error', 'Internal server error.')
const writeErrors = {
  400: invalid,
  401: errorResponse('invalid_session', 'Invalid or expired session.'),
  413: invalid,
  415: invalid,
  500: internal,
  503: errorResponse('authentication_unavailable', 'Authentication unavailable.')
}

const groupFields = {
  name: text,
  position: { type: 'integer', minimum: 1, maximum: maxGroupPosition }
}
const productFields = {
  name: { ...text, maxLength: maxProductNameLength },
  description: { type: 'string', description: 'Opcional. Quando omitida, a descrição fica vazia.' },
  priceCents: {
    type: 'integer',
    minimum: 0,
    maximum: maxProductPriceCents,
    description: 'Preço unitário em centavos de real.'
  }
}
const groupExample = { name: 'Pizzas', position: 1 }
const productExample = {
  name: 'Marguerita',
  description: 'Molho de tomate e manjericão.',
  priceCents: 4200
}
const groupIdExample = 'ed328648-7cfc-42a2-b121-5d75883a5ef1'

export type VerifySession = (token: string) => Promise<string | null>

async function sessionUser(
  authorization: string | undefined,
  verify: VerifySession | undefined,
  reply: FastifyReply
) {
  const token = /^Bearer ([^\s]+)$/i.exec(authorization ?? '')?.[1]
  if (token && !verify) {
    reply.code(503).send(failure('authentication_unavailable', 'Authentication unavailable.'))
    return null
  }

  const userId = token && verify ? await verify(token) : null
  if (!userId) reply.code(401).send(failure('invalid_session', 'Invalid or expired session.'))
  return userId
}

export function registerStores(app: FastifyInstance, stores: Stores, verify?: VerifySession) {
  app.get(
    '/stores',
    {
      schema: {
        operationId: 'listStores',
        tags: ['Lojas'],
        summary: 'Lista as lojas',
        description:
          'Consulta pública em ordem de nome. Retorna uma lista vazia quando não há lojas cadastradas.',
        security: [],
        response: {
          200: successResponse('Lojas cadastradas.', { type: 'array', items: storeResponse }, [
            stored
          ]),
          500: internal
        }
      }
    },
    async () => success(await stores.list())
  )

  app.post<{ Body: StoreInput }>(
    '/stores',
    {
      bodyLimit: 16 * 1024,
      schema: {
        operationId: 'createStore',
        tags: ['Lojas'],
        summary: 'Cadastra uma loja',
        description:
          'Requer uma sessão do Users, nome e endereço físico. Cada chamada cria uma loja com novo UUID. A loja e o frete são gravados na mesma operação.',
        security: [{ bearerAuth: [] }],
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'address'],
          properties: fields,
          examples: [example]
        },
        response: {
          201: {
            ...successResponse('Loja cadastrada.', storeResponse, stored),
            headers: { Location: { type: 'string', description: 'Caminho de consulta da loja.' } }
          },
          ...writeErrors
        }
      }
    },
    async (request, reply) => {
      const creatorId = await sessionUser(request.headers.authorization, verify, reply)
      if (!creatorId) return reply

      const store = await stores.create(creatorId, request.body)
      return reply.code(201).header('Location', `/stores/${store.id}`).send(success(store))
    }
  )

  app.get<{ Params: { id: string } }>(
    '/stores/:id',
    {
      schema: {
        operationId: 'getStore',
        tags: ['Lojas'],
        summary: 'Consulta uma loja',
        description: 'Consulta pública por UUID. Retorna o endereço de retirada e o frete da loja.',
        security: [],
        params: { type: 'object', required: ['id'], properties: { id: uuid } },
        response: {
          200: successResponse('Loja encontrada.', storeResponse, stored),
          400: invalid,
          404: errorResponse('store_not_found', 'Store not found.'),
          500: internal
        }
      }
    },
    async (request, reply) => {
      const store = await stores.findById(request.params.id)
      if (!store) return reply.code(404).send(failure('store_not_found', 'Store not found.'))
      return success(store)
    }
  )

  app.post<{ Params: { storeId: string }; Body: GroupInput }>(
    '/stores/:storeId/groups',
    {
      bodyLimit: 16 * 1024,
      schema: {
        operationId: 'createProductGroup',
        tags: ['Cardápio'],
        summary: 'Cria uma seção do cardápio',
        description:
          'O criador da loja informa o nome e a posição da seção. A primeira posição é 1.',
        security: [{ bearerAuth: [] }],
        params: { type: 'object', required: ['storeId'], properties: { storeId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'position'],
          properties: groupFields,
          examples: [groupExample]
        },
        response: {
          201: successResponse(
            'Grupo cadastrado.',
            {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'storeId', 'name', 'position'],
              properties: { id: uuid, storeId: uuid, ...groupFields }
            },
            { id: groupIdExample, storeId: stored.id, ...groupExample }
          ),
          ...writeErrors,
          404: errorResponse('store_not_found', 'Store not found.')
        }
      }
    },
    async (request, reply) => {
      const ownerId = await sessionUser(request.headers.authorization, verify, reply)
      if (!ownerId) return reply

      const group = await stores.createGroup(ownerId, request.params.storeId, request.body)
      if (!group) return reply.code(404).send(failure('store_not_found', 'Store not found.'))
      return reply.code(201).send(success(group))
    }
  )

  app.post<{ Params: { storeId: string; groupId: string }; Body: ProductInput }>(
    '/stores/:storeId/groups/:groupId/products',
    {
      bodyLimit: 16 * 1024,
      schema: {
        operationId: 'createProduct',
        tags: ['Cardápio'],
        summary: 'Cria um produto em uma seção',
        description:
          'O criador da loja informa um grupo da própria loja e o preço em centavos de real.',
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['storeId', 'groupId'],
          properties: { storeId: uuid, groupId: uuid }
        },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'priceCents'],
          properties: productFields,
          examples: [productExample]
        },
        response: {
          201: successResponse(
            'Produto cadastrado.',
            {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'groupId', 'name', 'description', 'priceCents'],
              properties: { id: uuid, groupId: uuid, ...productFields }
            },
            {
              id: 'a3211935-a6eb-46fe-8d6d-ee7c43099ef9',
              groupId: groupIdExample,
              ...productExample
            }
          ),
          ...writeErrors,
          404: errorResponse('group_not_found', 'Product group not found.')
        }
      }
    },
    async (request, reply) => {
      const ownerId = await sessionUser(request.headers.authorization, verify, reply)
      if (!ownerId) return reply

      const { storeId, groupId } = request.params
      const product = await stores.createProduct(ownerId, storeId, groupId, request.body)
      if (!product)
        return reply.code(404).send(failure('group_not_found', 'Product group not found.'))
      return reply.code(201).send(success(product))
    }
  )
}
