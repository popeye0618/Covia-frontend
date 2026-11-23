import { useState } from 'react'
import { field, message, send } from './api'
import { Field, Notice, Stage, useEditor } from './ui'
import {
  person,
  states,
  type Detail,
  type Member,
  type Study,
  type CommonTask,
  type PersonalTask,
  type Material,
  type Question,
  type Answer,
} from './types'

export type PanelProps = {
  study: Study
  detail: Detail
  members: Member[]
  user: number
  path: string
  refresh: () => Promise<void>
}
const preparing = (p: PanelProps) =>
  p.study.status === 'ACTIVE' && p.detail.session.status === 'PREPARING'
const versionUrl = (path: string, version: number) => path + '?version=' + version
export function CommonPanel(p: PanelProps) {
  const edit = useEditor()
  const [error, setError] = useState('')
  const [pendingChecks, setPendingChecks] = useState<Record<number, boolean>>({})
  const list = p.detail.commonTasks
  const manage = preparing(p) && p.study.allowedActions.includes('SET_COMMON_TASK')
  const resource = p.path + '/common-tasks'
  function taskForm(t?: CommonTask) {
    edit({
      title: t ? '공통 준비 수정' : '공통 준비 추가',
      fields: (
        <>
          <Field name="content" label="준비 항목" value={t?.content} />
          <Field
            name="activity"
            label="활동 유형 (선택)"
            value={t?.activity}
            max={40}
            required={false}
          />
          {t && t.checkedBy.length > 0 && (
            <label>
              기존 완료 체크
              <select required name="checks" defaultValue="">
                <option value="" disabled>
                  처리 방법 선택
                </option>
                <option value="KEEP">체크 유지</option>
                <option value="RESET">전체 해제</option>
              </select>
            </label>
          )}
        </>
      ),
      submit: async (f) => {
        await send(t ? resource + '/' + t.id : resource, t ? 'PUT' : 'POST', {
          content: field(f, 'content'),
          activity: field(f, 'activity') || null,
          ...(t ? { version: t.version, checks: field(f, 'checks') || null } : {}),
        })
        await p.refresh()
      },
    })
  }
  async function check(t: CommonTask, checked: boolean) {
    setError('')
    setPendingChecks((previous) => ({ ...previous, [t.id]: checked }))
    try {
      await send(resource + '/' + t.id + '/checks/me', 'PUT', { checked, taskVersion: t.version })
    } catch (e) {
      setError(message(e))
    }
    await p.refresh()
    setPendingChecks((previous) => {
      const next = { ...previous }
      delete next[t.id]
      return next
    })
  }
  return (
    <section className="panel">
      <div className="section-head">
        <h2>공통 준비</h2>
        {manage && <button onClick={() => taskForm()}>공통 준비 추가</button>}
      </div>
      <Notice error={error} />
      {!list.length && <p className="muted">준비 항목 없음</p>}
      {list.length > 0 && (
        <div className="readiness">
          {p.members.map((m) => {
            const count = list.filter((t) => t.checkedBy.includes(m.userId)).length
            return (
              <div key={m.userId}>
                <span>
                  {m.displayName}
                  {m.userId === p.user ? ' (나)' : ''}
                </span>
                <progress value={count} max={list.length} />
                <small>
                  {count}/{list.length} · {Math.round((100 * count) / list.length)}%
                </small>
              </div>
            )
          })}
        </div>
      )}
      {list.map((t) => (
        <article className="entry" key={t.id}>
          <div className="section-head">
            <label className="check">
              <input
                type="checkbox"
                checked={pendingChecks[t.id] ?? t.checkedBy.includes(p.user)}
                disabled={!preparing(p) || t.id in pendingChecks}
                onChange={(e) => void check(t, e.target.checked)}
              />
              {t.content}
            </label>
            {manage && (
              <div className="actions">
                <button onClick={() => taskForm(t)}>수정</button>
                <button
                  onClick={() =>
                    edit({
                      title: '공통 준비 삭제',
                      button: '삭제',
                      danger: true,
                      fields: <p>이 항목의 완료 체크와 첨부 자료도 삭제합니다.</p>,
                      submit: async () => {
                        await send(versionUrl(resource + '/' + t.id, t.version), 'DELETE')
                        await p.refresh()
                      },
                    })
                  }
                >
                  삭제
                </button>
              </div>
            )}
          </div>
          {t.activity && <small>{t.activity}</small>}
          <details>
            <summary>멤버별 완료 현황</summary>
            <ul>
              {p.members.map((m) => (
                <li key={m.userId}>
                  {m.displayName} · {t.checkedBy.includes(m.userId) ? '완료' : '미완료'}
                </li>
              ))}
            </ul>
          </details>
          <Materials {...p} taskId={t.id} />
        </article>
      ))}
    </section>
  )
}

