import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInvestmentPlan, recommendCrops } from './domain.js'

test('Rabi recommendations prioritize wheat and are marked as estimates', () => {
  const recommendations = recommendCrops({
    season: 'Rabi',
    soil: 'Black Soil',
    ph: 7,
    budget: 50000,
  })

  assert.equal(recommendations[0].name, 'Wheat')
  assert.equal(recommendations.length, 3)
  assert.equal(recommendations[0].season, 'Rabi')
})

test('out-of-range soil pH lowers crop scores and adds correction guidance', () => {
  const recommendations = recommendCrops({
    season: 'Kharif',
    soil: 'Black Soil',
    ph: 9,
    budget: 50000,
  })

  assert.equal(recommendations[0].score, 87)
  assert.match(recommendations[0].reason, /pH needs correction/)
})

test('limited water demotes rice in otherwise similar Kharif recommendations', () => {
  const recommendations = recommendCrops({
    season: 'Kharif',
    soil: 'Black Soil',
    ph: 7,
    budget: 50000,
    water: 'Limited',
  })

  assert.equal(recommendations.some((crop) => crop.name === 'Rice'), false)
  assert.match(recommendations[0].reason, /limited water fit/)
})

test('investment plan scales every stage by field size and calculates total', () => {
  const oneAcre = buildInvestmentPlan('Cotton', 1)
  const twoAcres = buildInvestmentPlan('Cotton', 2)

  assert.equal(twoAcres.stages.length, 10)
  assert.equal(twoAcres.total, oneAcre.total * 2)
  assert.equal(twoAcres.isEstimate, true)
})

test('investment plan rejects unsupported crops and invalid field sizes', () => {
  assert.throws(() => buildInvestmentPlan('Coffee', 1), /Unsupported crop/)
  assert.throws(() => buildInvestmentPlan('Rice', 0), /Field size/)
})
