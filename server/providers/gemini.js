const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

function readString(value, name, maxLength = 500) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLength) {
    throw new Error(`Gemini response has an invalid ${name}`)
  }
  return value.trim()
}

function readStringList(value, name) {
  if (!Array.isArray(value) || value.length > 6) throw new Error(`Gemini response has an invalid ${name}`)
  return value.map((item) => readString(item, name))
}

export async function analyzeCropImage({
  imageData,
  mimeType,
  cropName = '',
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    const error = new Error('Crop AI is not configured. Add GEMINI_API_KEY to the server environment.')
    error.statusCode = 503
    throw error
  }
  if (!allowedMimeTypes.has(mimeType)) {
    const error = new Error('Upload a JPEG, PNG, or WebP scan image')
    error.statusCode = 400
    throw error
  }
  if (typeof imageData !== 'string' || imageData.length < 100 || imageData.length > 6 * 1024 * 1024) {
    const error = new Error('The scan image is missing or larger than 4.5 MB')
    error.statusCode = 400
    throw error
  }

  const prompt = `Examine this crop/plant image for visual health signs. Crop name supplied by user: ${String(cropName).slice(0, 80) || 'unknown'}.
Return JSON only with these fields:
health_status: one of healthy, possible_issue, uncertain
summary: short plain-language summary that clearly says this is a visual screening, not confirmed diagnosis
possible_issues: array of up to 4 cautious visual possibilities; do not state certainty
care_advice: array of up to 5 practical, low-risk care steps
fertilizer_guidance: a short soil-test-first nutrient suggestion without a brand, price, dose, pesticide or guaranteed treatment
safety_note: advise local agricultural expert and label compliance whenever disease or chemical treatment is mentioned
Do not invent crop species if unclear. If the image is not a plant or is too unclear, use health_status uncertain and say that. Never prescribe pesticide or fungicide doses.`

  let response
  try {
    response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data: imageData } },
            ],
          }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                health_status: { type: 'STRING', enum: ['healthy', 'possible_issue', 'uncertain'] },
                summary: { type: 'STRING' },
                possible_issues: { type: 'ARRAY', items: { type: 'STRING' } },
                care_advice: { type: 'ARRAY', items: { type: 'STRING' } },
                fertilizer_guidance: { type: 'STRING' },
                safety_note: { type: 'STRING' },
              },
              required: ['health_status', 'summary', 'possible_issues', 'care_advice', 'fertilizer_guidance', 'safety_note'],
            },
            temperature: 0.1,
            maxOutputTokens: 700,
          },
        }),
        signal: AbortSignal.timeout(30000),
      }
    )
  } catch {
    const error = new Error('Gemini Vision could not be reached. Try again shortly.')
    error.statusCode = 502
    throw error
  }
  if (!response.ok) {
    const error = new Error(response.status === 401 || response.status === 403
      ? 'Gemini rejected the server API key or model access'
      : response.status === 429
        ? 'Gemini rate limit reached; wait and retry'
        : 'Gemini Vision returned an error')
    error.statusCode = response.status === 429 ? 429 : 502
    throw error
  }

  let providerBody
  try {
    providerBody = await response.json()
  } catch {
    const error = new Error('Gemini returned an unreadable response')
    error.statusCode = 502
    throw error
  }
  const text = providerBody.candidates?.[0]?.content?.parts?.find((part) => typeof part.text === 'string')?.text
  if (!text) {
    const error = new Error('Gemini did not return a crop analysis')
    error.statusCode = 502
    throw error
  }

  let result
  try {
    result = JSON.parse(text)
  } catch {
    const error = new Error('Gemini returned an invalid crop analysis')
    error.statusCode = 502
    throw error
  }
  if (!['healthy', 'possible_issue', 'uncertain'].includes(result.health_status)) {
    const error = new Error('Gemini returned an unsupported crop health status')
    error.statusCode = 502
    throw error
  }

  return {
    provider: 'gemini',
    model,
    healthStatus: result.health_status,
    summary: readString(result.summary, 'summary'),
    possibleIssues: readStringList(result.possible_issues, 'possible issues'),
    careAdvice: readStringList(result.care_advice, 'care advice'),
    fertilizerGuidance: readString(result.fertilizer_guidance, 'fertilizer guidance'),
    safetyNote: readString(result.safety_note, 'safety note'),
  }
}

export function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY)
}
