// Porteiro do Nexa no Cloudflare Pages: roda ANTES de qualquer arquivo ou API.
// Sem sessão válida, nada do app é entregue (nem o HTML, nem o JavaScript,
// nem as rotas /api). Só existem 2 rotas públicas: /login e /logout.

import {
  COOKIE,
  MAX_PASS_LEN,
  MAX_USER_LEN,
  SESSION_TTL_S,
  SHORT_TTL_S,
  b64url,
  burnTime,
  clearCookie,
  clearFailures,
  createSession,
  getCookie,
  isLocked,
  readSession,
  recordFailure,
  sessionCookie,
  timingSafeEqual,
  verifyPassword
} from '../server/auth.js'
import { secure } from '../server/headers.js'
import { PUBLIC_FILES, loginPage } from '../server/loginPage.js'

const USER_RE = /^[A-Za-z0-9._@-]{1,64}$/
const MAX_BODY = 2048

function configOk(env) {
  return (
    typeof env.AUTH_USERNAME === 'string' &&
    USER_RE.test(env.AUTH_USERNAME) &&
    typeof env.AUTH_PASSWORD_HASH === 'string' &&
    env.AUTH_PASSWORD_HASH.startsWith('pbkdf2-sha256$') &&
    typeof env.SESSION_SECRET === 'string' &&
    env.SESSION_SECRET.length >= 32 &&
    env.LOGIN_LIMITS &&
    typeof env.LOGIN_LIMITS.get === 'function'
  )
}

function newNonce() {
  return b64url(crypto.getRandomValues(new Uint8Array(16)))
}

function page(message, status = 200, extraHeaders = {}) {
  const nonce = newNonce()
  const res = new Response(loginPage({ nonce, message }), {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...extraHeaders }
  })
  return secure(res, { nonce })
}

function redirect(to, extraHeaders = {}, cookies = []) {
  const res = new Response(null, { status: 303, headers: { Location: to, ...extraHeaders } })
  for (const c of cookies) res.headers.append('Set-Cookie', c)
  return secure(res)
}

// Aviso de uso único ("você saiu", "sessão expirou") num cookie curto, em vez
// de ?m=... na URL — assim o aviso não aparece de novo ao recarregar nem para
// quem abre um link salvo sem nunca ter entrado.
const FLASH = '__Host-nexa_flash'
const FLASH_VALUES = ['bye', 'expired']
const flashCookie = (v) => `${FLASH}=${v}; Path=/; Max-Age=60; HttpOnly; Secure; SameSite=Strict`
const clearFlash = () => `${FLASH}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`

function plain(status, text) {
  return secure(
    new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  )
}

