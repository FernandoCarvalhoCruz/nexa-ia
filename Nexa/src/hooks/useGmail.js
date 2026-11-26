import { useEffect, useState } from 'react'
import { GMAIL_SCOPE, googleFetch, useGoogleAuth } from '../lib/googleAuth'

// Gmail (somente leitura) usando o login Google compartilhado.
// Lê os e-mails recentes da caixa de entrada e dá uma nota de importância
// para cada um com regras simples (marcadores do Gmail + palavras-chave).

const API = 'https://gmail.googleapis.com/gmail/v1/users/me'
const LOOKBACK_DAYS = 3
const MAX_MESSAGES = 60

// Palavras-chave sem acento, em minúsculas
const RULES = [
  {
    tag: 'Jobs',
    weight: 3,
    words: ['entrevista', 'processo seletivo', 'vaga', 'candidatura', 'recrutamento', 'recrutador',
      'interview', 'application', 'job offer', 'proposta de emprego', 'oferta de emprego', 'teste tecnico']
  },
  {
    tag: 'Work',
    weight: 2,
    words: ['orcamento', 'proposta', 'contrato', 'reuniao', 'cliente', 'projeto', 'meeting',
      'briefing', 'entrega', 'aprovacao', 'invoice request']
  },
  {
    tag: 'Finance',
    weight: 2,
    words: ['fatura', 'boleto', 'pagamento', 'vencimento', 'cobranca', 'pix', 'transferencia',
      'invoice', 'payment', 'nota fiscal', 'imposto', 'receita federal']
  },
  {
    tag: 'Security',
    weight: 1,
    words: ['alerta de seguranca', 'security alert', 'novo login', 'new sign-in', 'senha alterada',
      'password changed', 'codigo de verificacao']
  }
]
const URGENT = ['urgente', 'prazo', 'ate amanha', 'ate hoje', 'asap', 'deadline', 'importante',
  'action required', 'acao necessaria', 'ultimo dia', 'last day', 'vence hoje']
const ASKS = ['?', 'poderia', 'consegue', 'aguardo', 'retorno', 'responder', 'confirmar', 'confirme',
  'can you', 'could you', 'please confirm', 'let me know', 'me avisa', 'disponibilidade']
const AUTOMATED = /no-?reply|newsletter|notifica|notification|mailer|marketing|news@|info@|hello@|updates?@/i

const TAG_ICON = {
  Jobs: 'bi-briefcase',
  Work: 'bi-kanban',
  Finance: 'bi-receipt',
  Security: 'bi-shield-lock',
  Personal: 'bi-person'
}

function plain(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

function decodeEntities(s) {
  const el = document.createElement('textarea')
  el.innerHTML = s || ''
  return el.value
}

function parseFrom(raw) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>/.exec(raw || '')
  if (m) return { name: m[1].trim() || m[2], email: m[2] }
  return { name: raw || 'Unknown', email: raw || '' }
}

