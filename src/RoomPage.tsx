import { useState } from 'react'
import { go, send } from './api'
import { studyPath } from './routes'
import { CommonPanel, Materials, PersonalPanel, Questions } from './SessionPanels'
import { LiveMark, Portrait } from './scene'
import { Notice, useEditor } from './ui'
import { person, recordings, roles } from './types'
import type { SessionViewProps } from './SessionPage'

export function RoomPage(p: SessionViewProps) {
  const { study, detail, members } = p
  const s = detail.session
  const edit = useEditor()
  const [prep, setPrep] = useState(false)
  function end() {
    edit({
      title: '회차 종료',
      button: '회차 종료',
      danger: true,
      fields: <p>종료하면 준비 기록이 보존됩니다. 질문과 답변은 기록에서 이어갈 수 있습니다.</p>,
      submit: async () => {
        await send(p.path + '/end', 'POST')
        await p.refresh()
      },
    })
  }
  return (
    <div className="room">
      <header className="room-top">
        <div>
          <p>
            {study.title} · {s.sessionNo}회차
          </p>
          <h1>{s.title}</h1>
        </div>
        <div className="room-actions">
          <span className="live-label">
            <LiveMark />
            진행 중
          </span>
          <button className="on-night" onClick={() => go(studyPath(study.id))}>
            나가기
          </button>
          {study.status === 'ACTIVE' && study.allowedActions.includes('END_SESSION') && (
            <button className="end" onClick={end}>
              회차 종료
            </button>
          )}
        </div>
      </header>
      <p className="room-goal">
        <span>이번 목표</span>
        {s.goal}
      </p>
      <section className="video" aria-label="화상">
        <div>
          <ul className={'people seats' + (members.length > 8 ? ' many' : '')}>
            {members.map((m) => (
              <li key={m.userId}>
                <Portrait id={m.userId} unlit />
                <strong>{m.displayName}</strong>
                <span>{roles[m.role]}</span>
              </li>
            ))}
          </ul>
          <p>화상은 아직 준비 중이에요. 연결되면 창문에 불이 켜져요.</p>
          <p className="small">녹화 예정 · {recordings[s.recording]}</p>
        </div>
      </section>
      <main className="room-main">
        <div className="room-cols">
          <div className="room-board">
            <Notice error={p.error} refresh={p.refresh} />
            <Questions {...p} />
          </div>
          <aside aria-label="회차 정보">
            {s.description && <p>{s.description}</p>}
            <section>
              <h2>발표 순서</h2>
              {detail.presentations.length ? (
                <ol>
                  {detail.presentations.map((x, i) => (
                    <li key={i}>
                      {person(members, x.presenterId)}, {x.topic}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted">정한 발표가 없어요.</p>
              )}
            </section>
            <Materials {...p} />
            {detail.commonTasks
              .filter((t) => detail.materials.some((m) => m.taskId === t.id))
              .map((t) => (
                <section key={t.id}>
                  <h3>{t.content}</h3>
                  <Materials {...p} taskId={t.id} />
                </section>
              ))}
            <button className="outline" aria-expanded={prep} onClick={() => setPrep(!prep)}>
              준비
            </button>
            {prep && (
              <div className="room-prep">
                <CommonPanel {...p} />
                <PersonalPanel {...p} />
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  )
}
