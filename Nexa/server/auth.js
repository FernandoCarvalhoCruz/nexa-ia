// Núcleo de autenticação do Nexa (roda no Cloudflare, nunca no navegador).
//
// • Senha: só o HASH fica guardado (PBKDF2-SHA256 + salt aleatório), como
//   segredo do Cloudflare (AUTH_PASSWORD_HASH). A senha em texto nunca é salva.
// • Sessão: token assinado com HMAC-SHA256 (SESSION_SECRET), dentro de um
//   cookie HttpOnly + Secure + SameSite=Strict com prefixo __Host-.
// • Força bruta: tentativas erradas contadas por IP e por usuário no KV
//   (LOGIN_LIMITS), com bloqueio temporário.

const enc = new TextEncoder()

export const COOKIE = '__Host-nexa_session'
export const SESSION_TTL_S = 7 * 24 * 3600 // "Remember me" marcado: 7 dias
export const SHORT_TTL_S = 12 * 3600 // sem "Remember me": até fechar o navegador (máx. 12h)
export const MAX_USER_LEN = 64
export const MAX_PASS_LEN = 256

// ---------- utilitários ----------

export function b64url(bytes) {
  let s = ''
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromB64url(str) {
  if (!/^[A-Za-z0-9_-]*$/.test(str)) throw new Error('bad b64')
  const s = str.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

// Comparação em tempo constante (não vaza, pelo tempo, quantos bytes batem)
export function timingSafeEqual(a, b) {
  const x = a instanceof Uint8Array ? a : enc.encode(a)
  const y = b instanceof Uint8Array ? b : enc.encode(b)
  let diff = x.length ^ y.length
  const n = Math.max(x.length, y.length)
  for (let i = 0; i < n; i++) diff |= (x[i % x.length] || 0) ^ (y[i % y.length] || 0)
  return diff === 0
}

// ---------- senha (PBKDF2) ----------
// Formato do hash: pbkdf2-sha256$<iterações>$<salt b64url>$<hash b64url>

export async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits'
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256
  )
  return new Uint8Array(bits)
}

export async function hashPassword(password, iterations = 100000) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await pbkdf2(password, salt, iterations)
  return `pbkdf2-sha256$${iterations}$${b64url(salt)}$${b64url(hash)}`
}

// Hash "falso" usado quando o usuário não confere, para o tempo de resposta
// ser igual (não revela se o usuário existe)
const DUMMY = { iterations: 100000, salt: new Uint8Array(16) }

export async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256') return false
  const iterations = Number(parts[1])
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 100000) return false
  let salt, expected
  try {
    salt = fromB64url(parts[2])
    expected = fromB64url(parts[3])
  } catch {
    return false
  }
  const got = await pbkdf2(password, salt, iterations)
  return timingSafeEqual(got, expected)
}

export async function burnTime() {
  await pbkdf2('x', DUMMY.salt, DUMMY.iterations)
}

// ---------- sessão (token assinado) ----------

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify'
  ])
}

export async function createSession(secret, user, now = Date.now(), ttl = SESSION_TTL_S) {
  const payload = {
    sub: user,
    iat: Math.floor(now / 1000),
    exp: Math.floor(now / 1000) + ttl,
    jti: b64url(crypto.getRandomValues(new Uint8Array(12)))
  }
  const body = b64url(enc.encode(JSON.stringify(payload)))
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body))
  return `v1.${body}.${b64url(sig)}`
}

export async function readSession(secret, token, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 512) return null
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'v1') return null
  let sig, payload
  try {
    sig = fromB64url(parts[2])
    // crypto.subtle.verify compara em tempo constante
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), sig, enc.encode(parts[1]))
    if (!ok) return null
    payload = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])))
  } catch {
    return null
  }
  const t = Math.floor(now / 1000)
  if (typeof payload?.sub !== 'string' || typeof payload.exp !== 'number') return null
  if (payload.exp <= t || payload.iat > t + 60) return null
  return payload
}

// persistent=false → cookie de sessão (some ao fechar o navegador)
export function sessionCookie(token, persistent = true) {
  const age = persistent ? `; Max-Age=${SESSION_TTL_S}` : ''
  return `${COOKIE}=${token}; Path=/${age}; HttpOnly; Secure; SameSite=Strict`
}

export function clearCookie() {
  return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`
}

export function getCookie(request, name) {
  const header = request.headers.get('Cookie') || ''
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i > -1 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
  return null
}

// ---------- limite de tentativas (KV) ----------
// Por IP: 5 erros em 15 min → bloqueia aquele IP por 15 min.
// Por usuário: 50 erros em 1h (somando todos os IPs) → bloqueia 1h.
// O limite por usuário é mais alto de propósito: se fosse baixo, qualquer um
// que soubesse o usuário poderia trancar o dono do lado de fora. Com uma senha
// forte (14+ caracteres), 50 tentativas/hora não chegam nem perto de adivinhar.

export const LIMITS = {
  ip: { max: 5, windowS: 15 * 60 },
  user: { max: 50, windowS: 60 * 60 }
}

async function sha256Hex(s) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(s))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// As chaves do KV guardam só um hash (sem IP ou usuário em texto)
async function limitKeys(ip, user) {
  return {
    ip: `fail:ip:${await sha256Hex(ip)}`,
    user: `fail:user:${await sha256Hex(user.toLowerCase())}`
  }
}

export async function isLocked(kv, ip, user) {
  const k = await limitKeys(ip, user)
  const [a, b] = await Promise.all([kv.get(k.ip), kv.get(k.user)])
  return Number(a || 0) >= LIMITS.ip.max || Number(b || 0) >= LIMITS.user.max
}

export async function recordFailure(kv, ip, user) {
  const k = await limitKeys(ip, user)
  const [a, b] = await Promise.all([kv.get(k.ip), kv.get(k.user)])
  await Promise.all([
    kv.put(k.ip, String(Number(a || 0) + 1), { expirationTtl: LIMITS.ip.windowS }),
    kv.put(k.user, String(Number(b || 0) + 1), { expirationTtl: LIMITS.user.windowS })
  ])
}

export async function clearFailures(kv, ip, user) {
  const k = await limitKeys(ip, user)
  await kv.delete(k.ip)
}
