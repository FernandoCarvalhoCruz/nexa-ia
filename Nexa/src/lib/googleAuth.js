import { useCallback, useEffect, useSyncExternalStore } from 'react'

// Login Google compartilhado (Agenda + Planilhas), somente leitura.
// O Client ID vem de .env.local (VITE_GOOGLE_CLIENT_ID) ou da janela de
// configuração do app (salvo no navegador). Passo a passo no README.

const ENV_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
const CLIENT_ID_KEY = 'nexa.gcal.clientId'
const TOKEN_KEY = 'nexa.google.token'
const GIS_SRC = 'https://accounts.google.com/gsi/client'

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'

export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  GMAIL_SCOPE
]

export function isValidClientId(id) {
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(id.trim())
}

function readClientId() {
  if (ENV_CLIENT_ID) return ENV_CLIENT_ID
  try {
    return localStorage.getItem(CLIENT_ID_KEY) || ''
  } catch {
    return ''
  }
}

function readToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY))
    if (t && t.expiresAt > Date.now()) return t
  } catch {
    /* ignora */
  }
  return null
}

// ---- store simples compartilhado entre todos os componentes ----

let state = {
  clientId: readClientId(),
  token: readToken(), // { accessToken, expiresAt, scope }
  error: null
}
const listeners = new Set()
const sessionEndListeners = new Set()

export function onGoogleSessionEnd(listener) {
  sessionEndListeners.add(listener)
  return () => sessionEndListeners.delete(listener)
}

function setState(patch) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

let gisPromise
export function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = GIS_SRC
      s.async = true
      s.onload = resolve
      s.onerror = () => {
        gisPromise = null
        reject(new Error('Não foi possível carregar o login do Google'))
      }
      document.head.appendChild(s)
    })
  }
  return gisPromise
}

export function hasScope(scope) {
  return Boolean(state.token?.scope?.split(' ').includes(scope))
}

export async function connectGoogle(idOverride) {
  const id = typeof idOverride === 'string' ? idOverride : state.clientId
  if (!id) return
  setState({ error: null })
  try {
    await loadGis()
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: id,
      scope: SCOPES.join(' '),
      include_granted_scopes: true,
      callback: (resp) => {
        if (resp.error) {
          setState({ error: `Google: ${resp.error_description || resp.error}` })
          return
        }
        const token = {
          accessToken: resp.access_token,
          expiresAt: Date.now() + (resp.expires_in - 60) * 1000,
          scope: resp.scope || ''
        }
        try {
          sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token))
        } catch {
          /* ignora */
        }
        setState({ token })
      },
      error_callback: (err) => {
        const msg =
          err?.type === 'popup_closed'
            ? 'The Google window was closed before finishing.'
            : err?.type === 'popup_failed_to_open'
              ? 'The browser blocked the Google pop-up. Allow pop-ups for this site.'
              : `Google sign-in failed (${err?.type || 'unknown'}).`
        setState({ error: msg })
      }
    })
    client.requestAccessToken()
  } catch (e) {
    setState({ error: e.message })
  }
}

// Chamado quando a API responde 401 (token vencido)
export function expireGoogleToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignora */
  }
  setState({ token: null })
  sessionEndListeners.forEach((listener) => listener())
}

export function disconnectGoogle() {
  const t = state.token?.accessToken
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t)
  expireGoogleToken()
}

export function setGoogleClientId(id) {
  const clean = id.trim()
  try {
    if (clean) localStorage.setItem(CLIENT_ID_KEY, clean)
    else localStorage.removeItem(CLIENT_ID_KEY)
  } catch {
    /* ignora */
  }
  setState({ clientId: clean, error: null })
}

// Faz uma chamada autenticada a uma API do Google
export async function googleFetch(url) {
  const token = state.token?.accessToken
  if (!token) throw new Error('not-connected')
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (r.status === 401) {
    expireGoogleToken()
    throw new Error('expired')
  }
  if (!r.ok) {
    let detail = ''
    try {
      detail = (await r.json())?.error?.message || ''
    } catch {
      /* ignora */
    }
    throw new Error(`Google respondeu ${r.status}${detail ? `: ${detail}` : ''}`)
  }
  return r.json()
}

export function useGoogleAuth() {
  const snap = useSyncExternalStore(subscribe, () => state)

  // Pré-carrega o script do Google para o pop-up abrir direto no clique
  useEffect(() => {
    loadGis().catch(() => {})
  }, [])

  const connect = useCallback((id) => connectGoogle(id), [])

  return {
    token: snap.token?.accessToken || null,
    scope: snap.token?.scope || '',
    connected: Boolean(snap.token),
    configured: Boolean(snap.clientId),
    clientId: snap.clientId,
    clientIdFromEnv: Boolean(ENV_CLIENT_ID),
    error: snap.error,
    connect,
    disconnect: disconnectGoogle,
    setClientId: setGoogleClientId
  }
}
