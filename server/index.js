import 'dotenv/config'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import initSqlJs from 'sql.js'
import {
  clearSessionCookie,
  getCookie,
  getSessionUser,
  hashPassword,
  issueSession,
  normalizeEmail,
  revokeSession,
  sessionCookie,
  verifyPassword,
} from './auth.js'
import { buildInvestmentPlan, recommendCrops } from './domain.js'
import { isMandiConfigured, fetchMandiPrices } from './providers/dataGov.js'
import { analyzeCropImage, isGeminiConfigured } from './providers/gemini.js'

const require = createRequire(import.meta.url)
const defaultDatabasePath = fileURLToPath(new URL('../data/krushi.sqlite', import.meta.url))
const validCrops = new Set(['Cotton', 'Rice', 'Wheat', 'Maize', 'Soybean'])
const validSoils = new Set(['Black Soil', 'Red Soil', 'Alluvial Soil', 'Sandy Soil', 'Clay Soil'])
const validWaterOptions = new Set(['Good', 'Moderate', 'Limited', 'Rain-fed'])
const validRecordTypes = new Set(['crop-advisor', 'crop-scan', 'daily-health', 'alert', 'module-result'])
const maxBodyBytes = 8 * 1024 * 1024
const loginAttempts = new Map()
const requestLimits = new Map()
let lastRateLimitCleanup = 0
const dummyPasswordHash = hashPassword(randomBytes(32).toString('hex'))
const buildDirectory = resolve(fileURLToPath(new URL('../dist', import.meta.url)))
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end(JSON.stringify(payload))
}

async function readJson(request) {
  const chunks = []
  let bytes = 0
  for await (const chunk of request) {
    bytes += chunk.length
    if (bytes > maxBodyBytes) {
      const error = new Error('Request body is too large')
      error.statusCode = 413
      throw error
    }
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    const error = new Error('Request body must be valid JSON')
    error.statusCode = 400
    throw error
  }
}

function getRows(database, query, parameters = []) {
  const statement = database.prepare(query)
  try {
    statement.bind(parameters)
    const rows = []
    while (statement.step()) rows.push(statement.getAsObject())
    return rows
  } finally {
    statement.free()
  }
}

function persistRecord(database, userId, type, payload) {
  const createdAt = new Date().toISOString()
  database.run('INSERT INTO farm_records (user_id, type, payload, created_at) VALUES (?, ?, ?, ?)', [
    userId,
    type,
    JSON.stringify(payload),
    createdAt,
  ])
  const [{ id }] = getRows(database, 'SELECT last_insert_rowid() AS id')
  return { id, type, payload, createdAt }
}

function findRecord(database, userId, id, type) {
  const [record] = getRows(database, 'SELECT id, type, payload, created_at FROM farm_records WHERE user_id = ? AND id = ? AND type = ?', [userId, id, type])
  if (!record) return null
  return {
    id: record.id,
    type: record.type,
    payload: JSON.parse(record.payload),
    createdAt: record.created_at,
  }
}

function allowAuthAttempt(request, pathname) {
  const now = Date.now()
  const key = `${request.socket.remoteAddress || 'unknown'}:${pathname}`
  const recentAttempts = (loginAttempts.get(key) || []).filter((time) => now - time < 15 * 60 * 1000)
  if (recentAttempts.length >= 10) {
    loginAttempts.set(key, recentAttempts)
    return false
  }
  recentAttempts.push(now)
  loginAttempts.set(key, recentAttempts)
  if (now - lastRateLimitCleanup > 60 * 1000) {
    for (const [attemptKey, attempts] of loginAttempts) {
      if (!attempts.some((time) => now - time < 15 * 60 * 1000)) loginAttempts.delete(attemptKey)
    }
    lastRateLimitCleanup = now
  }
  return true
}

