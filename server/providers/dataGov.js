const mandiResourceId = process.env.DATA_GOV_IN_MANDI_RESOURCE_ID || '9ef84268-d588-465a-a308-a864a43d0070'
const commodityNames = {
  Cotton: ['Cotton'],
  Rice: ['Paddy', 'Rice'],
  Wheat: ['Wheat'],
  Maize: ['Maize'],
  Soybean: ['Soyabean', 'Soybean'],
}

export async function fetchMandiPrices({
  crop,
  state,
  market = '',
  apiKey = process.env.DATA_GOV_IN_API_KEY,
  resourceId = mandiResourceId,
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    const error = new Error('Official mandi data is not configured. Add DATA_GOV_IN_API_KEY to the server environment.')
    error.statusCode = 503
    throw error
  }
  if (!commodityNames[crop]) {
    const error = new Error('Choose a supported crop')
    error.statusCode = 400
    throw error
  }
  if (typeof state !== 'string' || state.trim().length < 2 || state.trim().length > 80) {
    const error = new Error('Enter a valid Indian state name')
    error.statusCode = 400
    throw error
  }

  const url = new URL(`https://api.data.gov.in/resource/${encodeURIComponent(resourceId)}`)
  url.searchParams.set('api-key', apiKey)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '100')
  url.searchParams.set('filters[state]', state.trim())
  url.searchParams.set('filters[commodity]', commodityNames[crop][0])
  if (market.trim()) url.searchParams.set('filters[market]', market.trim().slice(0, 80))

  let response
  try {
    response = await fetchImpl(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    const error = new Error('India mandi data provider could not be reached')
    error.statusCode = 502
    throw error
  }
  if (!response.ok) {
    const error = new Error(response.status === 401 || response.status === 403
      ? 'India mandi data provider rejected the API key or resource access'
      : 'India mandi data provider is temporarily unavailable')
    error.statusCode = response.status === 429 ? 429 : 502
    throw error
  }

  let body
  try {
    body = await response.json()
  } catch {
    const error = new Error('India mandi provider returned unreadable data')
    error.statusCode = 502
    throw error
  }
  if (!Array.isArray(body.records)) {
    const error = new Error('India mandi provider response did not contain records')
    error.statusCode = 502
    throw error
  }

  const records = body.records.flatMap((record) => {
    const modalPrice = Number(record.modal_price)
    if (!Number.isFinite(modalPrice) || modalPrice <= 0) return []
    return [{
      state: String(record.state || state.trim()),
      district: String(record.district || ''),
      market: String(record.market || ''),
      commodity: String(record.commodity || crop),
      variety: String(record.variety || ''),
      arrivalDate: String(record.arrival_date || ''),
      minPrice: Number.isFinite(Number(record.min_price)) ? Number(record.min_price) : null,
      maxPrice: Number.isFinite(Number(record.max_price)) ? Number(record.max_price) : null,
      modalPrice,
      unit: 'INR/quintal',
      source: 'data.gov.in Agmarknet',
    }]
  })

  return {
    crop,
    state: state.trim(),
    total: Number(body.total ?? records.length),
    records,
    source: 'data.gov.in Agmarknet',
    fetchedAt: new Date().toISOString(),
  }
}

export function isMandiConfigured() {
  return Boolean(process.env.DATA_GOV_IN_API_KEY)
}
