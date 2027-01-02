import { envelope, metadata, nullObject } from './http-response.ts'

export const sessionResponse = {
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
}
