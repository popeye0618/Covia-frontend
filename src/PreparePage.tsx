import { useRef, useState, type FormEvent } from 'react'
import { ApiError, message, send } from './api'
import { studyPath } from './routes'
import { dateTime, dday } from './format'
import { useStartSession } from './startSession'
import { CommonPanel, Materials, PersonalPanel, Questions } from './SessionPanels'
import { TopBar } from './TopBar'
import { SessionWindow } from './scene'
import { glow } from './checks'
import { Back, Icon, Notice, PhaseBadge } from './ui'
import { person, recordings, type Recording } from './types'
import type { SessionViewProps } from './SessionPage'

type Row = { key: string; presenterId: number; topic: string }
type Draft = {
  version: number
  title: string
  goal: string
  description: string
  scheduledAt: string
  recording: Recording
  presentations: Row[]
}

export function PreparePage(p: SessionViewProps) {
  const { study, detail, members } = p
  const s = detail.session
  const saved: Draft = {
    version: s.version,
    title: s.title,
    goal: s.goal,
    description: s.description ?? '',
    scheduledAt: s.scheduledAt?.slice(0, 16) ?? '',
    recording: s.recording,
    presentations: detail.presentations.map((x, i) => ({ ...x, key: 'saved-' + i })),
  }
  // 편집을 시작한 시점의 버전을 지닌다. 주기 조회가 입력 중인 값을 덮어쓰지 않는다.
  const [draft, setDraft] = useState<Draft>()
  const [failure, setFailure] = useState('')
  const [conflict, setConflict] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const intent = useRef<'save' | 'start'>('save')
  const start = useStartSession(p.path.slice(0, p.path.lastIndexOf('/')), p.refresh)
  const value = draft ?? saved
  const active = study.status === 'ACTIVE'
  const editable = active && study.allowedActions.includes('EDIT_SESSION')
  const startable = active && study.allowedActions.includes('START_SESSION')
  const change = (patch: Partial<Draft>) => {
    setDraft({ ...value, ...patch })
    setNotice('')
  }
  const rows = value.presentations
  const changeRow = (key: string, patch: Partial<Row>) =>
    change({ presentations: rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) })
  function move(index: number, offset: number) {
    const next = [...rows]
    const [row] = next.splice(index, 1)
    next.splice(index + offset, 0, row)
    change({ presentations: next })
  }
  function reset() {
    setDraft(undefined)
    setFailure('')
    setConflict(false)
    void p.refresh()
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    const then = intent.current
    intent.current = 'save'
    setFailure('')
    if (draft) {
      setBusy(true)
      try {
        await send(p.path, 'PUT', {
          version: draft.version,
          title: draft.title.trim(),
          goal: draft.goal.trim(),
          description: draft.description.trim() || null,
          scheduledAt: draft.scheduledAt || null,
          recording: draft.recording,
          presentations: draft.presentations.map((r) => ({
            presenterId: r.presenterId,
            topic: r.topic.trim(),
          })),
        })
        await p.refresh()
        setDraft(undefined)
        setNotice('준비 내용을 저장했어요')
      } catch (e) {
        setFailure(message(e))
        setConflict(e instanceof ApiError && [403, 404, 409].includes(e.status))
        return
      } finally {
        setBusy(false)
      }
    }
    if (then === 'start') start(s)
  }
  return (
    <>
      <div className="night">
        <TopBar study={study} />
        <div className="band">
          <div className="grow">
            <Back to={studyPath(study.id)}>스터디 홈</Back>
            <div className="band-meta">
              <PhaseBadge status={s.status} />
              <b>{s.sessionNo}회차</b>
              {s.scheduledAt && (
                <span>
                  {dateTime(s.scheduledAt)} · {dday(s.scheduledAt)}
                </span>
              )}
            </div>
            <h1>{s.title}</h1>
          </div>
          <SessionWindow
            kind="next"
            glow={glow(
              detail.commonTasks.filter((t) => t.checkedBy.includes(p.user)).length,
              detail.commonTasks.length,
            )}
          />
        </div>
      </div>
      <main className="page editing">
        <p className="muted">
          {active
            ? '저장한 목표와 준비 내용은 스터디 홈과 스터디룸에 같은 내용으로 보여요.'
            : '종료된 스터디예요. 준비 내용을 읽을 수만 있어요.'}
        </p>
        <Notice error={p.error} refresh={p.refresh} />
        <div className="sections">
          {editable ? (
            <form id="plan" onSubmit={submit}>
              <div className="formsec">
                <h2>기본 정보</h2>
                <p className="desc">일정은 한국 시간이에요.</p>
                <label>
                  회차 제목
                  <input
                    required
                    maxLength={120}
                    value={value.title}
                    onChange={(e) => change({ title: e.target.value })}
                  />
                </label>
                <div className="grid2">
                  <label>
                    일정 (선택)
                    <input
                      type="datetime-local"
                      value={value.scheduledAt}
                      onChange={(e) => change({ scheduledAt: e.target.value })}
                    />
                  </label>
                  <label>
                    녹화 예정 방식
                    <select
                      value={value.recording}
                      onChange={(e) => change({ recording: e.target.value as Recording })}
                    >
                      {Object.entries(recordings).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  설명 (선택)
                  <textarea
                    maxLength={4000}
                    value={value.description}
                    onChange={(e) => change({ description: e.target.value })}
                  />
                </label>
              </div>
              <div className="formsec">
                <h2>학습 목표</h2>
                <p className="desc">홈과 스터디룸에 그대로 보여요.</p>
                <label>
                  이번 회차 학습 목표
                  <textarea
                    required
                    maxLength={1000}
                    value={value.goal}
                    onChange={(e) => change({ goal: e.target.value })}
                  />
                </label>
              </div>
              <div className="formsec">
                <h2>발표 순서</h2>
                {!rows.length && <p className="small muted">아직 정한 발표가 없어요.</p>}
                {rows.map((r, i) => (
                  <div className="presenter" key={r.key}>
                    <span className="stepno" aria-hidden="true">
                      {i + 1}
                    </span>
                    <label>
                      {i + 1}번째 발표자
                      <select
                        required
                        value={r.presenterId}
                        onChange={(e) => changeRow(r.key, { presenterId: Number(e.target.value) })}
                      >
                        {!members.some((m) => m.userId === r.presenterId) && (
                          <option value={r.presenterId}>이전 멤버</option>
                        )}
                        {members.map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.displayName}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      발표 주제
                      <input
                        required
                        maxLength={255}
                        value={r.topic}
                        onChange={(e) => changeRow(r.key, { topic: e.target.value })}
                      />
                    </label>
                    <div className="row wrap">
                      <button type="button" className="sm" disabled={i === 0} onClick={() => move(i, -1)}>
                        앞으로
                      </button>
                      <button
                        type="button"
                        className="sm"
                        disabled={i === rows.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        뒤로
                      </button>
                      <button
                        type="button"
                        className="sm ghost"
                        onClick={() => change({ presentations: rows.filter((x) => x.key !== r.key) })}
                      >
                        발표 제외
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  className="sm"
                  disabled={rows.length >= 100}
                  onClick={() =>
                    change({
                      presentations: [
                        ...rows,
                        { key: crypto.randomUUID(), presenterId: p.user, topic: '' },
                      ],
                    })
                  }
                >
                  <Icon name="plus" />
                  발표 추가
                </button>
              </div>
            </form>
          ) : (
            <div className="formsec">
              <h2>기본 정보</h2>
              <dl className="kv">
                <dt>일정</dt>
                <dd>{dateTime(s.scheduledAt)}</dd>
                <dt>녹화 예정</dt>
                <dd>{recordings[s.recording]}</dd>
                <dt>설명</dt>
                <dd>{s.description || '없음'}</dd>
              </dl>
              <p className="read-goal">
                <span className="lbl">이번 목표</span>
                <span className="mark">{s.goal}</span>
              </p>
              <h3>발표 순서</h3>
              {detail.presentations.length ? (
                <ol>
                  {detail.presentations.map((x, i) => (
                    <li key={i}>
                      {person(members, x.presenterId)} · {x.topic}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="small muted">아직 정한 발표가 없어요.</p>
              )}
            </div>
          )}
          <CommonPanel {...p} />
          <PersonalPanel {...p} />
          <Materials {...p} />
          <Questions {...p} />
        </div>
      </main>
      {(editable || startable) && (
        <div className="actionbar">
          {(failure || (draft && draft.version !== s.version)) && (
            <div className="in">
              <div className="callout err grow" role="alert">
                <Icon name="alert" />
                <span className="grow">
                  {failure || '다른 멤버가 내용을 변경했습니다. 최신 내용을 확인해주세요.'}
                </span>
                {(conflict || !failure) && (
                  <button type="button" className="sm" onClick={reset}>
                    최신 내용 보기
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="in">
            {editable && (
              <button
                form="plan"
                disabled={busy || !draft}
                onClick={() => (intent.current = 'save')}
              >
                저장
              </button>
            )}
            {startable &&
              (editable ? (
                <button
                  form="plan"
                  className="primary"
                  disabled={busy}
                  onClick={() => (intent.current = 'start')}
                >
                  {draft ? '저장하고 회차 시작' : '회차 시작'}
                </button>
              ) : (
                <button className="primary" onClick={() => start(s)}>
                  회차 시작
                </button>
              ))}
            <span className="grow" />
            <span className="tiny muted" role="status">
              {draft ? '저장 전 변경은 이 화면에만 있어요' : notice}
            </span>
          </div>
        </div>
      )}
    </>
  )
}
