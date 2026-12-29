import { useState } from 'react'
import { field, send } from './api'
import { useChecks } from './checks'
import { Field, Icon, Notice, StateBadge, SummaryBadge, useEditor } from './ui'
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
  type QuestionState,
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
  const checks = useChecks(p.path, p.refresh)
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
  return (
    <section className="formsec">
      <div className="section-head">
        <h2>공통 준비</h2>
        {manage && (
          <button className="sm" onClick={() => taskForm()}>
            <Icon name="plus" />
            공통 준비 추가
          </button>
        )}
      </div>
      {preparing(p) && (
        <p className="desc">모임 전에 모두가 해 올 일이에요. 체크는 바로 저장되고 멤버에게 보여요.</p>
      )}
      <Notice error={checks.error} />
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
                checked={checks.checked(t, p.user)}
                disabled={!preparing(p) || t.id in checks.pending}
                onChange={(e) => void checks.check(t, e.target.checked)}
              />
              {t.content}
            </label>
            {manage && (
              <div className="actions">
                <button className="sm" onClick={() => taskForm(t)}>수정</button>
                <button
                  className="sm"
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
    <section className="formsec">
      <div className="section-head">
        <h2>개인 준비</h2>
        {preparing(p) && (
          <button className="sm" onClick={() => form()}>
            <Icon name="plus" />
            개인 준비 추가
          </button>
        )}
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
              <button className="sm" onClick={() => form(t)}>수정</button>
              <button
                className="sm"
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
    <Tag className={isTask ? 'task-materials' : 'formsec'}>
      <div className="section-head">
        {isTask ? <small>항목 자료</small> : <h2>회차 공용 자료</h2>}
        {manage && (
          <div className="actions">
            <button className="sm" onClick={() => link()}>
              링크 추가
            </button>
            <button className="sm" onClick={() => upload()}>
              파일 첨부
            </button>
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
              <button className="sm" onClick={() => (m.url ? link(m) : upload(m))}>
                {m.url ? '수정' : '교체'}
              </button>
              <button
                className="sm"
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
  const [filter, setFilter] = useState<QuestionState | 'ALL'>('ALL')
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
              <p className="small muted">상태와 답변 요약은 질문을 쓴 사람이 정리해요.</p>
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
  const count = (state: QuestionState) =>
    p.detail.questions.filter((q) => q.state === state).length
  const list = p.detail.questions.filter((q) => filter === 'ALL' || q.state === filter)
  return (
    <section className="formsec">
      <div className="section-head">
        <h2>질문과 답변</h2>
        {canWrite && (
          <button className="sm" onClick={() => question()}>
            <Icon name="plus" />
            질문 등록
          </button>
        )}
      </div>
      {p.detail.session.status === 'IN_PROGRESS' && (
        <p className="desc">
          진행 중에는 읽기만 할 수 있어요. 답변은 종료한 뒤 회차 기록에서 써요.
        </p>
      )}
      {p.detail.questions.length > 0 && (
        <div className="chips" role="group" aria-label="질문 걸러 보기">
          {(['ALL', 'PENDING', 'RESOLVED', 'ON_HOLD'] as const).map((key) => (
            <button
              key={key}
              className="chip"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {key === 'ALL' ? '전체' : states[key]}
              <span className="n">{key === 'ALL' ? p.detail.questions.length : count(key)}</span>
            </button>
          ))}
        </div>
      )}
      {!list.length && (
        <p className="muted">
          {p.detail.questions.length ? '이 상태의 질문이 없어요.' : '등록된 질문이 없습니다.'}
        </p>
      )}
      {list.map((q) => (
        <article className="qa" key={q.id}>
          <div className="row wrap">
            <StateBadge state={q.state} />
            <SummaryBadge summary={q.summary} />
          </div>
          <h3>{q.content}</h3>
          <p className="tiny muted">{person(p.members, q.authorId)}</p>
          {q.summary && <p className="summary">답변 요약 · {q.summary}</p>}
          {q.answers.map((a) => (
            <div className="ans" key={a.id}>
              <p>
                <strong>{person(p.members, a.authorId)}</strong> <span>{a.content}</span>
              </p>
              {canWrite && a.authorId === p.user && (
                <div className="row wrap">
                  <button className="sm ghost" onClick={() => answer(q, a)}>
                    답변 수정
                  </button>
                  <button
                    className="sm ghost"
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
            <div className="row wrap actions">
              <button className="sm" onClick={() => answer(q)}>
                답변 작성
              </button>
              {q.authorId === p.user && (
                <button className="sm ghost" onClick={() => question(q)}>
                  질문 수정
                </button>
              )}
            </div>
          )}
        </article>
      ))}
    </section>
  )
}
