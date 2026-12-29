import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, message } from './api'
import {
  actions,
  leaderOnlyByDefault,
  phases,
  roles,
  scopes,
  states,
  type Action,
  type Phase,
  type QuestionState,
  type Role,
  type Scope,
} from './types'

const icons = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  circle: <circle cx="12" cy="12" r="7" />,
  pause: <path d="M9 6v12M15 6v12" />,
  down: <path d="M6 9l6 6 6-6" />,
  left: <path d="M15 18l-6-6 6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  doc: <path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />,
  alert: <path d="M12 3l9.5 17h-19zM12 10v4M12 17h.01" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a1 1 0 0 1 1-1h10" />
    </>
  ),
}
export function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      {icons[name]}
    </svg>
  )
}
export function PhaseBadge({ status }: { status: Phase }) {
  return (
    <span className={'badge s-' + status}>
      {status === 'IN_PROGRESS' ? (
        <span className="dot-live" aria-hidden="true" />
      ) : (
        <Icon name={status === 'ENDED' ? 'check' : 'circle'} />
      )}
      {phases[status]}
    </span>
  )
}
const questionIcons = { PENDING: 'circle', RESOLVED: 'check', ON_HOLD: 'pause' } as const
export function StateBadge({ state, count }: { state: QuestionState; count?: number }) {
  return (
    <span className={'badge q-' + state}>
      <Icon name={questionIcons[state]} />
      {states[state]}
      {count !== undefined && ' ' + count}
    </span>
  )
}
export function SummaryBadge({ summary }: { summary?: string }) {
  return summary ? (
    <span className="badge sum-has">
      <Icon name="doc" />
      요약 있음
    </span>
  ) : (
    <span className="badge sum-none">요약 미작성</span>
  )
}
export function RoleBadge({ role }: { role: Role }) {
  return <span className={'badge role ' + role}>{roles[role]}</span>
}
export function Back({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a className="back" href={'#' + to}>
      <Icon name="left" />
      {children}
    </a>
  )
}
type Editor = {
  title: string
  fields?: ReactNode
  submit: (form: FormData) => Promise<void>
  button?: string
  danger?: boolean
}
export const DialogContext = createContext<(editor: Editor) => void>(() => {})
export const useEditor = () => useContext(DialogContext)

export function DialogHost({ children }: { children: ReactNode }) {
  const [editor, setEditor] = useState<Editor>()
  return (
    <DialogContext.Provider value={setEditor}>
      {children}
      {editor && <EditorDialog editor={editor} close={() => setEditor(undefined)} />}
    </DialogContext.Provider>
  )
}
function EditorDialog({ editor, close }: { editor: Editor; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [stale, setStale] = useState(false)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const form = new FormData(e.currentTarget)
          setBusy(true)
          setError('')
          try {
            await editor.submit(form)
            close()
          } catch (e) {
            setError(message(e))
            setBusy(false)
            setStale(e instanceof ApiError && [403, 404, 409].includes(e.status))
          }
        }}
      >
        <h2 id="dialog-title">{editor.title}</h2>
        {editor.fields}
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
        {stale && (
          <button
            type="button"
            onClick={() => {
              close()
              window.dispatchEvent(new Event('covia-refresh'))
            }}
          >
            최신 내용 보기
          </button>
        )}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            취소
          </button>
          <button className={editor.danger ? 'danger' : 'primary'} disabled={busy}>
            {busy ? '처리 중…' : editor.button || '저장'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
export function Field({
  label,
  name,
  value,
  required = true,
  max = 1000,
  multiline = false,
  type = 'text',
}: {
  label: string
  name: string
  value?: string
  required?: boolean
  max?: number
  multiline?: boolean
  type?: string
}) {
  return (
    <label>
      {label}
      {multiline ? (
        <textarea name={name} required={required} maxLength={max} defaultValue={value || ''} />
      ) : (
        <input
          name={name}
          type={type}
          required={required}
          maxLength={max}
          defaultValue={value || ''}
        />
      )}
    </label>
  )
}
export function PolicyFields({ values }: { values?: Partial<Record<Action, Scope>> }) {
  return (
    <fieldset>
      <legend>행동별 허용 범위</legend>
      {(Object.keys(actions) as Action[]).map((a) => {
        const restricted = leaderOnlyByDefault.includes(a)
        return (
          <label key={a} className="pair">
            {actions[a]}
            <select
              name={a}
              defaultValue={values?.[a] || (restricted ? 'LEADER_ONLY' : 'ALL_MEMBERS')}
            >
              {Object.entries(scopes)
                .filter(([k]) => !restricted || k !== 'ALL_MEMBERS')
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
          </label>
        )
      })}
    </fieldset>
  )
}
export const readPolicy = (f: FormData) =>
  Object.fromEntries(Object.keys(actions).map((k) => [k, f.get(k)]))
export function Notice({ error, refresh }: { error: string; refresh?: () => void }) {
  return error ? (
    <div className="callout err" role="alert">
      <Icon name="alert" />
      <span className="grow">{error}</span>
      {refresh && (
        <button className="sm" onClick={refresh}>
          다시 조회
        </button>
      )}
    </div>
  ) : null
}
