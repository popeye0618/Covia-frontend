import { useRef, useState, type FormEvent } from 'react'
import { field, get, go, message, send, useRemote } from './api'
import { sessionPath, studyPath } from './routes'
import { Loading, TopBar } from './TopBar'
import { SessionWindow } from './scene'
import { glow } from './checks'
import { Back, Icon, Notice } from './ui'
import type { Header, Member, Study } from './types'

export function NewSessionPage({ id, user }: { id: number; user: number }) {
  const path = '/studies/' + id
  const { data, error, refresh } = useRemote(async () => {
    const [study, members] = await Promise.all([
      get<Study>(path),
      get<Member[]>(path + '/members'),
    ])
    return { study, members }
  })
  const [common, setCommon] = useState<number[]>([])
  const [personal, setPersonal] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  // 같은 내용을 다시 보내면 같은 멱등 키를, 내용이 바뀌면 새 키를 쓴다.
  const request = useRef({ key: crypto.randomUUID(), signature: '' })
  const next = useRef(0)
  if (!data) return <Loading error={error} refresh={refresh} />
  const { study, members } = data
  const can = (a: 'CREATE_SESSION' | 'SET_COMMON_TASK' | 'ASSIGN_PERSONAL_TASK') =>
    study.allowedActions.includes(a)
  if (!can('CREATE_SESSION'))
    return (
      <>
        <div className="night">
          <TopBar study={study} />
        </div>
        <main className="page">
          <Back to={studyPath(id)}>스터디 홈</Back>
          <h1>회차를 만들 수 없어요</h1>
          <p className="muted">이 스터디에서 회차를 만들 권한이 없어요.</p>
        </main>
      </>
    )
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const owners = f.getAll('owner')
    const body = {
      title: field(f, 'title'),
      goal: field(f, 'goal'),
      scheduledAt: field(f, 'scheduledAt') || null,
      description: field(f, 'description') || null,
      commonTasks: f.getAll('common').map((c) => ({ content: String(c).trim() })),
      personalTasks: f
        .getAll('personal')
        .map((c, i) => ({ ownerId: Number(owners[i] || user), content: String(c).trim() })),
    }
    const signature = JSON.stringify(body)
    if (request.current.signature && request.current.signature !== signature)
      request.current.key = crypto.randomUUID()
    request.current.signature = signature
    setBusy(true)
    setFailure('')
    try {
      const s = await send<Header>(path + '/sessions', 'POST', body, {
        'Idempotency-Key': request.current.key,
      })
      go(sessionPath(id, s.id))
    } catch (e) {
      setFailure(message(e))
      setBusy(false)
      await refresh()
    }
  }
  return (
    <>
      <div className="night">
        <TopBar study={study} />
        <div className="band">
          <div className="grow">
            <Back to={studyPath(id)}>스터디 홈</Back>
            <h1>새 회차 준비</h1>
            <p>발표 순서와 자료, 질문은 회차를 만든 뒤 이어서 준비해요.</p>
          </div>
          <SessionWindow kind="next" glow={glow(0, 0)} />
        </div>
      </div>
      <main className="page editing">
        <form id="new-session" className="sections" onSubmit={submit}>
          <div className="formsec">
            <h2>기본 정보</h2>
            <label>
              회차 제목
              <input name="title" required maxLength={120} />
            </label>
            <label>
              일정 (선택, 한국 시간)
              <input name="scheduledAt" type="datetime-local" />
            </label>
            <label>
              설명 (선택)
              <textarea name="description" maxLength={4000} />
            </label>
          </div>
          <div className="formsec">
            <h2>학습 목표</h2>
            <p className="desc">모임이 끝났을 때 확인할 수 있게 써 주세요.</p>
            <label>
              이번 회차 학습 목표
              <textarea name="goal" required maxLength={1000} />
            </label>
          </div>
          {can('SET_COMMON_TASK') && (
            <div className="formsec">
              <h2>공통 준비 (선택)</h2>
              {common.map((key, i) => (
                <div className="row" key={key}>
                  <input
                    className="grow"
                    name="common"
                    required
                    maxLength={1000}
                    aria-label={'공통 준비 ' + (i + 1)}
                  />
                  <button
                    type="button"
                    className="ghost sm"
                    onClick={() => setCommon(common.filter((k) => k !== key))}
                  >
                    빼기
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="sm"
                disabled={common.length >= 100}
                onClick={() => setCommon([...common, ++next.current])}
              >
                <Icon name="plus" />
                공통 준비 항목
              </button>
            </div>
          )}
          <div className="formsec">
            <h2>개인 준비 (선택)</h2>
            {personal.map((key, i) => (
              <div className="row wrap" key={key}>
                {can('ASSIGN_PERSONAL_TASK') && (
                  <select name="owner" defaultValue={user} aria-label={'담당자 ' + (i + 1)}>
                    {members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.displayName}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  className="grow"
                  name="personal"
                  required
                  maxLength={1000}
                  aria-label={'개인 준비 ' + (i + 1)}
                />
                <button
                  type="button"
                  className="ghost sm"
                  onClick={() => setPersonal(personal.filter((k) => k !== key))}
                >
                  빼기
                </button>
              </div>
            ))}
            <button
              type="button"
              className="sm"
              disabled={personal.length >= 100}
              onClick={() => setPersonal([...personal, ++next.current])}
            >
              <Icon name="plus" />
              개인 준비 항목
            </button>
          </div>
        </form>
        <Notice error={failure || error} />
      </main>
      <div className="actionbar">
        <div className="in">
          <button className="primary" form="new-session" disabled={busy}>
            {busy ? '만드는 중…' : '회차 만들기'}
          </button>
          <a className="btn ghost" href={'#' + studyPath(id)}>
            취소
          </a>
        </div>
      </div>
    </>
  )
}