function timeAgo(date) {
  const min = Math.round((Date.now() - date) / 60000)
  if (min < 60) return `${Math.max(1, min)}m ago`
  const h = Math.round(min / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'Yesterday' : `${d}d ago`
}

function score(msg) {
  const labels = new Set(msg.labelIds || [])
  const headers = Object.fromEntries(
    (msg.payload?.headers || []).map((h) => [h.name.toLowerCase(), h.value])
  )
  const from = parseFrom(headers.from)
  const subject = decodeEntities(headers.subject) || '(no subject)'
  // Remove caracteres invisíveis que e-mails de marketing usam como enchimento
  const snippet = decodeEntities(msg.snippet)
    .replace(/[͏­​-‏⁠﻿]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  const text = plain(`${subject} ${snippet}`)
  const automated = AUTOMATED.test(from.email) || Boolean(headers['list-unsubscribe'])

  let points = 0
  const reasons = []
  const add = (n, why) => {
    points += n
    if (why) reasons.push(why)
  }
  if (labels.has('STARRED')) add(4, 'Starred')
  if (labels.has('IMPORTANT')) add(2, 'Marked important by Gmail')
  if (labels.has('UNREAD')) points += 1
  if (labels.has('CATEGORY_PROMOTIONS')) points -= 5
  if (labels.has('CATEGORY_SOCIAL')) points -= 3
  if (labels.has('CATEGORY_FORUMS')) points -= 2
  if (labels.has('CATEGORY_UPDATES')) points -= 1
  if (automated) points -= 2

  let tag = null
  for (const rule of RULES) {
    if (rule.words.some((w) => text.includes(w))) {
      add(rule.weight, rule.tag)
      tag = tag || rule.tag
    }
  }
  if (URGENT.some((w) => text.includes(w))) add(2, 'Urgent wording')

  const personal = !automated && !labels.has('CATEGORY_PROMOTIONS') && !labels.has('CATEGORY_SOCIAL')
  if (personal) points += 1
  const asks = ASKS.some((w) => text.includes(w))
  const needsReply = personal && asks && points >= 2

  const date = new Date(Number(msg.internalDate))
  return {
    id: msg.id,
    threadId: msg.threadId,
    from: from.name,
    email: from.email,
    subject,
    snippet,
    date,
    time: timeAgo(date),
    unread: labels.has('UNREAD'),
    tag: tag || (personal ? 'Personal' : null),
    icon: TAG_ICON[tag || 'Personal'],
    score: points,
    priority: points >= 5 ? 'high' : points >= 3 ? 'medium' : 'low',
    reasons,
    needsReply,
    noise: points <= -2,
    link: `https://mail.google.com/mail/u/0/#all/${msg.threadId}`
  }
}

function summarize(mails) {
  const important = mails.filter((m) => m.score >= 3).sort((a, b) => b.score - a.score || b.date - a.date)
  const reply = important.filter((m) => m.needsReply)
  const fyi = mails
    .filter((m) => !m.needsReply && m.score >= 1 && ['Finance', 'Security', 'Jobs'].includes(m.tag))
    .sort((a, b) => b.date - a.date)
  const noise = mails.filter((m) => m.noise).length

  const byTag = {}
  for (const m of mails) if (m.tag) byTag[m.tag] = (byTag[m.tag] || 0) + 1

  const parts = []
  if (important.length === 0) parts.push('Quiet inbox — nothing stands out right now.')
  else parts.push(`${important.length} email${important.length > 1 ? 's' : ''} deserve your attention.`)
  if (reply.length) parts.push(`${reply.length} look${reply.length > 1 ? '' : 's'} like ${reply.length > 1 ? 'they need' : 'it needs'} a reply — top: “${reply[0].subject}” from ${reply[0].from}.`)
  if (byTag.Jobs) parts.push(`${byTag.Jobs} about jobs.`)
  if (byTag.Finance) parts.push(`${byTag.Finance} about money (bills, payments).`)
  if (noise) parts.push(`${noise} are promotions or newsletters you can skip.`)

  return { important, reply, fyi, noise, byTag, summary: parts.join(' ') }
}

async function fetchInbox() {
  const q = `in:inbox newer_than:${LOOKBACK_DAYS}d`
  const [list, inbox] = await Promise.all([
    googleFetch(`${API}/messages?${new URLSearchParams({ q, maxResults: String(MAX_MESSAGES) })}`),
    googleFetch(`${API}/labels/INBOX`)
  ])
  const ids = (list.messages || []).map((m) => m.id)
  const meta = new URLSearchParams({ format: 'metadata' })
  ;['From', 'Subject', 'Date', 'List-Unsubscribe'].forEach((h) => meta.append('metadataHeaders', h))

  const mails = []
  for (let i = 0; i < ids.length; i += 10) {
    const chunk = await Promise.all(
      ids.slice(i, i + 10).map((id) => googleFetch(`${API}/messages/${id}?${meta}`))
    )
    mails.push(...chunk.map(score))
  }
  return { mails, total: mails.length, unread: inbox.messagesUnread ?? 0, ...summarize(mails) }
}

// Cache por token: Dashboard e Inbox Pulse compartilham a mesma leitura
const cache = new Map()
function loadInbox(token, force) {
  if (force || !cache.has(token)) {
    const p = fetchInbox().catch((e) => {
      cache.delete(token)
      throw e
    })
    cache.set(token, p)
  }
  return cache.get(token)
}

export function useGmail() {
  const auth = useGoogleAuth()
  const granted = auth.scope.split(' ').includes(GMAIL_SCOPE)
  const [result, setResult] = useState({ token: null, data: null, error: null })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!auth.token || !granted) return
    let cancelled = false
    loadInbox(auth.token, reload > 0)
      .then((data) => !cancelled && setResult({ token: auth.token, data, error: null }))
      .catch((e) => {
        if (cancelled || e.message === 'expired') return
        setResult({ token: auth.token, data: null, error: e.message })
      })
    return () => {
      cancelled = true
    }
  }, [auth.token, granted, reload])

  const current = result.token === auth.token ? result : null
  let status
  if (!auth.configured) status = 'not-configured'
  else if (!auth.connected) status = auth.error ? 'error' : 'idle'
  else if (!granted) status = 'needs-permission'
  else if (!current) status = 'loading'
  else status = current.error ? 'error' : 'ready'

  return {
    ...auth,
    status,
    data: current?.data || null,
    error: current?.error || auth.error,
    refresh: () => setReload((n) => n + 1)
  }
}
