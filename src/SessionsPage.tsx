import { useState } from 'react'
import { get, go, useRemote } from './api'
import { sessionPath, studyPath } from './routes'
import { dateTime, nextSession } from './format'
import { glow } from './checks'
import { useStartSession } from './startSession'
import { Loading, ThinBand } from './TopBar'
import { SessionWindow } from './scene'
import { Icon, Notice, PhaseBadge } from './ui'
import { phases, type Header, type Phase, type Study } from './types'

const order: Record<Phase, number> = { IN_PROGRESS: 0, PREPARING: 1, ENDED: 2 }

export function SessionsPage({ id }: { id: number }) {
  const path = '/studies/' + id
  const { data, error, refresh } = useRemote(async () => {
    const [study, sessions] = await Promise.all([
      get<Study>(path),
      get<Header[]>(path + '/sessions'),
    ])
    return { study, sessions }
  }, 10000)
  const [filter, setFilter] = useState<Phase | 'ALL'>('ALL')
  const [query, setQuery] = useState('')
  const start = useStartSession(path + '/sessions', (s) => go(sessionPath(id, s.id)))
  if (!data) return <Loading error={error} refresh={refresh} />
  const { study, sessions } = data
  const active = study.status === 'ACTIVE'
  // 홈과 같은 규칙으로 다음 회차를 고른다. 필터나 찾기와 관계없이 전체에서 정한다.
  const nextId = nextSession(sessions)?.id
  const word = query.trim().toLowerCase()
  const list = sessions
    .filter((s) => filter === 'ALL' || s.status === filter)
    .filter((s) => (s.title + ' ' + s.goal).toLowerCase().includes(word))
    .sort(
      (a, b) =>
        order[a.status] - order[b.status] ||
        (a.status === 'ENDED' ? b.sessionNo - a.sessionNo : a.sessionNo - b.sessionNo),
    )
  const chip = (value: Phase | 'ALL', label: string) => (
    <button className="chip" aria-pressed={filter === value} onClick={() => setFilter(value)}>
      {label}
      <span className="n">
        {value === 'ALL' ? sessions.length : sessions.filter((s) => s.status === value).length}
      </span>
    </button>
  )
  return (
    <>
      <ThinBand study={study} active="sessions" />
      <main className="page">
        <div className="page-head split">
          <div>
            <h1>회차</h1>
            <p className="sub">준비, 진행 중, 종료된 회차</p>
          </div>
          {study.allowedActions.includes('CREATE_SESSION') && (
            <a className="btn primary" href={'#' + studyPath(id) + '/sessions/new'}>
              <Icon name="plus" />새 회차
            </a>
          )}
        </div>
        <Notice error={error} refresh={refresh} />
        <div className="chips" role="group" aria-label="회차 상태 필터">
          {chip('ALL', '전체')}
          {(['PREPARING', 'IN_PROGRESS', 'ENDED'] as const).map((p) => (
            <span key={p}>{chip(p, phases[p])}</span>
          ))}
        </div>
        <input
          type="search"
          aria-label="불러온 회차에서 찾기"
          placeholder="제목이나 학습 목표로 이 목록에서 찾기"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {!list.length && (
          <p className="list-empty">
            {sessions.length ? '조건에 맞는 회차가 없어요.' : '아직 회차가 없어요.'}
          </p>
        )}
        {list.length > 0 && (
          <div className="list">
            {list.map((s) => {
              const href = '#' + sessionPath(id, s.id)
              return (
                <article className="li row top" key={s.id}>
                  <SessionWindow
                    kind={
                      s.status === 'ENDED'
                        ? 'ended'
                        : s.status === 'IN_PROGRESS'
                          ? 'live'
                          : s.id === nextId
                            ? 'next'
                            : 'off'
                    }
                    seed={s.id}
                    // 목록 API에는 준비 완료 정보가 없어 스탠드 주변만 밝힌다.
                    glow={glow(0, 0)}
                  />
                  <div className="grow">
                    <div className="row wrap">
                      <PhaseBadge status={s.status} />
                      <b className="small">{s.sessionNo}회차</b>
                      <span className="small muted">{dateTime(s.scheduledAt)}</span>
                    </div>
                    <h3>
                      <a className="plainlink" href={href}>
                        {s.title}
                      </a>
                    </h3>
                    <p className="small muted">{s.goal}</p>
                    <div className="row wrap actions">
                      {s.status === 'IN_PROGRESS' ? (
                        <a className="btn sm primary" href={href}>
                          입장하기
                        </a>
                      ) : s.status === 'ENDED' ? (
                        <a className="btn sm" href={href}>
                          기록 보기
                        </a>
                      ) : (
                        <>
                          <a className="btn sm" href={href}>
                            {active && study.allowedActions.includes('EDIT_SESSION')
                              ? '준비 편집'
                              : '준비 보기'}
                          </a>
                          {active && study.allowedActions.includes('START_SESSION') && (
                            <button
                              className="sm primary"
                              onClick={() => start(s)}
                            >
                              시작
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </main>
    </>
  )
}