export function PersonalPanel(p: PanelProps) {
  const edit = useEditor()
  const base = p.path + '/personal-tasks'
  const canAssign = p.study.allowedActions.includes('ASSIGN_PERSONAL_TASK')
  function form(t?: PersonalTask) {
    edit({
      title: t ? '개인 준비 수정' : '개인 준비 추가',
      fields: (
        <>
          {!t && canAssign && (
            <label>
              담당자
              <select name="owner" defaultValue={p.user}>
                {p.members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Field name="content" label="개인 준비 내용" value={t?.content} />
        </>
      ),
      submit: async (f) => {
        await send(
          t ? base + '/' + t.id : base,
          t ? 'PUT' : 'POST',
          t
            ? { content: field(f, 'content'), version: t.version }
            : { ownerId: Number(f.get('owner') || p.user), content: field(f, 'content') },
        )
        await p.refresh()
      },
    })
  }
  return (
    <section className="panel">
      <div className="section-head">
        <h2>개인 준비</h2>
        {preparing(p) && <button onClick={() => form()}>개인 준비 추가</button>}
      </div>
      {!p.detail.personalTasks.length && <p className="muted">등록된 개인 준비가 없습니다.</p>}
      {p.detail.personalTasks.map((t) => (
        <article className="entry" key={t.id}>
          <strong>{t.content}</strong>
          <p>
            {person(p.members, t.ownerId)} ·{' '}
            {t.ownerId === t.createdBy ? '직접 작성' : person(p.members, t.createdBy) + ' 배정'}
          </p>
          {preparing(p) && t.ownerId === p.user && (
            <div className="actions">
              <button onClick={() => form(t)}>수정</button>
              <button
                onClick={() =>
                  edit({
                    title: '개인 준비 삭제',
                    danger: true,
                    button: '삭제',
                    fields: <p>{t.content}</p>,
                    submit: async () => {
                      await send(versionUrl(base + '/' + t.id, t.version), 'DELETE')
                      await p.refresh()
                    },
                  })
                }
              >
                삭제
              </button>
            </div>
          )}
        </article>
      ))}
    </section>
  )
}

export function Materials(p: PanelProps & { taskId?: number }) {
  const edit = useEditor()
  const isTask = p.taskId !== undefined
  const items = p.detail.materials.filter((m) => (m.taskId ?? null) === (p.taskId ?? null))
  const manage =
    preparing(p) && p.study.allowedActions.includes(isTask ? 'SET_COMMON_TASK' : 'EDIT_SESSION')
  const root = p.path + '/materials'
  function link(m?: Material) {
    edit({
      title: m ? '링크 수정' : '링크 추가',
      fields: (
        <>
          <Field label="자료 이름" name="title" max={255} value={m?.title} />
          <Field label="웹 주소" name="url" type="url" max={2048} value={m?.url} />
        </>
      ),
      submit: async (f) => {
        await send(m ? root + '/' + m.id + '/link' : root + '/links', m ? 'PUT' : 'POST', {
          title: field(f, 'title'),
          url: field(f, 'url'),
          ...(m ? { version: m.version } : { taskId: p.taskId }),
        })
        await p.refresh()
      },
    })
  }
  function upload(m?: Material) {
    edit({
      title: m ? '파일 교체' : '파일 첨부',
      button: m ? '교체' : '업로드',
      fields: (
        <>
          <label>
            자료 파일
            <input
              required
              name="file"
              type="file"
              accept=".pdf,.pptx,.docx,.txt,.md,.png,.jpg,.jpeg"
            />
          </label>
          <small>PDF, PPTX, DOCX, TXT, MD, PNG, JPEG · 파일당 20 MiB · 회차당 20개</small>
        </>
      ),
      submit: async (f) => {
        const file = f.get('file')
        if (!(file instanceof File) || !file.size || file.size > 20 * 1024 * 1024)
          throw new Error('20 MiB 이하의 파일을 선택해주세요.')
        const url = m
          ? versionUrl(root + '/' + m.id + '/file', m.version)
          : root + '/files' + (isTask ? '?taskId=' + p.taskId : '')
        await send(url, m ? 'PUT' : 'POST', f)
        await p.refresh()
      },
    })
  }
  const Tag = isTask ? 'div' : 'section'
  return (
    <Tag className={isTask ? 'task-materials' : 'panel'}>
      <div className="section-head">
        {isTask ? <small>항목 자료</small> : <h2>회차 공용 자료</h2>}
        {manage && (
          <div className="actions">
            <button onClick={() => link()}>링크 추가</button>
            <button onClick={() => upload()}>파일 첨부</button>
          </div>
        )}
      </div>
      {!items.length && !isTask && <p className="muted">등록된 자료가 없습니다.</p>}
      {items.map((m) => (
        <div className="material" key={m.id}>
          <a
            href={m.url || '/api' + root + '/' + m.id + '/download'}
            target={m.url ? '_blank' : undefined}
            rel="noreferrer"
          >
            {m.title}
          </a>
          <small>
            {m.url ? '링크' : Math.max(1, Math.ceil((m.sizeBytes || 0) / 1024)) + ' KiB'}
          </small>
          {manage && (
            <div className="actions">
              <button onClick={() => (m.url ? link(m) : upload(m))}>
                {m.url ? '수정' : '교체'}
              </button>
              <button
                onClick={() =>
                  edit({
                    title: '자료 삭제',
                    danger: true,
                    button: '삭제',
                    fields: <p>{m.title}</p>,
                    submit: async () => {
                      await send(versionUrl(root + '/' + m.id, m.version), 'DELETE')
                      await p.refresh()
                    },
                  })
                }
              >
                삭제
              </button>
            </div>
          )}
        </div>
      ))}
    </Tag>
  )
}

export function Questions(p: PanelProps) {
  const edit = useEditor()
  const canWrite = p.study.status === 'ACTIVE' && p.detail.session.status !== 'IN_PROGRESS'
  const root = p.path + '/questions'
  function question(q?: Question) {
    edit({
      title: q ? '질문 수정' : '질문 등록',
      fields: (
        <>
          <Field label="질문 내용" name="content" multiline max={4000} value={q?.content} />
          {q && (
            <>
              <label>
                질문 상태
                <select name="state" defaultValue={q.state}>
                  {Object.entries(states).map(([key, val]) => (
                    <option key={key} value={key}>
                      {val}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label="답변 요약 (선택)"
                name="summary"
                multiline
                max={4000}
                value={q.summary}
                required={false}
              />
            </>
          )}
        </>
      ),
      submit: async (f) => {
        await send(q ? root + '/' + q.id : root, q ? 'PUT' : 'POST', {
          content: field(f, 'content'),
          ...(q
            ? { version: q.version, state: field(f, 'state'), summary: field(f, 'summary') || null }
            : {}),
        })
        await p.refresh()
      },
    })
  }
  function answer(q: Question, a?: Answer) {
    const path = root + '/' + q.id + '/answers'
    edit({
      title: a ? '답변 수정' : '답변 작성',
      fields: <Field label="답변 내용" name="content" multiline max={4000} value={a?.content} />,
      submit: async (f) => {
        await send(a ? path + '/' + a.id : path, a ? 'PUT' : 'POST', {
          content: field(f, 'content'),
          ...(a ? { version: a.version } : {}),
        })
        await p.refresh()
      },
    })
  }
  return (
    <section className="panel">
      <div className="section-head">
        <h2>질문과 답변</h2>
        {canWrite && <button onClick={() => question()}>질문 등록</button>}
      </div>
      {!p.detail.questions.length && <p className="muted">등록된 질문이 없습니다.</p>}
      {p.detail.questions.map((q) => (
        <article className="entry" key={q.id}>
          <Stage>{states[q.state]}</Stage>
          <h3>{q.content}</h3>
          <small>{person(p.members, q.authorId)}</small>
          {q.summary && <p>답변 요약 · {q.summary}</p>}
          {q.answers.map((a) => (
            <div className="answer" key={a.id}>
              <p>{a.content}</p>
              <small>{person(p.members, a.authorId)}</small>
              {canWrite && a.authorId === p.user && (
                <div className="actions">
                  <button onClick={() => answer(q, a)}>답변 수정</button>
                  <button
                    onClick={() =>
                      edit({
                        title: '답변 삭제',
                        danger: true,
                        button: '삭제',
                        fields: <p>{a.content}</p>,
                        submit: async () => {
                          await send(
                            versionUrl(root + '/' + q.id + '/answers/' + a.id, a.version),
                            'DELETE',
                          )
                          await p.refresh()
                        },
                      })
                    }
                  >
                    답변 삭제
                  </button>
                </div>
              )}
            </div>
          ))}
          {canWrite && (
            <div className="actions">
              {q.authorId === p.user && <button onClick={() => question(q)}>질문 수정</button>}
              <button onClick={() => answer(q)}>답변 작성</button>
            </div>
          )}
        </article>
      ))}
    </section>
  )
}
