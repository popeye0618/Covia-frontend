import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { get, go, message, send, ApiError } from './api'
import { DialogHost, Notice } from './ui'
import { captureInviteLink, inviteToken, parseRoute, pendingCode, type Route } from './routes'
import { AccountContext } from './TopBar'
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

function Screen({
  route,
  user,
  switchAccount,
}: {
  route: Route
  user: number
  switchAccount: () => Promise<void>
}) {
  switch (route.name) {
    case 'join':
      return <JoinPage code={route.code} byEmail={route.byEmail} switchAccount={switchAccount} />
    case 'home':
      return <StudyHome id={route.studyId} user={user} />
    case 'sessions':
      return <SessionsPage id={route.studyId} />
    case 'newSession':
      return <NewSessionPage id={route.studyId} user={user} />
    case 'session':
      return <SessionPage studyId={route.studyId} sessionId={route.sessionId} user={user} />
    case 'invites':
      return <InvitePage id={route.studyId} />
    case 'settings':
      return <SettingsPage id={route.studyId} user={user} />
    default:
      return <StudiesPage />
  }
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
      <DialogHost key={hash + identity.accountType}>
        {guest ? (
          <Guest id={identity.studyId!} exit={signout} />
        ) : (
          <Screen route={route} user={identity.userId} switchAccount={switchAccount} />
        )}
      </DialogHost>
    </AccountContext.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
