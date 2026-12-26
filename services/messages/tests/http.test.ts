import assert from 'node:assert/strict'
import test from 'node:test'
import SwaggerParser from '@apidevtools/swagger-parser'
import { Ajv } from 'ajv'
import { buildApp, docsEnabled } from '../src/adapters/in/http.ts'

test('Swagger requires explicit development mode', () => {
  assert.equal(docsEnabled('development'), true)

  for (const env of [undefined, '', 'production', 'staging', 'dev']) {
    assert.equal(docsEnabled(env), false)
  }
})

test('production hides documentation and keeps health available', async (t) => {
  const app = await buildApp('production')
  t.after(() => app.close())

  for (const path of [
    '/docs',
    '/docs/',
    '/docs/json',
    '/docs/yaml',
    '/openapi.json',
    '/docs/static/swagger-ui.css'
  ]) {
    assert.equal((await app.inject(path)).statusCode, 404, path)
  }

  assert.equal((await app.inject('/health')).statusCode, 200)
})

test('Swagger UI and the public contract describe the actual health response', async (t) => {
  const app = await buildApp('development')
  t.after(() => app.close())

  const page = await app.inject('/docs/')
  assert.equal(page.statusCode, 200)
  assert.match(page.body, /swagger-ui/i)

  const spec = await app.inject('/openapi.json')
  assert.equal(spec.statusCode, 200)
  const doc = spec.json()
  assert.equal(doc.openapi, '3.0.3')
  assert.deepEqual((await app.inject('/docs/json')).json(), doc)
  await SwaggerParser.validate(structuredClone(doc))

  const media = doc.paths['/health'].get.responses['200'].content['application/json']
  const health = await app.inject('/health')
  assert.equal(health.statusCode, 200)
  assert.match(health.headers['content-type'] ?? '', /^application\/json/)

  const body = health.json()
  assert.deepEqual(body, { data: { service: 'messages', status: 'ok' }, metadata: {}, error: null })
  assert.deepEqual(body, media.schema.example)

  const validate = new Ajv().addKeyword('example').compile(media.schema)
  assert.ok(validate(body), JSON.stringify(validate.errors))
  assert.equal(validate(body.data), false)
  assert.equal(validate({ ...body, metadata: null }), false)
  assert.equal(validate({ ...body, error: {} }), false)
  assert.equal(validate({ ...body, extra: true }), false)
})

test('unknown routes return a JSON error envelope', async (t) => {
  const app = await buildApp('production')
  t.after(() => app.close())
  const response = await app.inject('/unknown')
  assert.equal(response.statusCode, 404)
  assert.deepEqual(response.json(), {
    data: null,
    metadata: {},
    error: { code: 'not_found', message: 'Route not found.' }
  })
})
