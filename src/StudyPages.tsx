import { useState } from 'react'
import { field, get, go, send, useRemote } from './api'
import { Field, Notice, PolicyFields, readPolicy, Stage, useEditor } from './ui'
import { actions, phases, roles, type Action, type Header, type Member, type Study } from './types'

export function Studies() {
  const { data, error, refresh } = useRemote(() => get<Study[]>('/studies'))
  const edit = useEditor()
  function create() {
    edit({
      title: '스터디 만들기',
      button: '스터디 만들기',
      fields: (
        <>
          <Field name="title" label="스터디 이름" max={120} />
          <Field name="purpose" label="학습 목적" max={255} />
          <details>
            <summary>초기 권한 설정</summary>
            <PolicyFields />
          </details>
        </>
      ),
      submit: async (f) => {
        const study = await send<Study>('/studies', 'POST', {
          title: field(f, 'title'),
          purpose: field(f, 'purpose'),
          permissions: readPolicy(f),
        })
        go('/studies/' + study.id)
      },
    })
  }
  function join() {
    edit({
      title: '코드로 참여',
      button: '스터디 참여',
      fields: <Field name="code" label="초대 코드" max={8} />,
      submit: async (f) => {
        const study = await send<Study>('/study-invites/join', 'POST', {
          code: field(f, 'code').toUpperCase(),
        })
        go('/studies/' + study.id)
      },
    })
  }
  return (
    <>
      <header className="page-head">
        <div>
          <h1>내 스터디</h1>
        </div>
        <div className="actions">
          <button onClick={join}>코드로 참여</button>
          <button className="primary" onClick={create}>
            스터디 만들기
          </button>
        </div>
      </header>
      <Notice error={error} refresh={refresh} />
      {data?.length === 0 && (
        <div className="empty">
          아직 참여한 스터디가 없습니다. 스터디를 만들거나 초대 코드로 참여하세요.
        </div>
      )}
      <div className="cards">
        {data?.map((s) => (
          <a key={s.id} className="study-card" href={'#/studies/' + s.id}>
            <Stage>{s.status === 'CLOSED' ? '종료' : roles[s.myRole]}</Stage>
            <h2>{s.title}</h2>
            <p>{s.purpose}</p>
          </a>
        ))}
      </div>
    </>
  )
}

export function StudyHome({ id }: { id: number }) {
  const path = '/studies/' + id
  const { data, error, refresh } = useRemote(async () => {
    const [study, sessions, members] = await Promise.all([
      get<Study>(path),
      get<Header[]>(path + '/sessions'),
      get<Member[]>(path + '/members'),
    ])
    return { study, sessions, members }
  }, 10000)
  const edit = useEditor()
  const [invite, setInvite] = useState('')
  if (!data) return <Notice error={error || '스터디를 불러오는 중입니다.'} refresh={refresh} />
  const { study, sessions, members } = data
  const active = study.status === 'ACTIVE'
  const leader = study.myRole === 'LEADER'
  const create = () => {
    let key = crypto.randomUUID()
    let previous = ''
    edit({
      title: sessions.length ? '회차 만들기' : '첫 회차 만들기',
      button: '회차 만들기',
      fields: (
        <>
          <Field name="title" label="회차 제목" max={120} />
          <Field name="goal" label="이번 회차 학습 목표" multiline />
          <Field name="scheduledAt" label="일정 (선택)" type="datetime-local" required={false} />
          <Field name="description" label="설명 (선택)" max={4000} multiline required={false} />
        </>
      ),
      submit: async (f) => {
        const body = {
          title: field(f, 'title'),
          goal: field(f, 'goal'),
          scheduledAt: field(f, 'scheduledAt') || null,
          description: field(f, 'description') || null,
        }
        const signature = JSON.stringify(body)
        if (previous && previous !== signature) key = crypto.randomUUID()
        previous = signature
        const s = await send<Header>(path + '/sessions', 'POST', body, { 'Idempotency-Key': key })
        go(path + '/sessions/' + s.id)
      },
    })
  }
  function settings() {
    edit({
      title: '스터디 권한 설정',
      fields: <PolicyFields values={study.permissions} />,
      submit: async (f) => {
        const policy = readPolicy(f)
        const changed = Object.fromEntries(
          Object.keys(actions)
            .filter((k) => policy[k] !== study.permissions[k as Action])
            .map((k) => [k, policy[k]]),
        )
        if (Object.keys(changed).length)
          await send(path + '/permissions', 'PATCH', { permissions: changed })
        await refresh()
      },
    })
  }
  return (
    <>
      <a className="back" href="#/studies">
        ← 내 스터디
      </a>
      <header className="page-head">
        <div>
          <Stage>{active ? roles[study.myRole] : '종료된 스터디'}</Stage>
          <h1>{study.title}</h1>
          <p>{study.purpose}</p>
        </div>
        {active && leader && <button onClick={settings}>권한 설정</button>}
      </header>
      <Notice error={error} refresh={refresh} />
      <section className="panel">
        <div className="section-head">
          <h2>회차</h2>
          {study.allowedActions.includes('CREATE_SESSION') && (
            <button className="primary" onClick={create}>
              {sessions.length ? '회차 만들기' : '첫 회차 만들기'}
            </button>
          )}
        </div>
        {!sessions.length && <p className="empty">아직 만들어진 회차가 없습니다.</p>}
        {sessions.map((s) => (
          <a className="session-row" key={s.id} href={'#' + path + '/sessions/' + s.id}>
            <span className="number">{s.sessionNo}회차</span>
            <div>
              <strong>{s.title}</strong>
              <small>{s.goal}</small>
            </div>
            <Stage>{phases[s.status]}</Stage>
          </a>
        ))}
      </section>
      <section className="panel">
        <div className="section-head">
          <h2>
            멤버 <small>{members.length}</small>
          </h2>
          {active && leader && (
            <button
              onClick={() =>
                edit({
                  title: '초대 코드 발급',
                  button: '발급',
                  fields: <p>멤버에게 전달할 1시간 유효 코드를 발급합니다.</p>,
                  submit: async () => {
                    const r = await send<{ code: string }>(path + '/invite-codes', 'POST')
                    setInvite(r.code)
                  },
                })
              }
            >
              초대 코드 발급
            </button>
          )}
        </div>
        {active && leader && invite && (
          <p>
            초대 코드 <strong data-testid="invite-code">{invite}</strong>
          </p>
        )}
        <div className="people">
          {members.map((m) => (
            <span key={m.userId}>
              {m.displayName} <small>{roles[m.role]}</small>
            </span>
          ))}
        </div>
      </section>
      <div className="actions">
        {leader && active ? (
          <button
            onClick={() =>
              edit({
                title: '스터디 종료',
                button: '스터디 종료',
                danger: true,
                fields: <p>종료하면 멤버는 남아 있는 회차와 자료를 읽을 수 있습니다.</p>,
                submit: async () => {
                  await send(path + '/close', 'POST', {
                    expectedLeaderVersion: study.leaderVersion,
                  })
                  await refresh()
                },
              })
            }
          >
            스터디 종료
          </button>
        ) : (
          <button
            onClick={() =>
              edit({
                title: '스터디 나가기',
                button: '나가기',
                danger: true,
                fields: <p>나가면 이 스터디의 회차와 자료에 접근할 수 없습니다.</p>,
                submit: async () => {
                  await send(path + '/members/me', 'DELETE')
                  go('/studies')
                },
              })
            }
          >
            스터디 나가기
          </button>
        )}
      </div>
    </>
  )
}