function allowUserRequest(userId, key, limit, windowMs) {
  const now = Date.now()
  const mapKey = `${userId}:${key}`
  const recent = (requestLimits.get(mapKey) || []).filter((time) => now - time < windowMs)
  if (recent.length >= limit) {
    requestLimits.set(mapKey, recent)
    return false
  }
  recent.push(now)
  requestLimits.set(mapKey, recent)
  if (now - lastRateLimitCleanup > 60 * 1000) {
    for (const [requestKey, timestamps] of requestLimits) {
      if (!timestamps.some((time) => now - time < 15 * 60 * 1000)) requestLimits.delete(requestKey)
    }
    lastRateLimitCleanup = now
  }
  return true
}

function isSameOrigin(request) {
  const origin = request.headers.origin
  if (!origin) return true
  let originUrl
  try {
    originUrl = new URL(origin)
  } catch {
    return false
  }
  const requestAuthority = String(request.headers.host || '').toLowerCase()
  const originAuthority = originUrl.host.toLowerCase()
  if (originUrl.protocol !== 'https:' && originUrl.protocol !== 'http:') return false
  const localHosts = new Set(['localhost', '127.0.0.1', '::1'])
  if (process.env.NODE_ENV === 'production' &&
      originUrl.protocol !== 'https:' &&
      !localHosts.has(originUrl.hostname.toLowerCase())) return false
  const developmentOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173'])
  if (process.env.NODE_ENV !== 'production' && developmentOrigins.has(originUrl.origin)) return true
  return originAuthority === requestAuthority
}

function publicUser(user) {
  return { id: user.id, email: user.email }
}

function serveBuiltClient(pathname, response) {
  let decodedPath
  try {
    decodedPath = decodeURIComponent(pathname)
  } catch {
    return false
  }
  const requestedPath = decodedPath === '/' ? 'index.html' : decodedPath.slice(1)
  const filePath = resolve(buildDirectory, requestedPath)
  const pathFromBuild = relative(buildDirectory, filePath)
  if (pathFromBuild.startsWith('..') || isAbsolute(pathFromBuild) || !existsSync(filePath)) return false
  const extension = extname(filePath)
  const contentType = contentTypes[extension]
  if (!contentType) return false
  response.writeHead(200, {
    'content-type': contentType,
    'cache-control': extension === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  })
  response.end(readFileSync(filePath))
  return true
}

