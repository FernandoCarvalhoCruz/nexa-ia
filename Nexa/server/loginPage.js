// Página de login (HTML gerado no servidor), com o visual do projeto
// "Login-Page---With-javaScript": fundo das montanhas, cartão de vidro,
// fonte Poppins e botão branco arredondado.
//
// Do projeto antigo veio SÓ o visual. A lógica antiga guardava usuário e
// senha em texto no localStorage — aqui quem confere é o servidor.
// As mensagens são fixas (sem dados do usuário na página), então não há XSS.
// Script e CSS inline usam um "nonce" sorteado a cada resposta (exigido pelo CSP).

export const LOGIN_BG = '/auth/login-bg.jpg'
// Arquivos que podem abrir SEM login (só imagens da tela de login e o ícone)
export const PUBLIC_FILES = new Set([LOGIN_BG, '/auth/icon-32.png', '/auth/icon-192.png'])

const MESSAGES = {
  invalid: 'Invalid username or password.',
  locked: 'Too many attempts. Try again later.',
  error: 'Something went wrong. Try again.',
  expired: 'Your session ended. Please sign in again.',
  bye: 'You have signed out.'
}

export function loginPage({ nonce, message = '' }) {
  const msg = MESSAGES[message] || ''
  const isInfo = message === 'bye' || message === 'expired'
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>NEXA · Login</title>
<link rel="icon" type="image/png" sizes="32x32" href="/auth/icon-32.png">
<link rel="apple-touch-icon" href="/auth/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap">
<style nonce="${nonce}">
  * { padding: 0; margin: 0; box-sizing: border-box; font-family: "Poppins", sans-serif; }
  body {
    display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 16px;
    background: #1c2a33 url(${LOGIN_BG}) no-repeat center / cover;
  }
  .wrapper {
    width: 100%; max-width: 350px; background-color: transparent;
    border: 2px solid rgba(255, 255, 255, 0.2); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
    box-shadow: 0 0 10px rgba(0, 0, 0, 0.2); color: #fff; border-radius: 20px; padding: 30px 40px;
  }
  .wrapper h1 { font-size: 36px; text-align: center; }
  .brand { text-align: center; font-size: 13px; letter-spacing: .2em; text-transform: uppercase; opacity: .85; margin-bottom: 4px; }
  .wrapper .input-box { width: 100%; height: 50px; margin: 30px 0; }
  .input-box input {
    width: 100%; height: 100%; background: transparent; outline: none;
    border: 2px solid rgba(255, 255, 255, 0.2); border-radius: 40px; color: #fff; padding: 20px; font-size: 15px;
  }
  .input-box input::placeholder { color: #fff; }
  .input-box input:focus { border-color: rgba(255, 255, 255, 0.6); }
  .input-box input[aria-invalid="true"] { border-color: #ff8a9a; }
  .wrapper .remember { display: flex; font-size: 14px; margin: -15px 0 15px; }
  .remember label { cursor: pointer; }
  .remember label input { accent-color: #fff; margin-right: 3px; }
  .wrapper .btn {
    width: 100%; height: 45px; background: #fff; border: none; outline: none; border-radius: 40px;
    box-shadow: 0 0 10px rgba(0, 0, 0, .1); cursor: pointer; font-size: 16px; color: #333; font-weight: 600;
  }
  .wrapper .btn[disabled] { opacity: .7; cursor: progress; }
  .msg { margin-top: 18px; font-size: 13.5px; text-align: center; padding: 8px 12px; border-radius: 40px;
    background: rgba(0, 0, 0, .25); }
  .msg.err { color: #ffd0d6; }
  .msg.info { color: #e6f0ff; }
  .hint { color: #ffd0d6; font-size: 13px; text-align: center; min-height: 20px; margin-top: 10px; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
</head>
<body>
<main class="wrapper">
  <p class="brand">Nexa</p>
  <h1>Login</h1>
  ${msg ? `<p class="msg ${isInfo ? 'info' : 'err'}" role="alert">${msg}</p>` : ''}
  <form method="post" action="/login" id="f" novalidate autocomplete="on">
    <div class="input-box">
      <label class="sr-only" for="u">Username</label>
      <input id="u" name="username" type="text" placeholder="Username" autocomplete="username" required
        maxlength="64" autocapitalize="none" spellcheck="false" autofocus>
    </div>
    <div class="input-box">
      <label class="sr-only" for="p">Password</label>
      <input id="p" name="password" type="password" placeholder="Password" autocomplete="current-password"
        required maxlength="256">
    </div>
    <div class="remember">
      <label><input type="checkbox" name="remember" value="on"> Remember me</label>
    </div>
    <button type="submit" class="btn" id="b">Login</button>
    <p class="hint" id="hint" aria-live="polite"></p>
  </form>
</main>
<script nonce="${nonce}">
  // Validação no navegador (só conforto — o servidor valida tudo de novo)
  // e bloqueio do botão durante o envio (evita envio duplo).
  (function () {
    var f = document.getElementById('f'), u = document.getElementById('u'),
        p = document.getElementById('p'), b = document.getElementById('b'),
        hint = document.getElementById('hint'), sending = false;
    f.addEventListener('submit', function (e) {
      if (sending) { e.preventDefault(); return; }
      var user = u.value.trim(), problem = '';
      u.setAttribute('aria-invalid', 'false'); p.setAttribute('aria-invalid', 'false');
      if (!/^[A-Za-z0-9._@-]{1,64}$/.test(user)) { problem = 'Enter a valid username.'; u.setAttribute('aria-invalid', 'true'); }
      else if (!p.value || p.value.length > 256) { problem = 'Enter your password.'; p.setAttribute('aria-invalid', 'true'); }
      if (problem) { e.preventDefault(); hint.textContent = problem; return; }
      u.value = user; hint.textContent = '';
      sending = true; b.disabled = true; b.textContent = 'Signing in…';
    });
  })();
</script>
</body>
</html>`
}
