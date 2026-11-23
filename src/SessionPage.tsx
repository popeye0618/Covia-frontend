import { useState } from 'react'
import { field, get, send, useRemote } from './api'
import { Field, Notice, Stage, useEditor } from './ui'
import { CommonPanel, PersonalPanel, Materials, Questions } from './SessionPanels'
import {
  person,
  phases,
  recordings,
  type Detail,
  type Member,
  type Presentation,
  type Study,
} from './types'

function PresenterFields({ items, members }: { items: Presentation[]; members: Member[] }) {
  const [rows, setRows] = useState(() => items.map((i) => ({ ...i, key: crypto.randomUUID() })))
  function move(index: number, offset: number) {
    const next = [...rows]
    const [row] = next.splice(index, 1)
    next.splice(index + offset, 0, row)
    setRows(next)
  }
  return (
    <fieldset>
      <legend>발표 순서</legend>
      {rows.map((r, i) => (
        <div className="presenter" key={r.key}>
          <label>
            {i + 1}번째 발표자
            <select name="presenterId" defaultValue={r.presenterId} required>
              <option value="">선택</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </label>
          <Field name="topic" label="발표 주제" max={255} value={r.topic} />
          <div className="actions">
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)}>
              앞으로
            </button>
            <button type="button" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
              뒤로
            </button>
            <button type="button" onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>
              발표 제외
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          setRows([
            ...rows,
            { key: crypto.randomUUID(), presenterId: members[0]?.userId, topic: '' },
          ])
        }
      >
        발표 추가
      </button>
    </fieldset>
  )
}

export function SessionPage({
  studyId,
  sessionId,
  user,
}: {
  studyId: number
  sessionId: number
  user: number
}) {
  const studyPath = '/studies/' + studyId
  const path = studyPath + '/sessions/' + sessionId
  const { data, error, refresh } = useRemote(async () => {
    const [study, detail, members] = await Promise.all([
      get<Study>(studyPath),
      get<Detail>(path),
      get<Member[]>(studyPath + '/members'),
    ])
    return { study, detail, members }
  }, 10000)
  const edit = useEditor()
  if (!data) return <Notice error={error || '회차를 불러오는 중입니다.'} refresh={refresh} />
  const { study, detail, members } = data
  const s = detail.session
  const panel = { ...data, user, path, refresh }
  const can = (action: 'START_SESSION' | 'END_SESSION' | 'EDIT_SESSION') =>
    study.allowedActions.includes(action)
  function editPlan() {
    edit({
      title: '회차 계획 수정',
      fields: (
        <>
          <Field name="title" label="회차 제목" max={120} value={s.title} />
          <Field name="goal" label="이번 회차 학습 목표" multiline value={s.goal} />
          <Field
            name="description"
            label="설명 (선택)"
            multiline
            max={4000}
            value={s.description}
            required={false}
          />
          <Field
            name="scheduledAt"
            label="일정 (선택)"
            type="datetime-local"
            value={s.scheduledAt?.slice(0, 16)}
            required={false}
          />
          <label>
            녹화 예정 방식
            <select name="recording" defaultValue={s.recording}>
              {Object.entries(recordings).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <PresenterFields items={detail.presentations} members={members} />
        </>
      ),
      submit: async (f) => {
        const topics = f.getAll('topic')
        const presentations = f
          .getAll('presenterId')
          .map((id, i) => ({ presenterId: Number(id), topic: String(topics[i]).trim() }))
        await send(path, 'PUT', {
          version: s.version,
          title: field(f, 'title'),
          goal: field(f, 'goal'),
          description: field(f, 'description') || null,
          scheduledAt: field(f, 'scheduledAt') || null,
          recording: field(f, 'recording'),
          presentations,
        })
        await refresh()
      },
    })
  }
  function transition(next: 'start' | 'end') {
    const label = next === 'start' ? '회차 시작' : '회차 종료'
    edit({
      title: label,
      button: label,
      fields: (
        <p>
          {next === 'start'
            ? '시작하면 회차 목표와 준비 자료가 잠깁니다.'
            : '종료하면 준비 기록이 보존됩니다. 질문과 답변은 이어갈 수 있습니다.'}
        </p>
      ),
      submit: async () => {
        await send(path + '/' + next, 'POST')
        await refresh()
      },
    })
  }
  return (
    <>
      <a className="back" href={'#' + studyPath}>
        ← {study.title}
      </a>
      <header className="page-head">
        <div>
          <Stage>
            {s.sessionNo}회차 · {phases[s.status]}
          </Stage>
          <h1>{s.title}</h1>
          <p className="goal">{s.goal}</p>
        </div>
        <div className="actions">
          {s.status === 'PREPARING' && can('EDIT_SESSION') && (
            <button onClick={editPlan}>회차 계획 수정</button>
          )}
          {s.status === 'PREPARING' && can('START_SESSION') && (
            <button className="primary" onClick={() => transition('start')}>
              회차 시작
            </button>
          )}
          {s.status === 'IN_PROGRESS' && can('END_SESSION') && (
            <button className="primary" onClick={() => transition('end')}>
              회차 종료
            </button>
          )}
        </div>
      </header>
      <Notice error={error} refresh={refresh} />
      <section className="plan-summary">
        {s.description && <p>{s.description}</p>}
        {s.scheduledAt && <p>일정 · {s.scheduledAt.slice(0, 16).replace('T', ' ')}</p>}
        <p>녹화 예정 · {recordings[s.recording]}</p>
        {detail.presentations.length > 0 && (
          <ol>
            {detail.presentations.map((item, i) => (
              <li key={i}>
                {person(members, item.presenterId)} · {item.topic}
              </li>
            ))}
          </ol>
        )}
      </section>
      <CommonPanel {...panel} />
      <PersonalPanel {...panel} />
      <Materials {...panel} />
      <Questions {...panel} />
    </>
  )
}
