import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { get, go, message, send, ApiError } from './api'
import { DialogHost, Notice } from './ui'
import {
  captureInviteLink,
  inviteToken,
  parseRoute,
  pendingCode,
  studyPath,
  type Route,
} from './routes'
import { AccountContext, StudyUnavailable } from './TopBar'
import { Guest, Login } from './AuthPages'
import { JoinPage } from './JoinPage'
import { StudiesPage } from './StudiesPage'
import { StudyHome } from './StudyHome'
import { SessionsPage } from './SessionsPage'
import { NewSessionPage } from './NewSessionPage'
import { SessionPage } from './SessionPage'
import { InvitePage } from './InvitePage'
import { SettingsPage } from './SettingsPage'
import type { Identity } from './types'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './styles.css'

captureInviteLink()

type StudyRoute = Extract<Route, { studyId: number }>

function StudyScreen({ route, user }: { route: StudyRoute; user: number }) {
  const id = route.studyId
  const [unavailable, setUnavailable] = useState(false)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    const denied = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.detail !== id) return
      // hashchange로 화면이 교체되기 전에 이전 응답이 도착할 수도 있다.
      const current = parseRoute(window.location.hash)
      if ('studyId' in current && current.studyId === id) setUnavailable(true)
    }
    window.addEventListener('covia-study-unavailable', denied)
    return () => window.removeEventListener('covia-study-unavailable', denied)
  }, [id])

  // 나가기 도중 먼저 도착한 접근 거절은 나가기가 실패했을 때만 보여 준다.
  async function leave() {
    setLeaving(true)
    try {
      await send(studyPath(id) + '/members/me', 'DELETE')
      go('/studies')
    } catch (e) {
      setLeaving(false)
      throw e
    }
  }

  if (unavailable && !leaving) return <StudyUnavailable />
  return (
    <DialogHost>
      {route.name === 'home' && <StudyHome id={id} user={user} />}
      {route.name === 'sessions' && <SessionsPage id={id} />}
      {route.name === 'newSession' && <NewSessionPage id={id} user={user} />}
      {route.name === 'session' && (
        <SessionPage studyId={id} sessionId={route.sessionId} user={user} />
      )}
      {route.name === 'invites' && <InvitePage id={id} />}
      {route.name === 'settings' && <SettingsPage id={id} user={user} leave={leave} />}
    </DialogHost>
  )
}

function App() {
  const [identity, setIdentity] = useState<Identity | null>()
  const [authError, setAuthError] = useState('')
  const [hash, setHash] = useState(window.location.hash)
  const auth = async () => {
    try {
      const next = await get<Identity>('/auth/session')
      setAuthError('')
      // 로그인 전에 받은 초대가 있으면 참여 확인으로 잇는다.
      if (next.accountType === 'USER') {
        if (inviteToken()) go('/join?email=1')
        else if (pendingCode()) go('/join?code=' + encodeURIComponent(pendingCode()))
      }
      setIdentity(next)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setIdentity(null)
      else setAuthError(message(e))
    }
  }
  useEffect(() => {
    const changed = () => {
      captureInviteLink()
      setHash(window.location.hash)
      window.scrollTo(0, 0)
    }
    const expired = () => setIdentity(null)
    window.addEventListener('hashchange', changed)
    window.addEventListener('covia-signout', expired)
    void auth()
    return () => {
      window.removeEventListener('hashchange', changed)
      window.removeEventListener('covia-signout', expired)
    }
  }, [])
  const route = parseRoute(hash)
  const signout = () => {
    setIdentity(null)
    go('/studies')
  }
  const switchAccount = async () => {
    try {
      await send('/auth/logout', 'POST')
      signout()
    } catch (e) {
      setAuthError(message(e))
    }
  }
  if (identity === undefined)
    return (
      <main className="page" aria-live="polite">
        <Notice error={authError} refresh={auth} />
        {!authError && '로그인을 확인하는 중입니다.'}
      </main>
    )
  if (identity === null)
    return <Login joinCode={route.name === 'join' ? route.code : ''} done={auth} />
  const guest = identity.accountType === 'GUEST' && identity.studyId
  return (
    <AccountContext.Provider value={{ identity, signout }}>
      <Notice error={authError} refresh={auth} />
      {!guest && 'studyId' in route ? (
        <StudyScreen key={hash} route={route} user={identity.userId} />
      ) : (
        <DialogHost key={hash + identity.accountType}>
          {guest ? (
            <Guest id={identity.studyId!} exit={signout} />
          ) : route.name === 'join' ? (
            <JoinPage code={route.code} byEmail={route.byEmail} switchAccount={switchAccount} />
          ) : (
            <StudiesPage />
          )}
        </DialogHost>
      )}
    </AccountContext.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