// Pedido veio do próprio site? (bloqueia CSRF: outro site enviando o formulário)
function sameOrigin(request, url) {
  const origin = request.headers.get('Origin')
  const site = request.headers.get('Sec-Fetch-Site')
  if (site && site !== 'same-origin') return false
  return origin === url.origin
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function handleLogin(request, env, url) {
  if (!sameOrigin(request, url)) return plain(403, 'Forbidden')
  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase()
  if (type !== 'application/x-www-form-urlencoded') return plain(415, 'Unsupported Media Type')
  const len = Number(request.headers.get('Content-Length') || 0)
  if (len > MAX_BODY) return plain(413, 'Payload Too Large')

  let form
  try {
    const raw = await request.text()
    if (raw.length > MAX_BODY) return plain(413, 'Payload Too Large')
    form = new URLSearchParams(raw)
  } catch {
    return page('error', 400)
  }

  // Validação no servidor (não confia no navegador)
  const username = String(form.get('username') || '').trim()
  const password = String(form.get('password') || '')
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  const validShape =
    USER_RE.test(username) &&
    username.length <= MAX_USER_LEN &&
    password.length >= 1 &&
    password.length <= MAX_PASS_LEN &&
    form.getAll('username').length === 1 &&
    form.getAll('password').length === 1 &&
    form.getAll('remember').length <= 1 &&
    [null, 'on'].includes(form.get('remember'))
  const remember = form.get('remember') === 'on'

  const limitUser = validShape ? username : 'invalid'
  if (await isLocked(env.LOGIN_LIMITS, ip, limitUser)) {
    await burnTime()
    return page('locked', 429, { 'Retry-After': '900' })
  }

  let ok = false
  if (validShape) {
    const userOk = timingSafeEqual(username.toLowerCase(), env.AUTH_USERNAME.toLowerCase())
    // Sempre calcula o hash (mesmo com usuário errado): o tempo de resposta
    // não revela se o usuário existe
    const passOk = await verifyPassword(password, env.AUTH_PASSWORD_HASH)
    ok = userOk && passOk
  } else {
    await burnTime()
  }

  if (!ok) {
    await recordFailure(env.LOGIN_LIMITS, ip, limitUser)
    await sleep(300 + Math.floor(Math.random() * 400))
    // Log sem senha nem usuário digitado — só o fato e o IP
    console.warn(JSON.stringify({ event: 'login_failed', ip }))
    return page('invalid', 401)
  }

  await clearFailures(env.LOGIN_LIMITS, ip, username)
  const ttl = remember ? SESSION_TTL_S : SHORT_TTL_S
  const token = await createSession(env.SESSION_SECRET, env.AUTH_USERNAME, Date.now(), ttl)
  console.log(JSON.stringify({ event: 'login_ok', ip, remember }))
  return redirect('/', { 'Set-Cookie': sessionCookie(token, remember) })
}

export async function onRequest(context) {
  const { request, env, next } = context
  const url = new URL(request.url)
  const method = request.method.toUpperCase()

  if (!configOk(env)) {
    // Falha fechada: sem configuração, ninguém entra. Sem detalhes na resposta.
    console.error(JSON.stringify({ event: 'auth_misconfigured' }))
    return plain(503, 'Service unavailable')
  }

  // ---- rotas públicas ----
  // Só o fundo da tela de login e o ícone do site (caminhos exatos, só leitura)
  if (PUBLIC_FILES.has(url.pathname)) {
    if (method !== 'GET' && method !== 'HEAD') return plain(405, 'Method Not Allowed')
    const res = await next()
    return secure(res, { cache: res.status === 200 ? 'public, max-age=86400' : 'no-store' })
  }

  if (url.pathname === '/login') {
    if (method === 'POST') {
      try {
        return await handleLogin(request, env, url)
      } catch {
        console.error(JSON.stringify({ event: 'login_error' }))
        return page('error', 500)
      }
    }
    if (method !== 'GET' && method !== 'HEAD') return plain(405, 'Method Not Allowed')
    // Já logado? vai direto para o app
    const s = await readSession(env.SESSION_SECRET, getCookie(request, COOKIE))
    if (s) return redirect('/')
    // Aviso só se veio o cookie de uso único; ele é apagado nesta mesma resposta
    const flash = getCookie(request, FLASH)
    const res = page(FLASH_VALUES.includes(flash) ? flash : '')
    if (flash !== null) res.headers.append('Set-Cookie', clearFlash())
    return res
  }

  if (url.pathname === '/logout') {
    if (method !== 'POST') return plain(405, 'Method Not Allowed')
    if (!sameOrigin(request, url)) return plain(403, 'Forbidden')
    return redirect('/login', {}, [clearCookie(), flashCookie('bye')])
  }

  // ---- todo o resto exige sessão ----
  const session = await readSession(env.SESSION_SECRET, getCookie(request, COOKIE))
  if (!session) {
    const hadCookie = Boolean(getCookie(request, COOKIE))
    const wantsHtml =
      (method === 'GET' || method === 'HEAD') &&
      !url.pathname.startsWith('/api/') &&
      (request.headers.get('Accept') || '').includes('text/html')
    if (wantsHtml) {
      return redirect('/login', {}, hadCookie ? [clearCookie(), flashCookie('expired')] : [])
    }
    const res = plain(401, 'Unauthorized')
    if (hadCookie) res.headers.append('Set-Cookie', clearCookie())
    return res
  }

  // O app só lê (GET). Escrita só nas rotas da API que declararem isso.
  if (!['GET', 'HEAD'].includes(method)) return plain(405, 'Method Not Allowed')

  const res = await next()
  const immutable = url.pathname.startsWith('/assets/') && res.status === 200
  return secure(res, { cache: immutable ? 'private, max-age=31536000, immutable' : 'no-store' })
}
