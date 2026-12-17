import test from 'node:test'
import assert from 'node:assert/strict'
import { getMandiCities, getModuleDemoResult } from './moduleDemos.js'

test('disease and pest flow distinguishes common symptom descriptions', () => {
  const fungal = getModuleDemoResult('Disease & Pest', {
    'Affected crop': 'Cotton',
    'Visible symptoms': 'brown spots on leaves',
  })
  const pest = getModuleDemoResult('Disease & Pest', {
    'Affected crop': 'Maize',
    'Visible symptoms': 'holes chewed by caterpillars',
  })

  assert.match(fungal.title, /fungal-like/)
  assert.match(pest.title, /insect or pest/)
  assert.match(fungal.items.at(-1), /does not confirm/)
})

test('soil analysis reflects supplied nutrient readings and rejects invalid pH', () => {
  const report = getModuleDemoResult('Soil Analysis', {
    'Nitrogen (kg/acre)': '10',
    'Phosphorus (kg/acre)': '40',
    'Potassium (kg/acre)': '120',
    'Soil pH': '7',
  })

  assert.match(report.items[0], /Nitrogen: Low/)
  assert.match(report.items[1], /Phosphorus: Moderate/)
  assert.throws(() => getModuleDemoResult('Soil Analysis', {
    'Nitrogen (kg/acre)': '10',
    'Phosphorus (kg/acre)': '40',
    'Potassium (kg/acre)': '120',
    'Soil pH': '15',
  }), /between 3 and 10/)
})

test('medicine advisor returns crop-specific safe-use guidance', () => {
  const result = getModuleDemoResult('Trusted Medicine Advisor', {
    Crop: 'Rice',
    'Disease or pest': 'leaf blight',
  })
  assert.match(result.title, /Rice/)
  assert.match(result.items.join(' '), /registered products/)
})

test('daily health records include the user-selected stage, condition and notes', () => {
  const result = getModuleDemoResult('Daily Health', {
    'Crop stage': 'Flowering',
    'Health condition': 'Needs attention',
    'Field notes': 'Small brown spots',
  })
  assert.match(result.items.join(' '), /Flowering/)
  assert.match(result.items.join(' '), /Small brown spots/)
})

test('mandi rates and seed costs respond to selected crop, city and quantity', () => {
  const mandi = getModuleDemoResult('Mandi Prices', { Crop: 'Wheat', 'Mandi city': 'Pune' })
  const seeds = getModuleDemoResult('Seed Prices', { 'Seed type': 'Rice', 'Quantity (kg)': '20' })
  assert.match(mandi.score, /2,390/)
  assert.match(seeds.items[0], /20 kg/)
  assert.equal(getMandiCities().length, 3)
})

test('market comparison filters by search radius and profit uses entered costs', () => {
  const nearby = getModuleDemoResult('Market Compare', { Crop: 'Rice', 'Search radius (km)': '15' })
  const profit = getModuleDemoResult('Profit AI', {
    Crop: 'Maize',
    'Expected yield (q)': '100',
    'Mandi price (₹/q)': '2000',
    'Total investment (₹)': '100000',
  })

  assert.match(nearby.title, /Lasalgaon/)
  assert.equal(nearby.items.length, 2)
  assert.match(profit.score, /Profit ₹1,00,000/)
  assert.match(profit.items.join(' '), /Break-even yield: 50 quintals/)
})
