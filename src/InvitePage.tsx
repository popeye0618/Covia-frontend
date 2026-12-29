import { useState, type FormEvent } from 'react'
import { field, get, message, send, useRemote } from './api'
import { dateTime } from './format'
import { studyPath } from './routes'
import { Loading, ThinBand } from './TopBar'
import { Back, Icon, Notice } from './ui'
import type { Invite, Study } from './types'

export function InvitePage({ id }: { id: number }) {
  const path = '/studies/' + id
  const { data, error, refresh } = useRemote(async () => {
    const study = await get<Study>(path)
    const allowed = study.myRole === 'LEADER' && study.status === 'ACTIVE'
    return { study, allowed, sent: allowed ? await get<Invite[]>(path + '/invites') : [] }
  })
  const [code, setCode] = useState<{ code: string; expiresAt: string }>()
  const [failure, setFailure] = useState('')
  const [mailFailure, setMailFailure] = useState('')
  const [status, setStatus] = useState('')
  const [mailStatus, setMailStatus] = useState('')
  const [busy, setBusy] = useState(false)
  if (!data) return <Loading error={error} refresh={refresh} />
  const { study, allowed, sent } = data
  if (!allowed)
    return (
      <>
        <ThinBand study={study} active="invites" />
        <main className="page">
          <Back to={studyPath(id)}>스터디 홈</Back>
          <h1>초대는 스터디장이 관리해요</h1>
          <p className="muted">운영 중인 스터디의 스터디장만 초대를 발급할 수 있어요.</p>
        </main>
      </>
    )
  async function issue() {
    setBusy(true)
    setFailure('')
    setStatus('')
    try {
      setCode(await send<{ code: string; expiresAt: string }>(path + '/invite-codes', 'POST'))
    } catch (e) {
      setFailure(message(e))
      await refresh()
    }
    setBusy(false)
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(code!.code)
      setStatus('코드를 복사했어요. 받을 사람에게 직접 전달해 주세요.')
    } catch {
      setStatus('복사하지 못했어요. 코드를 선택해 직접 복사해 주세요.')
    }
  }
  async function mail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const email = field(new FormData(form), 'email')
    setBusy(true)
    setMailFailure('')
    setMailStatus('')
    try {
      await send(path + '/email-invites', 'POST', { email })
      form.reset()
      setMailStatus(email + '(으)로 초대 메일을 보냈어요.')
    } catch (e) {
      setMailFailure(message(e))
    }
    setBusy(false)
    await refresh()
  }
  return (
    <>
      <ThinBand study={study} active="invites" />
      <main className="page">
        <div className="page-head">
          <h1>초대</h1>
          <p className="sub">초대받은 사람은 로그인한 뒤 {study.title}에 스터디원으로 참여해요.</p>
        </div>
        <Notice error={error} refresh={refresh} />
        <section className="section">
          <h2>공유 코드</h2>
          {code ? (
            <>
              <p className="code" data-testid="invite-code">
                {code.code}
              </p>
              <p className="small muted">{dateTime(code.expiresAt)}까지 여러 명이 쓸 수 있어요.</p>
            </>
          ) : (
            <p className="small muted">1시간 동안 쓸 수 있는 코드를 발급해요.</p>
          )}
          <Notice error={failure} />
          <div className="row wrap">
            {code && (
              <button className="primary" onClick={() => void copy()}>
                <Icon name="copy" />
                코드 복사
              </button>
            )}
            <button className={code ? '' : 'primary'} disabled={busy} onClick={() => void issue()}>
              {code ? '새 코드 발급' : '초대 코드 발급'}
            </button>
          </div>
          <p className="small muted" role="status">
            {status}
          </p>
          <p className="tiny muted">
            발급한 코드는 이 화면을 벗어나면 다시 볼 수 없어요. 새로 발급해도 이전 코드는 만료될
            때까지 쓸 수 있어요.
          </p>
        </section>
        <section className="section">
          <h2>이메일 초대</h2>
          <form className="row wrap" onSubmit={mail}>
            <input
              className="grow"
              type="email"
              name="email"
              required
              maxLength={255}
              aria-label="초대할 이메일"
              placeholder="name@example.com"
            />
            <button disabled={busy}>초대 메일 보내기</button>
          </form>
          <Notice error={mailFailure} />
          <p className="small muted" role="status">
            {mailStatus || '메일의 링크는 24시간 동안, 받은 이메일 계정만 쓸 수 있어요.'}
          </p>
        </section>
        <section className="section">
          <div className="sh">
            <h2>보낸 이메일 초대</h2>
            <span className="note">아직 참여하지 않은 초대</span>
          </div>
          {sent.length ? (
            <div className="list">
              {sent.map((i) => (
                <div className="li row wrap" key={i.id}>
                  <span className="grow">{i.recipientEmail}</span>
                  <span className="tiny muted">{dateTime(i.expiresAt)}까지</span>
                  <span className="badge">
                    <Icon name={i.status === 'PENDING' ? 'circle' : 'pause'} />
                    {i.status === 'PENDING' ? '수락 대기' : '만료'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="list-empty">보낸 초대가 없어요.</p>
          )}
        </section>
      </main>
    </>
  )
}