export async function createApiServer({ databaseFile = resolve(process.env.KRUSHI_DB_PATH || defaultDatabasePath) } = {}) {
  const databasePath = resolve(databaseFile)
  mkdirSync(dirname(databasePath), { recursive: true })
  const SQL = await initSqlJs({
    locateFile: (filename) => require.resolve(`sql.js/dist/${filename}`),
  })
  const database = new SQL.Database(
    existsSync(databasePath) ? new Uint8Array(readFileSync(databasePath)) : undefined
  )
  database.run(`
    CREATE TABLE IF NOT EXISTS farm_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `)
  database.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `)
  database.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `)
  const recordColumns = getRows(database, 'PRAGMA table_info(farm_records)')
  if (!recordColumns.some((column) => column.name === 'user_id')) {
    database.run('ALTER TABLE farm_records ADD COLUMN user_id INTEGER REFERENCES users(id)')
  }
  database.run('CREATE INDEX IF NOT EXISTS farm_records_user_type_id ON farm_records (user_id, type, id)')
  database.run('CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at)')
  database.run('DELETE FROM sessions WHERE expires_at <= ?', [new Date().toISOString()])
  const saveDatabase = () => {
    const temporaryPath = `${databasePath}.tmp`
    writeFileSync(temporaryPath, Buffer.from(database.export()))
    renameSync(temporaryPath, databasePath)
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url || '/', 'http://localhost')
    try {
      if (request.method === 'GET' && url.pathname === '/api/health') {
        sendJson(response, 200, {
          status: 'ok',
          database: 'sqlite',
          features: {
            cropAi: isGeminiConfigured(),
            officialMandiPrices: isMandiConfigured(),
          },
        })
        return
      }

      if (request.method === 'GET' && url.pathname === '/api/auth/me') {
        const user = getSessionUser(database, getCookie(request, 'krushi_session'))
        sendJson(response, 200, { user: user ? publicUser(user) : null })
        return
      }

      if (request.method === 'POST' && ['/api/auth/register', '/api/auth/login'].includes(url.pathname)) {
        if (!isSameOrigin(request)) {
          sendJson(response, 403, { error: 'Request origin is not allowed' })
          return
        }
        if (!allowAuthAttempt(request, url.pathname)) {
          sendJson(response, 429, { error: 'Too many account attempts. Wait 15 minutes and try again.' })
          return
        }
        const body = await readJson(request)
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(response, 400, { error: 'Request must be a JSON object' })
          return
        }
        const email = normalizeEmail(body.email)
        const password = body.password
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
            typeof password !== 'string' || password.length < 12 || password.length > 128) {
          sendJson(response, 400, { error: 'Enter a valid email and a password between 12 and 128 characters' })
          return
        }

        let user
        if (url.pathname === '/api/auth/register') {
          if (getRows(database, 'SELECT id FROM users WHERE email = ?', [email]).length > 0) {
            sendJson(response, 409, { error: 'An account with this email already exists' })
            return
          }
          const createdAt = new Date().toISOString()
          database.run('INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)', [
            email,
            hashPassword(password),
            createdAt,
          ])
          const [{ id }] = getRows(database, 'SELECT last_insert_rowid() AS id')
          user = { id, email }
        } else {
          const [account] = getRows(database, 'SELECT id, email, password_hash FROM users WHERE email = ?', [email])
          const passwordMatches = verifyPassword(password, account?.password_hash || dummyPasswordHash)
          if (!account || !passwordMatches) {
            sendJson(response, 401, { error: 'Email or password is incorrect' })
            return
          }
          user = { id: account.id, email: account.email }
        }

        const { token } = issueSession(database, user.id)
        saveDatabase()
        response.setHeader('set-cookie', sessionCookie(token))
        sendJson(response, url.pathname.endsWith('/register') ? 201 : 200, { user: publicUser(user) })
        return
      }

      if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
        if (!isSameOrigin(request)) {
          sendJson(response, 403, { error: 'Request origin is not allowed' })
          return
        }
        revokeSession(database, getCookie(request, 'krushi_session'))
        saveDatabase()
        response.setHeader('set-cookie', clearSessionCookie())
        sendJson(response, 200, { status: 'signed-out' })
        return
      }

      const sessionUser = url.pathname.startsWith('/api/')
        ? getSessionUser(database, getCookie(request, 'krushi_session'))
        : null
      if (url.pathname.startsWith('/api/') && !sessionUser) {
        sendJson(response, 401, { error: 'Sign in to access your farm data' })
        return
      }
      if (url.pathname.startsWith('/api/') &&
          ['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method) &&
          !isSameOrigin(request)) {
        sendJson(response, 403, { error: 'Request origin is not allowed' })
        return
      }

      if (request.method === 'POST' && url.pathname === '/api/recommendations/crops') {
        const body = await readJson(request)
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(response, 400, { error: 'Request must be a JSON object' })
          return
        }
        const ph = Number(body.ph)
        const budget = Number(body.budget)
        if (!['Kharif', 'Rabi', 'Zaid'].includes(body.season) || !validSoils.has(body.soil) || !validWaterOptions.has(body.water)) {
          sendJson(response, 400, { error: 'Choose a supported season, soil type, and water availability' })
          return
        }
        if (!Number.isFinite(ph) || ph < 3 || ph > 10 || !Number.isFinite(budget) || budget <= 0) {
          sendJson(response, 400, { error: 'Soil pH must be 3-10 and budget must be positive' })
          return
        }
        const recommendations = recommendCrops({ ...body, ph, budget })
        const record = persistRecord(database, sessionUser.id, 'crop-advisor', {
          input: { ...body, ph, budget },
          recommendations,
        })
        saveDatabase()
        sendJson(response, 200, {
          id: record.id,
          recommendations,
          source: 'prototype-rules',
          disclaimer: 'Rule-based demo only. Market figures are sample data and the location is not climate-adjusted; confirm with a local agricultural expert.',
        })
        return
      }

      if (request.method === 'POST' && url.pathname === '/api/investment-plans') {
        const body = await readJson(request)
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(response, 400, { error: 'Request must be a JSON object' })
          return
        }
        if (!validCrops.has(body.crop)) {
          sendJson(response, 400, { error: 'Choose a supported crop' })
          return
        }
        let plan
        try {
          plan = buildInvestmentPlan(body.crop, Number(body.acres))
        } catch (error) {
          sendJson(response, 400, { error: error.message })
          return
        }
        const record = persistRecord(database, sessionUser.id, 'investment-plan', plan)
        saveDatabase()
        sendJson(response, 201, { id: record.id, ...plan })
        return
      }

      if (request.method === 'GET' && url.pathname === '/api/investment-plans') {
        const rows = getRows(database, 'SELECT id, payload, created_at FROM farm_records WHERE user_id = ? AND type = ? ORDER BY id DESC LIMIT 25', [sessionUser.id, 'investment-plan'])
        sendJson(response, 200, {
          plans: rows.map((row) => ({
            id: row.id,
            ...JSON.parse(row.payload),
            createdAt: row.created_at,
          })),
        })
        return
      }

      const investmentMatch = url.pathname.match(/^\/api\/investment-plans\/(\d+)$/)
      if (investmentMatch && request.method === 'PATCH') {
        const id = Number(investmentMatch[1])
        const record = findRecord(database, sessionUser.id, id, 'investment-plan')
        if (!record) {
          sendJson(response, 404, { error: 'Investment plan not found' })
          return
        }
        const body = await readJson(request)
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(response, 400, { error: 'Request must be a JSON object' })
          return
        }
        const submitted = body.stages
        const originalNames = new Set(record.payload.stages.map((stage) => stage.stage))
        if (!Array.isArray(submitted) || submitted.length !== originalNames.size) {
          sendJson(response, 400, { error: 'Submit every investment stage to update the plan' })
          return
        }
        const amounts = new Map()
        for (const stage of submitted) {
          if (!originalNames.has(stage.stage) || !Number.isSafeInteger(stage.amount) || stage.amount < 0 || stage.amount > 1000000000) {
            sendJson(response, 400, { error: 'Investment stages must have a valid stage name and amount' })
            return
          }
          amounts.set(stage.stage, stage.amount)
        }
        if (amounts.size !== originalNames.size) {
          sendJson(response, 400, { error: 'Investment stages must not be duplicated' })
          return
        }
        const plan = {
          ...record.payload,
          stages: record.payload.stages.map((stage) => ({ ...stage, amount: amounts.get(stage.stage) })),
        }
        plan.total = plan.stages.reduce((sum, stage) => sum + stage.amount, 0)
        database.run('UPDATE farm_records SET payload = ? WHERE user_id = ? AND id = ?', [JSON.stringify(plan), sessionUser.id, id])
        saveDatabase()
        sendJson(response, 200, { id, ...plan })
        return
      }

      if (request.method === 'GET' && url.pathname === '/api/records') {
        const type = url.searchParams.get('type')
        if (type && !validRecordTypes.has(type)) {
          sendJson(response, 400, { error: 'Unsupported record type' })
          return
        }
        const rows = type
          ? getRows(database, 'SELECT id, type, payload, created_at FROM farm_records WHERE user_id = ? AND type = ? ORDER BY id DESC LIMIT 100', [sessionUser.id, type])
          : getRows(database, 'SELECT id, type, payload, created_at FROM farm_records WHERE user_id = ? AND type != ? ORDER BY id DESC LIMIT 100', [sessionUser.id, 'investment-plan'])
        sendJson(response, 200, {
          records: rows.map((row) => ({
            id: row.id,
            type: row.type,
            payload: JSON.parse(row.payload),
            createdAt: row.created_at,
          })),
        })
        return
      }

      if (request.method === 'POST' && url.pathname === '/api/records') {
        const body = await readJson(request)
        if (!body || typeof body !== 'object' || Array.isArray(body) ||
            !validRecordTypes.has(body.type) || !body.payload ||
            typeof body.payload !== 'object' || Array.isArray(body.payload)) {
          sendJson(response, 400, { error: 'A supported record type and object payload are required' })
          return
        }
        const record = persistRecord(database, sessionUser.id, body.type, body.payload)
        saveDatabase()
        sendJson(response, 201, record)
        return
      }

      if (request.method === 'POST' && url.pathname === '/api/crop-analysis') {
        if (!allowUserRequest(sessionUser.id, 'crop-analysis', 10, 10 * 60 * 1000)) {
          sendJson(response, 429, { error: 'Crop scan limit reached. Wait 10 minutes and try again.' })
          return
        }
        const body = await readJson(request)
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(response, 400, { error: 'Request must be a JSON object' })
          return
        }
        try {
          const analysis = await analyzeCropImage({
            imageData: body.imageData,
            mimeType: body.mimeType,
            cropName: body.cropName,
          })
          sendJson(response, 200, analysis)
        } catch (error) {
          sendJson(response, error.statusCode || 502, {
            error: error.statusCode ? error.message : 'Crop analysis failed',
          })
        }
        return
      }

      if (request.method === 'GET' && url.pathname === '/api/markets') {
        if (!allowUserRequest(sessionUser.id, 'markets', 30, 60 * 1000)) {
          sendJson(response, 429, { error: 'Market lookup limit reached. Wait a minute and try again.' })
          return
        }
        const crop = url.searchParams.get('crop')
        const state = url.searchParams.get('state')
        const market = url.searchParams.get('market') || ''
        try {
          sendJson(response, 200, await fetchMandiPrices({ crop, state, market }))
        } catch (error) {
          sendJson(response, error.statusCode || 502, {
            error: error.statusCode ? error.message : 'Market data request failed',
          })
        }
        return
      }

      if (request.method === 'GET' && url.pathname === '/api/weather') {
        const latitude = Number(url.searchParams.get('latitude'))
        const longitude = Number(url.searchParams.get('longitude'))
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
          sendJson(response, 400, { error: 'Valid latitude and longitude are required' })
          return
        }
        const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast')
        forecastUrl.search = new URLSearchParams({
          latitude: String(latitude),
          longitude: String(longitude),
          current: 'temperature_2m,relative_humidity_2m,precipitation',
          daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
          timezone: 'auto',
        }).toString()
        let weatherResponse
        try {
          weatherResponse = await fetch(forecastUrl)
        } catch {
          sendJson(response, 502, { error: 'Weather provider could not be reached' })
          return
        }
        if (!weatherResponse.ok) {
          sendJson(response, 502, { error: 'Weather provider is temporarily unavailable' })
          return
        }
        sendJson(response, 200, await weatherResponse.json())
        return
      }

      if (request.method === 'GET' && !url.pathname.startsWith('/api/') && serveBuiltClient(url.pathname, response)) {
        return
      }

      sendJson(response, 404, { error: 'API route not found' })
    } catch (error) {
      sendJson(response, error.statusCode || 500, {
        error: error.statusCode ? error.message : 'Unexpected API error',
      })
    }
  })

  return { server, database }
}

const isEntryPoint = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isEntryPoint) {
  const { server } = await createApiServer()
  const port = Number(process.env.PORT || 3001)
  const host = process.env.HOST || '127.0.0.1'
  server.listen(port, host, () => {
    console.log(`KRUSHI application listening on http://${host}:${port}`)
  })
}
