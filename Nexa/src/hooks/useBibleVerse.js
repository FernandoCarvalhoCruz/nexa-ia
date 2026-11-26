import { useEffect, useState } from 'react'

// Versículo do dia no topo do Dashboard — troca a cada 1 hora.
// Lista escolhida de versículos de ânimo (a API "aleatória" traz trechos
// soltos sem sentido fora do contexto). O texto vem da bible-api.com
// (World English Bible, domínio público) e fica guardado no navegador.

const VERSES = [
  'Joshua 1:9',
  'Philippians 4:13',
  'Isaiah 40:31',
  'Proverbs 3:5-6',
  'Jeremiah 29:11',
  'Psalm 23:1',
  'Romans 8:28',
  'Matthew 6:33',
  'Psalm 46:1',
  'Isaiah 41:10',
  '2 Timothy 1:7',
  'Proverbs 16:3',
  'Galatians 6:9',
  'Colossians 3:23',
  'Psalm 37:5',
  'Matthew 11:28',
  'John 14:27',
  'Romans 12:12',
  '1 Corinthians 16:13',
  'Psalm 118:24',
  'Lamentations 3:22-23',
  'Proverbs 4:23',
  'James 1:5',
  'Hebrews 11:1',
  'Psalm 27:1',
  'John 16:33',
  'Psalm 119:105',
  'Proverbs 21:5',
  'Ecclesiastes 9:10',
  'Psalm 90:12'
]

const HOUR = 3600 * 1000
const CACHE_KEY = 'nexa.verses.v1'
const FALLBACK = { text: 'Discipline today, freedom tomorrow.', reference: 'Nexa' }

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}
  } catch {
    return {}
  }
}

function writeCache(ref, verse) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ...readCache(), [ref]: verse }))
  } catch {
    /* ignora */
  }
}

// A mesma hora mostra o mesmo versículo; a lista dá a volta em ~30 horas
const refForHour = (t) => VERSES[Math.floor(t / HOUR) % VERSES.length]

function clean(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/^[“"]|[”"]$/g, '')
    .trim()
}

export function useBibleVerse() {
  const [ref, setRef] = useState(() => refForHour(Date.now()))
  const [fetched, setFetched] = useState({}) // ref -> versículo baixado agora

  // Troca exatamente na virada de cada hora
  useEffect(() => {
    let timer
    const schedule = () => {
      const wait = HOUR - (Date.now() % HOUR) + 1000
      timer = setTimeout(() => {
        setRef(refForHour(Date.now()))
        schedule()
      }, wait)
    }
    schedule()
    return () => clearTimeout(timer)
  }, [])

  const cached = readCache()[ref]

  useEffect(() => {
    if (readCache()[ref]) return // já guardado: não chama a API
    let cancelled = false
    fetch(`https://bible-api.com/${encodeURIComponent(ref)}?translation=web`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        const v = { text: clean(data.text), reference: data.reference || ref }
        if (!v.text) throw new Error('empty')
        writeCache(ref, v)
        if (!cancelled) setFetched((f) => ({ ...f, [ref]: v }))
      })
      .catch(() => {
        /* sem internet ou API fora do ar: fica a frase padrão */
      })
    return () => {
      cancelled = true
    }
  }, [ref])

  return cached || fetched[ref] || FALLBACK
}
