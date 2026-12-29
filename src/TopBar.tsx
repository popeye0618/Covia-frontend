import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { get, message, send, useRemote } from './api'
import { studyPath } from './routes'
import { Back, Icon, Notice, RoleBadge } from './ui'
import type { Identity, Study } from './types'

export const AccountContext = createContext<{ identity: Identity; signout: () => void }>(null!)

function Menu({
  label,
  trigger,
  className,
  children,
}: {
  label: string
  trigger: ReactNode
  className: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div className="menuwrap" ref={ref}>
      <button
        className={className}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open && (
        <div className="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  )
}

function Switcher({ current }: { current: number }) {
  const { data } = useRemote(() => get<Study[]>('/studies'))
  if (!data) return null
  return (
    <Menu label="스터디 바꾸기" className="switcher" trigger={<Icon name="down" />}>
      <div className="mh">스터디 바꾸기</div>
      {data.map((s) => (
        <a key={s.id} className="mi" href={'#' + studyPath(s.id)} aria-current={s.id === current}>
          <span className="grow">{s.title}</span>
          <RoleBadge role={s.myRole} />
        </a>
      ))}
    </Menu>
  )
}

/** 밤 띠의 윗줄: 내 스터디, 스터디 전환, 스터디 메뉴, 계정 메뉴. */
export function TopBar({
  study,
  active,
  bare,
}: {
  study?: Study
  /** 내 스터디 화면은 제목이 곧 위치라 링크를 반복하지 않는다. */
  bare?: boolean
  active?: 'home' | 'sessions' | 'invites' | 'settings'
}) {
  const { identity, signout } = useContext(AccountContext)
  const [error, setError] = useState('')
  const user = identity.accountType === 'USER'
  const name = identity.email ?? '게스트'
  const tab = (key: typeof active, to: string, label: string) => (
    <a href={'#' + studyPath(study!.id) + to} aria-current={active === key ? 'page' : undefined}>
      {label}
    </a>
  )
  return (
    <>
      <header className="topbar">
        {bare ? (
          <span />
        ) : user ? (
          <div className="where">
            <a href="#/studies">내 스터디</a>
            {study && <Switcher current={study.id} />}
          </div>
        ) : (
          <div className="where">게스트 참여</div>
        )}
        <div className="topend">
          {study && (
            <nav aria-label="스터디 메뉴">
              {tab('home', '', '홈')}
              {tab('sessions', '/sessions', '회차')}
              {study.myRole === 'LEADER' &&
                study.status === 'ACTIVE' &&
                tab('invites', '/invites', '초대')}
              {tab('settings', '/settings', '설정')}
            </nav>
          )}
          <Menu label="계정 메뉴" className="account" trigger={name.slice(0, 1).toUpperCase()}>
            <div className="mh">{name}</div>
            {user && (
              <>
                <a className="mi" href="#/studies">
                  내 스터디
                </a>
                <a className="mi" href="#/join">
                  초대 코드로 참여
                </a>
                <hr />
              </>
            )}
            <button
              className="mi"
              onClick={async () => {
                try {
                  await send('/auth/logout', 'POST')
                  signout()
                } catch (e) {
                  setError(message(e))
                }
              }}
            >
              로그아웃
            </button>
          </Menu>
        </div>
      </header>
      <div className="wrap-wide">
        <Notice error={error} />
      </div>
    </>
  )
}

/** 초대·설정·회차 목록의 얇은 밤 띠: 메뉴와 스터디 이름만 둔다. */
export function ThinBand({
  study,
  active,
}: {
  study: Study
  active: 'sessions' | 'invites' | 'settings'
}) {
  return (
    <div className="night">
      <TopBar study={study} active={active} />
      <div className="thin-title">
        <a href={'#' + studyPath(study.id)}>{study.title}</a>
        {study.status === 'CLOSED' && <span>종료된 스터디</span>}
      </div>
    </div>
  )
}

export function StudyUnavailable() {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])
  return (
    <>
      <div className="night">
        <TopBar />
      </div>
      <main className="page">
        <div className="page-head">
          <h1 ref={heading} tabIndex={-1}>
            참여 중인 스터디가 아니에요
          </h1>
          <p className="sub">
            스터디에서 나갔거나 강퇴되었을 수 있어요. 다시 참여하려면 새 초대가 필요해요.
          </p>
        </div>
        <Back to="/studies">내 스터디</Back>
      </main>
    </>
  )
}

export function Loading({ error, refresh }: { error: string; refresh: () => void }) {
  return (
    <>
      <div className="night">
        <TopBar />
      </div>
      <main className="page">
        {error ? (
          <>
            <Notice error={error} refresh={refresh} />
            <Back to="/studies">내 스터디</Back>
          </>
        ) : (
          <p className="muted" aria-live="polite">
            불러오는 중이에요.
          </p>
        )}
      </main>
    </>
  )
}
