import { useEffect, useState } from 'react'
import { isValidClientId } from '../hooks/useGoogleCalendar'

export default function GoogleSetupModal({ initialId = '', onSave, onClose }) {
  const [id, setId] = useState(initialId)
  const [touched, setTouched] = useState(false)
  const origin = window.location.origin
  const valid = isValidClientId(id)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  function handleSubmit(e) {
    e.preventDefault()
    setTouched(true)
    if (valid) onSave(id.trim())
  }

  return (
    <div className='modal_backdrop' onClick={onClose}>
      <form
        className='modal'
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        role='dialog'
        aria-modal='true'
        aria-labelledby='gsetup_title'
      >
        <header className='modal_head'>
          <i className='bi bi-google'></i>
          <h2 id='gsetup_title'>Conectar Google</h2>
          <button type='button' className='icon_btn' onClick={onClose} aria-label='Fechar'>
            <i className='bi bi-x-lg'></i>
          </button>
        </header>

        <p className='muted small'>
          Para o Nexa ler sua agenda, o Google exige um <strong>Client ID</strong> criado na sua
          conta (grátis, ~5 min).
        </p>

        <ol className='steps'>
          <li>
            Abra o{' '}
            <a href='https://console.cloud.google.com/projectcreate' target='_blank' rel='noreferrer'>
              Google Cloud Console
            </a>{' '}
            e crie um projeto chamado <em>Nexa</em>.
          </li>
          <li>
            Ative a{' '}
            <a
              href='https://console.cloud.google.com/apis/library/calendar-json.googleapis.com'
              target='_blank'
              rel='noreferrer'
            >
              Google Calendar API
            </a>{' '}
            e a{' '}
            <a
              href='https://console.cloud.google.com/apis/library/gmail.googleapis.com'
              target='_blank'
              rel='noreferrer'
            >
              Gmail API
            </a>{' '}
            (para o Inbox Pulse).
          </li>
          <li>
            Em{' '}
            <a
              href='https://console.cloud.google.com/auth/overview'
              target='_blank'
              rel='noreferrer'
            >
              Tela de permissão OAuth
            </a>
            , escolha <strong>Externo</strong> e adicione <strong>seu e-mail</strong> em Usuários de
            teste.
          </li>
          <li>
            Em{' '}
            <a
              href='https://console.cloud.google.com/apis/credentials/oauthclient'
              target='_blank'
              rel='noreferrer'
            >
              Criar ID do cliente OAuth
            </a>
            , tipo <strong>Aplicativo da Web</strong>, e em <em>Origens JavaScript autorizadas</em>{' '}
            adicione:
            <code className='copy_box'>{origin}</code>
          </li>
          <li>Copie o ID do cliente e cole abaixo.</li>
        </ol>

        <label className='modal_label' htmlFor='gclient'>
          Client ID
        </label>
        <input
          id='gclient'
          className='field'
          placeholder='123456789-abc.apps.googleusercontent.com'
          value={id}
          onChange={(e) => setId(e.target.value)}
          onBlur={() => setTouched(true)}
          autoFocus
        />
        {touched && id && !valid && (
          <p className='error_text'>
            Esse não parece um Client ID — ele termina em <code>.apps.googleusercontent.com</code>.
          </p>
        )}

        <footer className='modal_foot'>
          <button type='button' className='btn_ghost' onClick={onClose}>
            Cancelar
          </button>
          <button type='submit' className='btn_primary' disabled={!valid}>
            Salvar e conectar
          </button>
        </footer>
      </form>
    </div>
  )
}
