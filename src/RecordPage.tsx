import { sessionPath, studyPath } from './routes'
import { dateTime } from './format'
import { CommonPanel, Materials, PersonalPanel, Questions } from './SessionPanels'
import { TopBar } from './TopBar'
import { SessionWindow } from './scene'
import { Back, Notice, PhaseBadge } from './ui'
import { person, recordings, type Header } from './types'
import type { SessionViewProps } from './SessionPage'

export function RecordPage(p: SessionViewProps) {
  const { study, detail, members, sessions } = p
  const s = detail.session
  const ordered = [...sessions].sort((a, b) => a.sessionNo - b.sessionNo)
  const prev = ordered.filter((x) => x.sessionNo < s.sessionNo && x.status === 'ENDED').pop()
  const next = ordered.find((x) => x.sessionNo > s.sessionNo)
  const link = (x: Header, label: string, right?: boolean) => (
    <a className={right ? 'r' : undefined} href={'#' + sessionPath(study.id, x.id)}>
      <span className="tiny muted">{label}</span>
      {x.sessionNo}회차 {x.title}
    </a>
  )
  const taskMaterials = detail.commonTasks.filter((t) =>
    detail.materials.some((m) => m.taskId === t.id),
  )
  return (
    <>
      <div className="night">
        <TopBar study={study} />
        <div className="band">
          <div className="grow">
            <Back to={studyPath(study.id) + '/sessions'}>회차 목록</Back>
            <div className="band-meta">
              <PhaseBadge status={s.status} />
              <b>{s.sessionNo}회차</b>
              <span>{dateTime(s.scheduledAt ?? s.startedAt)}</span>
            </div>
            <h1>{s.title}</h1>
            <p>{study.title}</p>
          </div>
          <SessionWindow kind="ended" seed={s.id} />
        </div>
      </div>
      <main className="page">
      <Notice error={p.error} refresh={p.refresh} />
      <section className="rec-sec">
        <h2>학습 목표</h2>
        <p className="rec-text">{s.goal}</p>
        {s.description && <p className="small">{s.description}</p>}
        <p className="tiny muted">녹화 예정 · {recordings[s.recording]}</p>
      </section>
      <section className="rec-sec">
        <h2>발표</h2>
        {detail.presentations.length ? (
          <ol>
            {detail.presentations.map((x, i) => (
              <li key={i}>
                {person(members, x.presenterId)} · {x.topic}
              </li>
            ))}
          </ol>
        ) : (
          <p className="unwritten">등록한 발표가 없었어요</p>
        )}
      </section>
      <div className="sections">
        <Materials {...p} />
        {taskMaterials.map((t) => (
          <div className="formsec" key={t.id}>
            <h3>{t.content}</h3>
            <Materials {...p} taskId={t.id} />
          </div>
        ))}
        <Questions {...p} />
      </div>
      <details className="prep-record">
        <summary>준비 기록 보기</summary>
        <div className="sections">
          <CommonPanel {...p} />
          <PersonalPanel {...p} />
        </div>
      </details>
      <nav className="pager" aria-label="회차 이동">
        {prev ? link(prev, '이전 기록') : <span />}
        {next &&
          link(
            next,
            next.status === 'ENDED'
              ? '다음 기록'
              : next.status === 'IN_PROGRESS'
                ? '진행 중인 회차'
                : '다음 회차 준비',
            true,
          )}
      </nav>
      </main>
    </>
  )
}
