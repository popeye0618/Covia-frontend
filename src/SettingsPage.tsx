import { useState } from 'react'
import { field, get, message, send, useRemote } from './api'
import { dateTime } from './format'
import { Loading, ThinBand } from './TopBar'
import { Portrait } from './scene'
import { Field, Notice, PolicyFields, readPolicy, RoleBadge, useEditor } from './ui'
import { actions, scopes, type Action, type Member, type RemovedMember, type Study } from './types'

export function SettingsPage({
  id,
  user,
  leave,
}: {
  id: number
  user: number
  leave: () => Promise<void>
}) {
  const path = '/studies/' + id
  const { data, error, refresh } = useRemote(async () => {
    const [study, members] = await Promise.all([
      get<Study>(path),
      get<Member[]>(path + '/members'),
    ])
    // 종료 후에는 allowedActions가 비어도 강퇴 목록은 기존 권한으로 읽을 수 있다.
    const removal =
      study.status === 'ACTIVE'
        ? study.allowedActions.includes('REMOVE_STUDY_MEMBER')
        : study.myRole === 'LEADER' ||
          (study.myRole === 'OPERATOR' &&
            study.permissions.REMOVE_STUDY_MEMBER === 'LEADER_AND_OPERATORS')
    const removed = removal ? await get<RemovedMember[]>(path + '/removed-members') : undefined
    return { study, members, removed }
  })
  const edit = useEditor()
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  if (!data) return <Loading error={error} refresh={refresh} />
  const { study, members, removed } = data
  const active = study.status === 'ACTIVE'
  const leader = study.myRole === 'LEADER'
  const manage = active && leader
  const removable = (m: Member) =>
    active &&
    study.allowedActions.includes('REMOVE_STUDY_MEMBER') &&
    m.userId !== user &&
    m.role !== 'LEADER' &&
    (leader || m.role === 'MEMBER')

  function editInfo() {
    edit({
      title: '스터디 정보 수정',
      fields: (
        <>
          <Field name="title" label="스터디 이름" max={120} value={study.title} />
          <Field name="purpose" label="학습 목적" max={255} value={study.purpose} />
          <Field
            name="description"
            label="소개 (선택)"
            max={2000}
            multiline
            required={false}
            value={study.description}
          />
        </>
      ),
      submit: async (f) => {
        await send(path, 'PATCH', {
          title: field(f, 'title'),
          purpose: field(f, 'purpose'),
          description: field(f, 'description') || null,
        })
        window.dispatchEvent(new Event('covia-refresh'))
      },
    })
  }
  function editPolicy() {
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
  async function changeRole(m: Member) {
    setBusy(true)
    setFailure('')
    try {
      await send(path + '/members/' + m.userId + '/role', 'PATCH', {
        role: m.role === 'OPERATOR' ? 'MEMBER' : 'OPERATOR',
      })
    } catch (e) {
      setFailure(message(e))
    }
    await refresh()
    setBusy(false)
  }
  function confirm(
    title: string,
    button: string,
    text: string,
    run: () => Promise<unknown>,
    danger = true,
  ) {
    edit({
      title,
      button,
      danger,
      fields: <p>{text}</p>,
      submit: async () => {
        await run()
      },
    })
  }
  function transfer() {
    edit({
      title: '스터디장 승계',
      button: '승계',
      danger: true,
      fields: (
        <>
          <p>승계하면 바로 스터디원이 되고, 발급한 초대는 쓸 수 없게 돼요.</p>
          <label>
            다음 스터디장
            <select name="successor" required defaultValue="">
              <option value="" disabled>
                선택
              </option>
              {members
                .filter((m) => m.userId !== user)
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.displayName}
                  </option>
                ))}
            </select>
          </label>
        </>
      ),
      submit: async (f) => {
        await send(path + '/leader', 'PATCH', {
          newLeaderUserId: Number(f.get('successor')),
          expectedLeaderVersion: study.leaderVersion,
        })
        await refresh()
      },
    })
  }
  return (
    <>
      <ThinBand study={study} active="settings" />
      <main className="page">
        <div className="page-head">
          <h1>스터디 설정</h1>
          <p className="sub">
            {active ? '정보, 권한, 멤버를 확인하고 관리해요.' : '종료된 스터디예요. 읽기만 할 수 있어요.'}
          </p>
        </div>
        <Notice error={error} refresh={refresh} />
        <section className="section">
          <div className="section-head">
            <h2>스터디 정보</h2>
            {manage && (
              <button className="sm" onClick={editInfo}>
                정보 수정
              </button>
            )}
          </div>
          <dl className="kv">
            <dt>이름</dt>
            <dd>{study.title}</dd>
            <dt>학습 목적</dt>
            <dd>{study.purpose}</dd>
            <dt>소개</dt>
            <dd>{study.description || '없음'}</dd>
          </dl>
        </section>
        <section className="section">
          <div className="section-head">
            <h2>권한</h2>
            {manage && (
              <button className="sm" onClick={editPolicy}>
                권한 설정
              </button>
            )}
          </div>
          <dl className="kv wide">
            {(Object.keys(actions) as Action[]).map((a) => (
              <div key={a}>
                <dt>{actions[a]}</dt>
                <dd>{scopes[study.permissions[a]]}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="section">
          <div className="sh">
            <h2>멤버</h2>
            <span className="note">{members.length}명</span>
          </div>
          <Notice error={failure} />
          <div className="list">
            {members.map((m) => (
              <div className="li row wrap" key={m.userId}>
                <Portrait id={m.userId} />
                <span className="grow">
                  {m.displayName}
                  {m.userId === user && <span className="tiny muted"> (나)</span>}
                </span>
                <RoleBadge role={m.role} />
                {manage && m.role !== 'LEADER' && (
                  <button className="sm" disabled={busy} onClick={() => void changeRole(m)}>
                    {m.role === 'OPERATOR' ? '운영자 해제' : '운영자 지정'}
                  </button>
                )}
                {removable(m) && (
                  <button
                    className="sm danger"
                    onClick={() =>
                      confirm(
                        '스터디원 강퇴',
                        '강퇴',
                        m.displayName + '님을 강퇴할까요? 스터디장이 해제하기 전에는 다시 참여할 수 없어요.',
                        async () => {
                          await send(path + '/members/' + m.userId, 'DELETE')
                          await refresh()
                        },
                      )
                    }
                  >
                    강퇴
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
        {removed && (
          <section className="section">
            <div className="sh">
              <h2>강퇴 목록</h2>
              <span className="note">{removed.length}명</span>
            </div>
            {removed.length ? (
              <div className="list">
                {removed.map((m) => (
                  <div className="li row wrap" key={m.userId}>
                    <span className="grow">{m.displayName}</span>
                    <span className="tiny muted">{dateTime(m.removedAt)}</span>
                    {manage && (
                      <button
                        className="sm"
                        onClick={() =>
                          confirm(
                            '강퇴 해제',
                            '해제',
                            m.displayName + '님의 강퇴를 해제해요. 새 초대를 받아야 다시 참여할 수 있어요.',
                            async () => {
                              await send(path + '/removed-members/' + m.userId, 'DELETE')
                              await refresh()
                            },
                            false,
                          )
                        }
                      >
                        강퇴 해제
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="list-empty">강퇴한 멤버가 없어요.</p>
            )}
          </section>
        )}
        <section className="section">
          <div className="sh">
            <h2>{manage ? '승계와 종료' : '스터디 나가기'}</h2>
          </div>
          <div className="stack">
            {manage ? (
              <>
                <p className="small muted">
                  스터디장은 승계하거나 스터디를 종료한 뒤에 나갈 수 있어요.
                </p>
                <div className="row wrap">
                  <button disabled={members.length < 2} onClick={transfer}>
                    스터디장 승계
                  </button>
                  <button
                    className="danger"
                    onClick={() =>
                      confirm(
                        '스터디 종료',
                        '스터디 종료',
                        '종료하면 멤버는 남아 있는 회차와 자료를 읽을 수만 있어요. 되돌릴 수 없어요.',
                        async () => {
                          await send(path + '/close', 'POST', {
                            expectedLeaderVersion: study.leaderVersion,
                          })
                          await refresh()
                        },
                      )
                    }
                  >
                    스터디 종료
                  </button>
                </div>
              </>
            ) : (
              <button
                className="danger"
                onClick={() =>
                  confirm(
                    '스터디 나가기',
                    '나가기',
                    '나가면 이 스터디의 회차와 자료에 접근할 수 없습니다.',
                    leave,
                  )
                }
              >
                스터디 나가기
              </button>
            )}
          </div>
        </section>
      </main>
    </>
  )
}
