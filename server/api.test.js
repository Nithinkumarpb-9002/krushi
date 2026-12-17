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

test('API persists crop recommendations and edited investment plans in SQLite', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'krushi-api-'))
  const databaseFile = join(directory, 'test.sqlite')
  let instance = await startServer(databaseFile)

  try {
    const recommendationResponse = await fetch(`${instance.baseUrl}/api/recommendations/crops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ season: 'Rabi', soil: 'Black Soil', water: 'Good', ph: 7, budget: 50000 }),
    })
    assert.equal(recommendationResponse.status, 200)
    const recommendationBody = await recommendationResponse.json()
    assert.equal(recommendationBody.recommendations[0].name, 'Wheat')

    const badRequest = await fetch(`${instance.baseUrl}/api/investment-plans`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ crop: 'Rice', acres: -1 }),
    })
    assert.equal(badRequest.status, 400)

    const createPlanResponse = await fetch(`${instance.baseUrl}/api/investment-plans`, {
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
    const updateResponse = await fetch(`${instance.baseUrl}/api/investment-plans/${plan.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stages: changedStages }),
    })
    assert.equal(updateResponse.status, 200)
    const updatedPlan = await updateResponse.json()
    assert.equal(updatedPlan.total, plan.total + 500)

    await stopServer(instance)
    instance = await startServer(databaseFile)
    const recordsResponse = await fetch(`${instance.baseUrl}/api/records?type=crop-advisor`)
    const records = await recordsResponse.json()
    assert.equal(records.records.length, 1)
    assert.equal(records.records[0].payload.recommendations[0].name, 'Wheat')
    const savedPlansResponse = await fetch(`${instance.baseUrl}/api/investment-plans`)
    const savedPlans = await savedPlansResponse.json()
    assert.equal(savedPlans.plans.length, 1)
    assert.equal(savedPlans.plans[0].total, plan.total + 500)
  } finally {
    await stopServer(instance)
    await rm(directory, { recursive: true, force: true })
  }
})
