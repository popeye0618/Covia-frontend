import { useState } from 'react'
import { field, get, go, message, send, useRemote } from './api'
import { normalizeCode, studyPath } from './routes'
import { dateTime } from './format'
import { TopBar } from './TopBar'
import { Building, EmptyLot, Moon, wallColor } from './scene'
import { Field, Notice, PolicyFields, readPolicy, useEditor } from './ui'
import { roles, type Invite, type Study } from './types'

export function StudiesPage() {
  const { data, error, refresh } = useRemote(async () => {
    const [studies, invites] = await Promise.all([
      get<Study[]>('/studies'),
      get<Invite[]>('/study-invites/received'),
    ])
    return { studies, invites }
  })
  const edit = useEditor()
  const [inviteError, setInviteError] = useState('')
  const [accepting, setAccepting] = useState(false)
  function create() {
    edit({
      title: '스터디 만들기',
      button: '스터디 만들기',
      fields: (
        <>
          <p className="small muted">만든 사람이 스터디장이 돼요.</p>
          <Field name="title" label="스터디 이름" max={120} />
          <Field name="purpose" label="학습 목적" max={255} />
          <Field name="description" label="소개 (선택)" max={2000} multiline required={false} />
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
          description: field(f, 'description') || null,
          permissions: readPolicy(f),
        })
        go(studyPath(study.id))
      },
    })
  }
  async function accept(invite: Invite) {
    setAccepting(true)
    setInviteError('')
    try {
      const study = await send<Study>('/study-invites/' + invite.id + '/accept', 'POST')
      go(studyPath(study.id))
    } catch (e) {
      setInviteError(message(e))
      setAccepting(false)
      await refresh()
    }
  }
  return (
    <>
      <div className="night street-night">
        <Moon className="moon-street" />
        <TopBar bare />
        <div className="street-head">
          <h1>내 스터디</h1>
          <button className="sun lg" onClick={create}>
            스터디 만들기
          </button>
        </div>
        <div className="wrap-wide">
          <Notice error={error} refresh={refresh} />
          {!data && !error && <p aria-live="polite">불러오는 중이에요.</p>}
        </div>
        {data?.studies.length === 0 && (
          <div className="street">
            <div className="house empty-lot">
              <EmptyLot />
              <span className="doorplate">
                <span className="title">아직 참여한 스터디가 없어요</span>
                <span className="purpose">
                  스터디를 만들거나 받은 초대 코드로 참여해 보세요.
                </span>
              </span>
            </div>
          </div>
        )}
        {!!data?.studies.length && (
          <div className="street">
            {/* 운영 중인 스터디를 앞에 둔다. 정렬이 안정적이라 묶음 안은 서버 순서다. */}
            {[...data.studies]
              .sort((a, b) => Number(a.status === 'CLOSED') - Number(b.status === 'CLOSED'))
              .map((s) => (
                <a key={s.id} className="house" href={'#' + studyPath(s.id)}>
                  <Building id={s.id} dark={s.status === 'CLOSED'} />
                  <span className="doorplate" style={{ background: wallColor(s.id) }}>
                    <span className="role-line">
                      {s.status === 'CLOSED' && '종료된 스터디 · '}
                      {roles[s.myRole]}
                    </span>
                    <span className="title">{s.title}</span>
                    <span className="purpose">{s.purpose}</span>
                  </span>
                </a>
              ))}
          </div>
        )}
        <div className="ground" aria-hidden="true" />
      </div>
      <main className="doorstep">
        <section>
          <h2>받은 초대</h2>
          <Notice error={inviteError} />
          {data?.invites.length ? (
            <div className="list">
              {data.invites.map((i) => (
                <div className="li row wrap" key={i.id}>
                  <div className="grow">
                    <h3>{i.studyTitle}</h3>
                    <p className="meta">
                      {i.inviterDisplayName}님의 초대 · {dateTime(i.expiresAt)}까지
                    </p>
                  </div>
                  {i.status === 'PENDING' ? (
                    <button className="primary" disabled={accepting} onClick={() => void accept(i)}>
                      초대 수락
                    </button>
                  ) : (
                    <span className="badge">만료됨</span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="list-empty">받은 이메일 초대가 없어요.</p>
          )}
        </section>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const code = normalizeCode(String(new FormData(e.currentTarget).get('code')))
            go('/join?code=' + encodeURIComponent(code))
          }}
        >
          <h2>
            <label htmlFor="join-code">초대 코드로 참여</label>
          </h2>
          <div className="code-row">
            <input id="join-code" name="code" placeholder="8자리 코드" maxLength={12} required />
            <button className="dark">확인</button>
          </div>
        </form>
      </main>
    </>
  )
}
