import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeCropImage } from './providers/gemini.js'
import { fetchMandiPrices } from './providers/dataGov.js'

test('Gemini crop analysis requires an API key and validates the image', async () => {
  await assert.rejects(
    analyzeCropImage({ apiKey: '', imageData: 'a'.repeat(100), mimeType: 'image/jpeg' }),
    (error) => error.statusCode === 503
  )
  await assert.rejects(
    analyzeCropImage({ apiKey: 'test-key', imageData: 'a'.repeat(100), mimeType: 'image/gif' }),
    (error) => error.statusCode === 400
  )
})

test('Gemini crop analysis returns validated screening fields without persisting the image', async () => {
  let requestBody
  const analysis = await analyzeCropImage({
    apiKey: 'test-key',
    imageData: 'a'.repeat(100),
    mimeType: 'image/jpeg',
    cropName: 'Rice',
    fetchImpl: async (_url, options) => {
      requestBody = JSON.parse(options.body)
      return Response.json({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                health_status: 'healthy',
                summary: 'No clear symptoms are visible.',
                possible_issues: [],
                care_advice: ['Continue monitoring the crop.'],
                fertilizer_guidance: 'Base nutrient decisions on a soil test.',
                safety_note: 'Ask a local agricultural expert if symptoms progress.',
              }),
            }],
          },
        }],
      })
    },
  })

  assert.equal(analysis.healthStatus, 'healthy')
  assert.equal(analysis.careAdvice[0], 'Continue monitoring the crop.')
  assert.equal(JSON.stringify(analysis).includes('a'.repeat(100)), false)
  assert.equal(requestBody.contents[0].parts[1].inlineData.data, 'a'.repeat(100))
})

test('market adapter reports missing configuration and normalizes official records', async () => {
  await assert.rejects(
    fetchMandiPrices({ crop: 'Rice', state: 'Maharashtra', apiKey: '' }),
    (error) => error.statusCode === 503
  )
  let requestedUrl
  const result = await fetchMandiPrices({
    crop: 'Wheat',
    state: 'Maharashtra',
    apiKey: 'test-key',
    fetchImpl: async (url) => {
      requestedUrl = new URL(url)
      return Response.json({
        total: 1,
        records: [{
          state: 'Maharashtra',
          market: 'Pune',
          commodity: 'Wheat',
          arrival_date: '2026-12-17',
          min_price: '2100',
          max_price: '2300',
          modal_price: '2200',
        }],
      })
    },
  })

  assert.equal(requestedUrl.searchParams.get('filters[state]'), 'Maharashtra')
  assert.equal(result.records[0].modalPrice, 2200)
  assert.equal(result.records[0].unit, 'INR/quintal')
  assert.equal(JSON.stringify(result).includes('test-key'), false)
})
