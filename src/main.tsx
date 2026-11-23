import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { field, get, go, message, send, ApiError } from './api'
import { DialogHost, Field, Notice, useEditor } from './ui'
import { Studies, StudyHome } from './StudyPages'
import { SessionPage } from './SessionPage'
import type { Identity, Study } from './types'
import './styles.css'

function Login({ done }: { done: () => Promise<void> }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const f = new FormData(e.currentTarget)
    try {
      await send('/auth/login', 'POST', { email: field(f, 'email'), password: f.get('password') })
      await done()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="login">
      <h1>스터디 로그인</h1>
      <form onSubmit={submit}>
        <Field label="이메일" name="email" type="email" max={254} />
        <label>
          비밀번호
          <input required name="password" type="password" autoComplete="current-password" />
        </label>
        <Notice error={error} />
        <button className="primary" disabled={busy}>
          {busy ? '로그인 중…' : '로그인'}
        </button>
      </form>
    </main>
  )
}

function Guest({ id, exit }: { id: number; exit: () => void }) {
  const [study, setStudy] = useState<Study>()
  const [error, setError] = useState('')
  const edit = useEditor()
  useEffect(() => {
    get<Study>('/studies/' + id)
      .then(setStudy)
      .catch((e) => setError(message(e)))
  }, [id])
  return (
    <>
      <Notice error={error} />
      {study && (
        <section className="panel">
          <h1>{study.title}</h1>
          <p>{study.purpose}</p>
          <button
            onClick={() =>
              edit({
                title: '스터디 나가기',
                button: '나가기',
                danger: true,
                submit: async () => {
                  await send('/studies/' + id + '/members/me', 'DELETE')
                  exit()
                },
              })
            }
          >
            스터디 나가기
          </button>
        </section>
      )}
    </>
  )
}

function App() {
  const [identity, setIdentity] = useState<Identity | null>()
  const [authError, setAuthError] = useState('')
  const [route, setRoute] = useState(window.location.hash.slice(1))
  const auth = async () => {
    try {
      setIdentity(await get<Identity>('/auth/session'))
      setAuthError('')
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setIdentity(null)
      else setAuthError(message(e))
    }
  }
  useEffect(() => {
    const changed = () => setRoute(window.location.hash.slice(1))
    const expired = () => setIdentity(null)
    window.addEventListener('hashchange', changed)
    window.addEventListener('covia-signout', expired)
    void auth()
    return () => {
      window.removeEventListener('hashchange', changed)
      window.removeEventListener('covia-signout', expired)
    }
  }, [])
  const parts = route.split('/').filter(Boolean)
  const signout = () => {
    setIdentity(null)
    go('/studies')
  }
  return (
    <>
      <div className="top">
        <div>
          <a className="wordmark" href="#/studies">
            covia<span>.</span>
          </a>
          {identity && (
            <button
              onClick={async () => {
                try {
                  await send('/auth/logout', 'POST')
                  signout()
                } catch (e) {
                  setAuthError(message(e))
                }
              }}
            >
              로그아웃
            </button>
          )}
        </div>
      </div>
      <Notice error={authError} refresh={auth} />
      {identity === undefined ? (
        <main aria-live="polite">로그인을 확인하는 중입니다.</main>
      ) : identity === null ? (
        <Login done={auth} />
      ) : (
        <DialogHost key={route + identity.accountType}>
          <main>
            {identity.accountType === 'GUEST' && identity.studyId ? (
              <Guest id={identity.studyId} exit={signout} />
            ) : parts.length === 4 && parts[0] === 'studies' && parts[2] === 'sessions' ? (
              <SessionPage
                studyId={Number(parts[1])}
                sessionId={Number(parts[3])}
                user={identity.userId}
              />
            ) : parts.length === 2 && parts[0] === 'studies' ? (
              <StudyHome id={Number(parts[1])} />
            ) : (
              <Studies />
            )}
          </main>
        </DialogHost>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
