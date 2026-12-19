import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApiServer } from './index.js'

async function startServer(databaseFile) {
  const instance = await createApiServer({ databaseFile })
  await new Promise((resolve) => instance.server.listen(0, '127.0.0.1', resolve))
  const { port } = instance.server.address()
  return { ...instance, baseUrl: `http://127.0.0.1:${port}` }
}

async function stopServer(instance) {
  await new Promise((resolve, reject) => {
    instance.server.close((error) => error ? reject(error) : resolve())
  })
  instance.database.close()
}

async function register(instance, email) {
  const response = await fetch(`${instance.baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'a-secure-test-password' }),
  })
  assert.equal(response.status, 201)
  return response.headers.get('set-cookie').split(';')[0]
}

function requestAs(instance, cookie, path, options = {}) {
  const headers = new Headers(options.headers || {})
  headers.set('cookie', cookie)
  return fetch(`${instance.baseUrl}${path}`, { ...options, headers })
}

test('API persists crop recommendations and edited investment plans in SQLite', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'krushi-api-'))
  const databaseFile = join(directory, 'test.sqlite')
  let instance = await startServer(databaseFile)

  try {
    const cookie = await register(instance, 'farmer@example.test')
    const recommendationResponse = await requestAs(instance, cookie, '/api/recommendations/crops', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ season: 'Rabi', soil: 'Black Soil', water: 'Good', ph: 7, budget: 50000 }),
    })
    assert.equal(recommendationResponse.status, 200)
    const recommendationBody = await recommendationResponse.json()
    assert.equal(recommendationBody.recommendations[0].name, 'Wheat')

    const badRequest = await requestAs(instance, cookie, '/api/investment-plans', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ crop: 'Rice', acres: -1 }),
    })
    assert.equal(badRequest.status, 400)

    const createPlanResponse = await requestAs(instance, cookie, '/api/investment-plans', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ crop: 'Rice', acres: 1 }),
    })
    assert.equal(createPlanResponse.status, 201)
    const plan = await createPlanResponse.json()
    const changedStages = plan.stages.map((stage, index) => ({
      stage: stage.stage,
      amount: index === 0 ? stage.amount + 500 : stage.amount,
    }))
    const updateResponse = await requestAs(instance, cookie, `/api/investment-plans/${plan.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stages: changedStages }),
    })
    assert.equal(updateResponse.status, 200)
    const updatedPlan = await updateResponse.json()
    assert.equal(updatedPlan.total, plan.total + 500)

    await stopServer(instance)
    instance = await startServer(databaseFile)
    const recordsResponse = await requestAs(instance, cookie, '/api/records?type=crop-advisor')
    const records = await recordsResponse.json()
    assert.equal(records.records.length, 1)
    assert.equal(records.records[0].payload.recommendations[0].name, 'Wheat')
    const savedPlansResponse = await requestAs(instance, cookie, '/api/investment-plans')
    const savedPlans = await savedPlansResponse.json()
    assert.equal(savedPlans.plans.length, 1)
    assert.equal(savedPlans.plans[0].total, plan.total + 500)
  } finally {
    await stopServer(instance)
    await rm(directory, { recursive: true, force: true })
  }
})

test('farm data requires an account and is isolated between users', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'krushi-auth-'))
  const instance = await startServer(join(directory, 'test.sqlite'))
  try {
    const anonymous = await fetch(`${instance.baseUrl}/api/records`)
    assert.equal(anonymous.status, 401)

    const farmerOne = await register(instance, 'one@example.test')
    const farmerTwo = await register(instance, 'two@example.test')
    const createResponse = await requestAs(instance, farmerOne, '/api/investment-plans', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ crop: 'Rice', acres: 1 }),
    })
    assert.equal(createResponse.status, 201)
    const plan = await createResponse.json()

    const privatePlanResponse = await requestAs(instance, farmerTwo, '/api/investment-plans')
    assert.equal((await privatePlanResponse.json()).plans.length, 0)
    const crossAccountEdit = await requestAs(instance, farmerTwo, `/api/investment-plans/${plan.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stages: plan.stages }),
    })
    assert.equal(crossAccountEdit.status, 404)

    const farmerOnePlans = await requestAs(instance, farmerOne, '/api/investment-plans')
    assert.equal((await farmerOnePlans.json()).plans.length, 1)
  } finally {
    await stopServer(instance)
    await rm(directory, { recursive: true, force: true })
  }
})

test('account endpoints validate credentials and revoke sessions on logout', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'krushi-auth-'))
  const instance = await startServer(join(directory, 'test.sqlite'))
  try {
    const wrongOriginUrl = new URL(instance.baseUrl)
    wrongOriginUrl.port = String(Number(wrongOriginUrl.port) + 1)
    const wrongOrigin = await fetch(`${instance.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: wrongOriginUrl.origin,
      },
      body: JSON.stringify({ email: 'blocked@example.test', password: 'a-secure-test-password' }),
    })
    assert.equal(wrongOrigin.status, 403)

    const invalidRegistration = await fetch(`${instance.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: 'short' }),
    })
    assert.equal(invalidRegistration.status, 400)

    const cookie = await register(instance, 'farmer@example.test')
    const login = await fetch(`${instance.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'FARMER@example.test', password: 'a-secure-test-password' }),
    })
    assert.equal(login.status, 200)

    const badLogin = await fetch(`${instance.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'farmer@example.test', password: 'wrong-password-123' }),
    })
    assert.equal(badLogin.status, 401)

    const logout = await requestAs(instance, cookie, '/api/auth/logout', { method: 'POST' })
    assert.equal(logout.status, 200)
    const afterLogout = await requestAs(instance, cookie, '/api/records')
    assert.equal(afterLogout.status, 401)
  } finally {
    await stopServer(instance)
    await rm(directory, { recursive: true, force: true })
  }
})
