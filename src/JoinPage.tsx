import { useEffect, useState } from 'react'
import { get, go, message, send } from './api'
import {
  clearInviteToken,
  inviteToken,
  normalizeCode,
  setPendingCode,
  studyPath,
} from './routes'
import { dateTime } from './format'
import { TopBar } from './TopBar'
import { Porch } from './Porch'
import { Notice } from './ui'
import type { InvitePreview, Study } from './types'

export function JoinPage({
  code,
  byEmail,
  switchAccount,
}: {
  code: string
  byEmail: boolean
  switchAccount: () => Promise<void>
}) {
  const token = byEmail ? inviteToken() : ''
  const [preview, setPreview] = useState<InvitePreview & { joined: boolean }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const value = token ? { token } : code ? { code: normalizeCode(code) } : null
  const base = token ? '/study-invites/email' : '/study-invites'

  useEffect(() => {
    setPendingCode('')
    setError('')
    if (!value) return
    let active = true
    Promise.all([
      send<InvitePreview>(base + '/preview', 'POST', value),
      get<Study[]>('/studies'),
    ])
      .then(([p, studies]) => {
        if (active) setPreview({ ...p, joined: studies.some((s) => s.id === p.studyId) })
      })
      .catch((e) => active && setError(message(e)))
    return () => {
      active = false
    }
  }, [code, token, attempt])

  async function accept() {
    setBusy(true)
    setError('')
    try {
      const study = await send<Study>(base + (token ? '/accept' : '/join'), 'POST', value)
      if (token) clearInviteToken()
      go(studyPath(study.id))
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }
  function cancel() {
    if (token) clearInviteToken()
    go('/studies')
  }
  return (
    <Porch top={<TopBar />}>
      <div>
        <h1>{byEmail ? '이메일 초대 확인' : '초대 코드로 참여'}</h1>
        <p className="muted">참여하기 전에 어떤 스터디인지 먼저 확인해요.</p>
      </div>
      {!byEmail && (
        <form
          className="code-row"
          onSubmit={(e) => {
            e.preventDefault()
            const next = normalizeCode(String(new FormData(e.currentTarget).get('code')))
            // 같은 코드를 다시 확인하면 주소가 그대로라 조회를 직접 다시 건다.
            if (next === normalizeCode(code)) setAttempt(attempt + 1)
            else go('/join?code=' + encodeURIComponent(next))
          }}
        >
          <input
            name="code"
            aria-label="초대 코드"
            defaultValue={code}
            maxLength={12}
            placeholder="8자리 코드"
            required
          />
          <button className="dark">확인</button>
        </form>
      )}
      {byEmail && !token && (
        <p className="porch-note">초대 링크 정보가 없어요. 메일의 링크를 다시 열어 주세요.</p>
      )}
      <Notice error={error} />
      {preview && (
        <section className="preview">
          <h2>{preview.joined ? '이미 참여 중인 스터디예요' : '이 스터디에 참여할까요?'}</h2>
          <dl className="kv">
            <dt>스터디</dt>
            <dd>{preview.studyTitle}</dd>
            {!preview.joined && (
              <>
                <dt>받는 역할</dt>
                <dd>스터디원</dd>
                <dt>볼 수 있는 것</dt>
                <dd>이 스터디의 멤버와 회차 준비·기록</dd>
              </>
            )}
            <dt>초대 유효기간</dt>
            <dd>{dateTime(preview.expiresAt)}까지</dd>
          </dl>
          <div className="row wrap">
            {preview.joined ? (
              <button
                className="primary lg"
                onClick={() => {
                  if (token) clearInviteToken()
                  go(studyPath(preview.studyId))
                }}
              >
                스터디로 이동
              </button>
            ) : (
              <button className="primary lg" disabled={busy} onClick={() => void accept()}>
                {busy ? '참여 중…' : '스터디 참여'}
              </button>
            )}
            <button className="ghost" onClick={cancel}>
              취소
            </button>
          </div>
        </section>
      )}
      {byEmail && token && error && (
        <div className="row wrap">
          <button onClick={() => void switchAccount()}>다른 계정으로 로그인</button>
          <button className="ghost" onClick={cancel}>
            이 초대 닫기
          </button>
        </div>
      )}
    </Porch>
  )
}
