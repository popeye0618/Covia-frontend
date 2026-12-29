import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, field, get, message, send } from './api'
import { inviteToken, normalizeCode, pendingCode, setPendingCode } from './routes'
import { TopBar } from './TopBar'
import { Porch } from './Porch'
import { Notice, useEditor } from './ui'
import type { Study } from './types'

type Step = 'email' | 'code' | 'profile'

export function Login({ joinCode, done }: { joinCode: string; done: () => Promise<void> }) {
  const [signup, setSignup] = useState(false)
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState(joinCode || pendingCode())

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  const login = async (password: FormDataEntryValue | null, address: string) => {
    await send('/auth/login', 'POST', { email: address, password })
    await done()
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    void run(async () => {
      if (!signup) return login(f.get('password'), field(f, 'email'))
      if (step === 'email') {
        const address = field(f, 'email')
        setEmail(address)
        try {
          await send('/auth/signup/email/code', 'POST', { email: address })
          setInfo(address + '(으)로 인증코드를 보냈어요.')
          setStep('code')
        } catch (e) {
          // 이 브라우저에서 이미 인증한 이메일이면 409가 온다.
          if (!(e instanceof ApiError && e.status === 409)) throw e
          setInfo(e.message)
          setStep('profile')
        }
      } else if (step === 'code') {
        await send('/auth/signup/email/verify', 'POST', { email, code: field(f, 'code') })
        setInfo('이메일을 확인했어요. 표시 이름과 비밀번호를 정해 주세요.')
        setStep('profile')
      } else {
        const password = String(f.get('password'))
        await send('/auth/signup', 'POST', {
          email,
          password,
          displayName: field(f, 'displayName'),
        })
        await login(password, email)
      }
    })
  }
  function mode(next: boolean) {
    setSignup(next)
    setStep('email')
    setError('')
    setInfo('')
  }
  const label = !signup
    ? '로그인'
    : step === 'email'
      ? '인증코드 받기'
      : step === 'code'
        ? '코드 확인'
        : '가입하고 시작하기'
  return (
    <Porch
      sign
      below={
        <form
          className="porch-code"
          onSubmit={(e) => {
            e.preventDefault()
            const next = normalizeCode(code)
            setPendingCode(next)
            setCode(next)
          }}
        >
          <label htmlFor="invite-code">초대 코드를 받았나요?</label>
          <div className="code-row">
            <input
              id="invite-code"
              maxLength={12}
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setPendingCode('')
              }}
              placeholder="8자리 코드"
              required
            />
            <button className="sun">확인</button>
          </div>
          <p role="status">
            {code && code === pendingCode()
              ? '코드를 기억했어요. 로그인하면 참여 확인으로 이어져요.'
              : ''}
          </p>
        </form>
      }
    >
      <div className="porch-head">
        <h2>{signup ? '처음이에요' : '로그인'}</h2>
        <button type="button" className="textlink" onClick={() => mode(!signup)}>
          {signup ? '로그인으로 돌아가기' : '처음이에요'}
        </button>
      </div>
      {(inviteToken() || joinCode) && (
        <p className="porch-note">
          받은 초대를 확인하려면 먼저 로그인해 주세요. 로그인하면 참여 확인으로 이어져요.
        </p>
      )}
      {signup && (
        <p className="muted" aria-live="polite">
          {info || '이메일 확인 → 표시 이름·비밀번호 순서로 가입해요.'}
        </p>
      )}
        <form key={String(signup) + step} onSubmit={submit}>
          {(!signup || step === 'email') && (
            <label>
              이메일
              <input
                required
                name="email"
                type="email"
                maxLength={255}
                autoComplete="email"
                placeholder="name@example.com"
                defaultValue={email}
              />
            </label>
          )}
          {signup && step === 'code' && (
            <label>
              인증코드 6자리
              <input
                required
                name="code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="one-time-code"
                autoFocus
              />
            </label>
          )}
          {signup && step === 'profile' && (
            <label>
              표시 이름
              <input required name="displayName" maxLength={100} autoComplete="nickname" />
            </label>
          )}
          {!signup && (
            <label>
              비밀번호
              <input required name="password" type="password" autoComplete="current-password" />
            </label>
          )}
          {signup && step === 'profile' && (
            <label>
              비밀번호
              <input
                required
                name="password"
                type="password"
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                aria-describedby="password-help"
              />
              <small id="password-help">8~72자, 영문과 숫자를 포함하고 공백 없이 입력해요.</small>
            </label>
          )}
          <Notice error={error} />
          <button className="primary xl" disabled={busy}>
            {busy ? '처리 중…' : label}
          </button>
          {signup && step !== 'email' && (
            <button type="button" className="ghost" onClick={() => mode(true)}>
              이메일 다시 입력
            </button>
          )}
        </form>
    </Porch>
  )
}

export function Guest({ id, exit }: { id: number; exit: () => void }) {
  const [study, setStudy] = useState<Study>()
  const [error, setError] = useState('')
  const edit = useEditor()
  useEffect(() => {
    get<Study>('/studies/' + id)
      .then(setStudy)
      .catch((e) => setError(message(e)))
  }, [id])
  return (
    <>
      <div className="night">
        <TopBar />
        {study && (
          <div className="hero">
            <h1>{study.title}</h1>
            <p>{study.purpose}</p>
          </div>
        )}
      </div>
      <main className="page">
        <Notice error={error} />
        {study && (
          <button
            className="danger"
            onClick={() =>
              edit({
                title: '스터디 나가기',
                button: '나가기',
                danger: true,
                submit: async () => {
                  await send('/studies/' + id + '/members/me', 'DELETE')
                  exit()
                },
              })
            }
          >
            스터디 나가기
          </button>
        )}
      </main>
    </>
  )
}
