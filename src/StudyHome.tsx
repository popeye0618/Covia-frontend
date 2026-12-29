import { get, go, useRemote } from './api'
import { sessionPath, studyPath } from './routes'
import { dateTime, dday, nextSession, shortDate } from './format'
import { useStartSession } from './startSession'
import { glow, useChecks } from './checks'
import { Loading, TopBar } from './TopBar'
import { Moon, Portrait, QuestionWindow, Rooftop, SessionWindow, Stars, type WindowKind } from './scene'
import { Notice } from './ui'
import { person, roles, states, type Detail, type Header, type Member, type Study } from './types'

// 질문은 회차 상세에만 있다. 홈에서는 최근 종료 회차만 읽어 요청 수를 묶어 둔다.
const RECENT = 5
// 건물에 보이는 창문 수. 넘으면 다음 회차 주변만 보여 준다.
const WINDOWS = 8

export function StudyHome({ id, user }: { id: number; user: number }) {
  const path = '/studies/' + id
  const { data, error, refresh } = useRemote(async () => {
    const [study, sessions, members] = await Promise.all([
      get<Study>(path),
      get<Header[]>(path + '/sessions'),
      get<Member[]>(path + '/members'),
    ])
    const next = nextSession(sessions)
    const ended = sessions
      .filter((s) => s.status === 'ENDED')
      .sort((a, b) => b.sessionNo - a.sessionNo)
      .slice(0, RECENT)
    const detail = (s: Header) => get<Detail>(path + '/sessions/' + s.id)
    const [nextDetail, past] = await Promise.all([
      next ? detail(next) : undefined,
      Promise.all(ended.map(detail)),
    ])
    return { study, sessions, members, nextDetail, past }
  }, 15000)
  const start = useStartSession(path + '/sessions', (s) => go(sessionPath(id, s.id)))
  const nextId = data?.nextDetail?.session.id
  const checks = useChecks(path + '/sessions/' + nextId, refresh)
  if (!data) return <Loading error={error} refresh={refresh} />
  const { study, sessions, members, nextDetail, past } = data
  const canCreate = study.allowedActions.includes('CREATE_SESSION')
  const common = nextDetail?.commonTasks ?? []
  const done = common.filter((t) => checks.checked(t, user)).length

  const ordered = [...sessions].sort((a, b) => a.sessionNo - b.sessionNo)
  const at = ordered.findIndex((s) => s.id === nextId)
  const pivot = at < 0 ? ordered.length - 1 : at
  const from = Math.max(0, Math.min(pivot - (WINDOWS - 3), ordered.length - WINDOWS))
  const shown = ordered.slice(from, from + WINDOWS)
  const left = past.flatMap((d) =>
    d.questions.filter((q) => q.state !== 'RESOLVED').map((q) => ({ q, s: d.session })),
  )
  const speakers = new Set(nextDetail?.presentations.map((p) => p.presenterId))

  return (
    <>
      <div className="night home-night">
        <Stars />
        <Moon className="moon-home" />
        <TopBar study={study} active="home" />
        <div className="hero">
          <h1>{study.title}</h1>
          <p>{study.purpose}</p>
          {study.description && <p className="small">{study.description}</p>}
          {study.status === 'CLOSED' && <p className="closed-note">종료된 스터디</p>}
        </div>
        <div className="building">
          <Rooftop />
          <nav className="windows" aria-label="회차 창문">
            {shown.map((s) => {
              const kind: WindowKind =
                s.status === 'ENDED'
                  ? 'ended'
                  : s.status === 'IN_PROGRESS'
                    ? 'live'
                    : s.id === nextId
                      ? 'next'
                      : 'off'
              const when =
                kind === 'live'
                  ? '진행 중'
                  : kind === 'next'
                    ? s.scheduledAt
                      ? dday(s.scheduledAt)
                      : '다음 회차'
                    : shortDate(s.scheduledAt ?? s.endedAt)
              return (
                <a key={s.id} className={'win ' + kind} href={'#' + sessionPath(id, s.id)}>
                  <SessionWindow kind={kind} seed={s.id} glow={glow(done, common.length)} />
                  <span className="cap">
                    {s.sessionNo}회차 · {when}
                  </span>
                  <span className="name">{s.title}</span>
                </a>
              )
            })}
            {canCreate && (
              <a className="win new" href={'#' + studyPath(id) + '/sessions/new'}>
                <SessionWindow kind="new" />
                <span className="cap">빈 창문</span>
                <span className="name">새 회차 만들기</span>
              </a>
            )}
            {!canCreate && !sessions.length && (
              <div className="win">
                <SessionWindow kind="off" seed={1} />
                <span className="cap">꺼진 창문</span>
                <span className="name">아직 회차가 없어요</span>
              </div>
            )}
          </nav>
          {sessions.length > shown.length && (
            <a className="all-sessions" href={'#' + studyPath(id) + '/sessions'}>
              전체 회차 {sessions.length}개 보기
            </a>
          )}
          <div className="ground" aria-hidden="true" />
        </div>
      </div>

      <main className="home">
        <Notice error={error} refresh={refresh} />
        <section aria-label="다음 회차">
          {nextDetail ? (
            <Next
              study={study}
              detail={nextDetail}
              members={members}
              user={user}
              checks={checks}
              done={done}
              start={() => start(nextDetail.session)}
            />
          ) : (
            <div className="next-empty">
              <h2>다음 회차가 아직 없어요</h2>
              <p>
                {canCreate
                  ? '학습 목표를 정해 회차를 준비해 보세요.'
                  : '새 회차가 만들어지면 여기에 보여요.'}
              </p>
              {canCreate && (
                <a className="btn primary lg" href={'#' + studyPath(id) + '/sessions/new'}>
                  {sessions.length ? '회차 만들기' : '첫 회차 만들기'}
                </a>
              )}
            </div>
          )}
        </section>

        <section>
          <div className="sh">
            <h2>남아 있는 질문</h2>
            <span className="note">
              최근 종료 {RECENT}회차 기준 {left.length}개
            </span>
          </div>
          {left.length ? (
            <div className="list">
              {left.map(({ q, s }) => (
                <a className="li row" key={q.id} href={'#' + sessionPath(id, s.id)}>
                  <QuestionWindow half={q.state === 'ON_HOLD'} />
                  <span className="grow">
                    <span className="qtitle">{q.content}</span>
                    <span className="meta">
                      {s.sessionNo}회차 · {states[q.state]} ·{' '}
                      {q.summary ? '요약 있음' : '요약 미작성'}
                    </span>
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <p className="list-empty">미처리나 보류로 남은 질문이 없어요.</p>
          )}
        </section>

        <section>
          <div className="sh">
            <h2>같이 공부하는 사람들</h2>
            <a className="note" href={'#' + studyPath(id) + '/settings'}>
              {members.length}명 · 멤버 관리
            </a>
          </div>
          <ul className={'people' + (members.length > 8 ? ' many' : '')}>
            {members.map((m) => (
              <li key={m.userId}>
                <Portrait id={m.userId} />
                <strong>
                  {m.displayName}
                  {m.userId === user && ' (나)'}
                </strong>
                <span>
                  {roles[m.role]}
                  {speakers.has(m.userId) && ' · 다음 발표'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  )
}

function Next({
  study,
  detail,
  members,
  user,
  checks,
  done,
  start,
}: {
  study: Study
  detail: Detail
  members: Member[]
  user: number
  checks: ReturnType<typeof useChecks>
  done: number
  start: () => void
}) {
  const s = detail.session
  const live = s.status === 'IN_PROGRESS'
  const common = detail.commonTasks
  const mine = detail.personalTasks.filter((t) => t.ownerId === user)
  const href = '#' + sessionPath(study.id, s.id)
  const active = study.status === 'ACTIVE'
  return (
    <article>
      <div className="next-head">
        <span>
          {s.sessionNo}회차, {s.title}
          {live && ' · 진행 중'}
        </span>
        <time dateTime={s.scheduledAt}>{dateTime(s.scheduledAt)}</time>
      </div>
      <h2 className="goal">
        <span className="sr">이번 목표: </span>
        <span className="mark">{s.goal}</span>
      </h2>
      <div className="next-body">
        <div>
          <h3>준비할 것</h3>
          <p className="progress-text" aria-live="polite">
            {!common.length
              ? '공통 준비가 없어요.'
              : done === common.length
                ? `${common.length}개 모두 마쳤어요. 창문이 환해졌어요.`
                : `${common.length}개 중 ${done}개를 마쳤어요.`}
          </p>
          <Notice error={checks.error} />
          {common.map((t) => (
            <label className="task" key={t.id}>
              <input
                type="checkbox"
                checked={checks.checked(t, user)}
                disabled={!active || live || t.id in checks.pending}
                onChange={(e) => void checks.check(t, e.target.checked)}
              />
              {t.content}
            </label>
          ))}
          {mine.map((t) => (
            <p className="task" key={'p' + t.id}>
              <span className="badge">개인</span>
              {t.content}
            </p>
          ))}
        </div>
        <div className="next-side">
          <div>
            <h3>발표</h3>
            {detail.presentations.length ? (
              detail.presentations.map((p, i) => (
                <p key={i}>
                  {person(members, p.presenterId)}, {p.topic}
                </p>
              ))
            ) : (
              <p className="muted">아직 정하지 않았어요</p>
            )}
          </div>
          <div>
            <h3>자료</h3>
            {detail.materials.length ? (
              <p className="links">
                {detail.materials.map((m) => (
                  <a
                    key={m.id}
                    href={
                      m.url ??
                      `/api/studies/${study.id}/sessions/${s.id}/materials/${m.id}/download`
                    }
                    target={m.url ? '_blank' : undefined}
                    rel="noreferrer"
                  >
                    {m.title}
                  </a>
                ))}
              </p>
            ) : (
              <p className="muted">등록된 자료가 없어요</p>
            )}
          </div>
          <div className="next-actions">
            {live ? (
              <a className="btn primary lg" href={href}>
                스터디룸 입장하기
              </a>
            ) : (
              <>
                {active && study.allowedActions.includes('START_SESSION') && (
                  <button className="primary lg" onClick={start}>
                    회차 시작
                  </button>
                )}
                <a className="btn outline lg" href={href}>
                  {active && study.allowedActions.includes('EDIT_SESSION')
                    ? '준비 편집'
                    : '준비 보기'}
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
