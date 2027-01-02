export function success<T>(data: T) {
  return { data, metadata: {}, error: null }
}

export const envelope = {
  type: 'object',
  additionalProperties: false,
  required: ['data', 'metadata', 'error']
}
export const metadata = { type: 'object', additionalProperties: false }
export const nullObject = { type: 'object', nullable: true, enum: [null] }

export function failure(code: string, message: string) {
  return { data: null, metadata: {}, error: { code, message } }
}

export function errorResponse(code: string, message: string) {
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

export function successResponse(description: string, data: object, example: object) {
  return {
    ...envelope,
    description,
    properties: { data, metadata, error: nullObject },
    example: success(example)
  }
}
