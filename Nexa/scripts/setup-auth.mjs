// Gera os segredos do login do Nexa. Uso:  npm run auth:setup
//
// Pede a senha sem mostrar na tela, e imprime:
//   AUTH_PASSWORD_HASH  → hash PBKDF2 (a senha em si nunca é salva)
//   SESSION_SECRET      → chave aleatória que assina as sessões
// Cole esses valores como SEGREDOS no Cloudflare (não em arquivos do projeto).

import { webcrypto as crypto } from 'node:crypto'
import readline from 'node:readline'

const ITER = 100000
const b64url = (b) => Buffer.from(b).toString('base64url')

function ask(question, hidden) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (hidden) {
      rl._writeToOutput = (s) => {
        if (s.includes(question)) process.stdout.write(question)
        else process.stdout.write('*')
      }
    }
    rl.question(question, (a) => {
      rl.close()
      if (hidden) process.stdout.write('\n')
      resolve(a)
    })
  })
}

function strength(p) {
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length
  if (p.length < 14) return 'must be at least 14 characters'
  if (kinds < 3) return 'mix at least 3 of: lowercase, uppercase, numbers, symbols'
  if (/^(.)\1+$/.test(p) || /password|senha|nexa|123456|qwerty/i.test(p)) return 'too easy to guess'
  return null
}

const pass1 = await ask('New password: ', true)
const problem = strength(pass1)
if (problem) {
  console.error(`\nWeak password: ${problem}. Nothing was generated.`)
  process.exit(1)
}
const pass2 = await ask('Repeat password: ', true)
if (pass1 !== pass2) {
  console.error('\nPasswords do not match. Nothing was generated.')
  process.exit(1)
}

const salt = crypto.getRandomValues(new Uint8Array(16))
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass1), 'PBKDF2', false, ['deriveBits'])
const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256)
const hash = `pbkdf2-sha256$${ITER}$${b64url(salt)}$${b64url(bits)}`
const secret = b64url(crypto.getRandomValues(new Uint8Array(48)))

console.log('\nAdd these as SECRETS in Cloudflare (Pages → Settings → Variables and Secrets → type: Secret):\n')
console.log(`AUTH_PASSWORD_HASH=${hash}`)
console.log(`SESSION_SECRET=${secret}`)
console.log('\nAlso add AUTH_USERNAME (your login name) and bind a KV namespace as LOGIN_LIMITS.')
console.log('Do not save these values in project files or send them in chat.')
