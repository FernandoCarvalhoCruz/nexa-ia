// Gera (e opcionalmente envia ao Cloudflare) os segredos do login do Nexa.
//
//   npm run auth:setup                       → só mostra os valores
//   npm run auth:setup -- --project nexa     → envia direto ao projeto "nexa"
//                                              do Cloudflare Pages (nada aparece na tela)
//
// A senha é pedida sem aparecer na tela e nunca é salva: só o hash (PBKDF2).

import { spawnSync } from 'node:child_process'
import { webcrypto as crypto } from 'node:crypto'
import readline from 'node:readline'

const ITER = 100000
const b64url = (b) => Buffer.from(b).toString('base64url')
const argIdx = process.argv.indexOf('--project')
const project = argIdx > -1 ? process.argv[argIdx + 1] : null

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

const username = (await ask('Username (letters, numbers, . _ @ -): ', false)).trim()
if (!/^[A-Za-z0-9._@-]{3,64}$/.test(username)) {
  console.error('Invalid username. Nothing was generated.')
  process.exit(1)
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
const secrets = {
  AUTH_USERNAME: username,
  AUTH_PASSWORD_HASH: `pbkdf2-sha256$${ITER}$${b64url(salt)}$${b64url(bits)}`,
  SESSION_SECRET: b64url(crypto.getRandomValues(new Uint8Array(48)))
}

if (project) {
  if (!/^[a-z0-9-]{1,58}$/.test(project)) {
    console.error('Invalid project name.')
    process.exit(1)
  }
  console.log(`\nSending secrets to Cloudflare Pages project "${project}"...`)
  for (const [name, value] of Object.entries(secrets)) {
    const r = spawnSync('npx', ['wrangler', 'pages', 'secret', 'put', name, '--project-name', project], {
      input: value,
      stdio: ['pipe', 'ignore', 'inherit'],
      shell: process.platform === 'win32'
    })
    if (r.status !== 0) {
      console.error(`Failed to set ${name}.`)
      process.exit(1)
    }
    console.log(`  ✓ ${name}`)
  }
  console.log('\nDone. Redeploy (or wait for the next deploy) for the new values to take effect.')
} else {
  console.log('\nAdd these as SECRETS in Cloudflare (Pages → Settings → Variables and Secrets → type: Secret):\n')
  for (const [k, v] of Object.entries(secrets)) console.log(`${k}=${v}`)
  console.log('\nDo not save these values in project files or send them in chat.')
}
