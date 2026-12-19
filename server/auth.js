import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const sessionLifetimeMs = 14 * 24 * 60 * 60 * 1000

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

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

export function hashPassword(password) {
  const salt = randomBytes(16)
  const derivedKey = scryptSync(password, salt, 64)
  return `${salt.toString('base64url')}:${derivedKey.toString('base64url')}`
}

export function verifyPassword(password, storedHash) {
  const [saltText, hashText] = String(storedHash || '').split(':')
  if (!saltText || !hashText) return false
  try {
    const salt = Buffer.from(saltText, 'base64url')
    const expected = Buffer.from(hashText, 'base64url')
    const actual = scryptSync(password, salt, expected.length)
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

export function issueSession(database, userId, now = new Date()) {
  const token = randomBytes(32).toString('base64url')
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const expiresAt = new Date(now.getTime() + sessionLifetimeMs).toISOString()
  database.run('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)', [
    tokenHash,
    userId,
    expiresAt,
    now.toISOString(),
  ])
  return { token, expiresAt }
}

export function getSessionUser(database, token, now = new Date()) {
  if (!token || token.length > 128) return null
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const [user] = getRows(
    database,
    `SELECT users.id, users.email
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
    [tokenHash, now.toISOString()]
  )
  return user || null
}

export function revokeSession(database, token) {
  if (!token || token.length > 128) return
  const tokenHash = createHash('sha256').update(token).digest('hex')
  database.run('DELETE FROM sessions WHERE token_hash = ?', [tokenHash])
}

export function getCookie(request, name) {
  const cookieHeader = request.headers.cookie || ''
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue
    try {
      return decodeURIComponent(part.slice(separator + 1).trim())
    } catch {
      return null
    }
  }
  return null
}

export function sessionCookie(token, { secure = process.env.NODE_ENV === 'production' } = {}) {
  return `krushi_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionLifetimeMs / 1000}${secure ? '; Secure' : ''}`
}

export function clearSessionCookie({ secure = process.env.NODE_ENV === 'production' } = {}) {
  return `krushi_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`
}
