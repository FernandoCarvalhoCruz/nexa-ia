// Extrai vagas dos e-mails de alerta (LinkedIn, Indeed, Gupy).
// Esses sites não têm API pública, mas mandam alertas por e-mail com o link
// de cada vaga — o Nexa lê esses e-mails (Gmail, somente leitura).

export const ALERT_QUERY =
  'newer_than:14d from:(jobalerts-noreply@linkedin.com OR jobs-noreply@linkedin.com OR ' +
  'jobs-listings@linkedin.com OR indeed.com OR indeedemail.com OR gupy.io OR gupy.com.br OR ' +
  'seek.com.au OR seek.co.nz OR seek.com)'

const INDEED_COUNTRY = { br: 'BR', au: 'AU', nz: 'NZ', uk: 'UK', ca: 'CA', www: 'US' }

const SOURCES = [
  {
    name: 'LinkedIn',
    // linkedin.com/comm/jobs/view/123 ou /jobs/view/123
    match: (url) => {
      const m = /linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/.exec(url)
      return m && { key: m[1], url: `https://www.linkedin.com/jobs/view/${m[1]}/` }
    }
  },
  {
    name: 'Indeed',
    // ...indeed.com/rc/clk?jk=abc ou /viewjob?jk=abc
    match: (url) => {
      if (!/indeed\./.test(url)) return null
      const m = /[?&]jk=([\w]+)/.exec(url)
      if (!m) return null
      const sub = /\b(br|au|nz|uk|ca|www)\.indeed\.com/.exec(url)?.[1]
      const country = INDEED_COUNTRY[sub] || null
      const host = sub ? `${sub}.indeed.com` : 'www.indeed.com'
      return { key: m[1], url: `https://${host}/viewjob?jk=${m[1]}`, country }
    }
  },
  {
    name: 'Seek',
    // seek.com.au/job/123, au.seek.com/job/123, seek.co.nz/job/123
    match: (url) => {
      const m = /(seek\.com\.au|au\.seek\.com|seek\.co\.nz|nz\.seek\.com)\/job\/(\d+)/.exec(url)
      if (!m) return null
      const nz = /nz/.test(m[1])
      return {
        key: m[2],
        url: `https://www.seek.${nz ? 'co.nz' : 'com.au'}/job/${m[2]}`,
        country: nz ? 'NZ' : 'AU'
      }
    }
  },
  {
    name: 'Gupy',
    // empresa.gupy.io/jobs/123
    match: (url) => {
      const m = /([\w-]+)\.gupy\.io\/jobs?\/(\d+)/.exec(url)
      return m && { key: `${m[1]}-${m[2]}`, url: `https://${m[1]}.gupy.io/jobs/${m[2]}`, country: 'BR' }
    }
  }
]

const NOISE =
  /^(ver vaga|view job|candidatar|apply|see all|ver todas|ver mais|easy apply|candidatura simplificada|seja um|be an early|be among|\d+ (candidat|applicant|ex-?funcion|connection|conex)|promovida|promoted|recrutando ativamente|actively recruiting|novo$|new$)/i

function clean(s) {
  return (s || '')
    .replace(/[͏­​-‏⁠﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Texto de um elemento com uma linha por nó de texto (textContent cola tudo)
function lines(el) {
  const out = []
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const t = clean(walker.currentNode.nodeValue)
    if (t) out.push(t)
  }
  return out
}

// Sobe na árvore até achar o "cartão" da vaga (bloco com um pouco mais de texto)
function cardLines(a, title) {
  let el = a.parentElement
  for (let i = 0; el && i < 6; i++, el = el.parentElement) {
    const ls = lines(el)
    const len = ls.join(' ').length
    if (len > title.length + 8 && len < 400) return ls.filter((l) => l !== title)
  }
  return []
}

function splitMeta(ls) {
  const parts = ls
    .flatMap((l) => l.split(/·|•|\||\s-\s/))
    .map((p) => clean(p))
    .filter((p) => p && !NOISE.test(p) && p.length < 80)
  return { company: parts[0] || '', location: parts[1] || '' }
}

export function parseAlertHtml(html, received) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const jobs = new Map()

  for (const a of doc.querySelectorAll('a[href]')) {
    let href = a.getAttribute('href')
    try {
      href = decodeURIComponent(href)
    } catch {
      /* mantém */
    }
    for (const src of SOURCES) {
      const hit = src.match(href)
      if (!hit) continue
      const text = clean(a.textContent)
      const job = jobs.get(hit.key) || {
        id: `alert-${src.name}-${hit.key}`,
        url: hit.url,
        source: src.name,
        country: hit.country || null
      }
      // O link com mais texto (que não seja "Ver vaga") costuma ser o título
      if (text.length > 3 && !NOISE.test(text) && text.length > (job.title?.length || 0) && text.length < 140) {
        job.title = text
        Object.assign(job, splitMeta(cardLines(a, text)))
      }
      jobs.set(hit.key, job)
      break
    }
  }

  return [...jobs.values()]
    .filter((j) => j.title)
    .map((j) => ({ ...j, received }))
}

// Corpo HTML de uma mensagem do Gmail (format=full)
export function htmlFromMessage(msg) {
  const parts = [msg.payload]
  while (parts.length) {
    const p = parts.shift()
    if (p?.mimeType === 'text/html' && p.body?.data) {
      const b64 = p.body.data.replace(/-/g, '+').replace(/_/g, '/')
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      return new TextDecoder('utf-8').decode(bytes)
    }
    if (p?.parts) parts.push(...p.parts)
  }
  return ''
}
