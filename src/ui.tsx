import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, message } from './api'
import { actions, scopes, type Action, type Scope } from './types'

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
        {error && <p role="alert">{error}</p>}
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
      {(Object.keys(actions) as Action[]).map((a) => (
        <label key={a} className="pair">
          {actions[a]}
          <select name={a} defaultValue={values?.[a] || 'ALL_MEMBERS'}>
            {Object.entries(scopes).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      ))}
    </fieldset>
  )
}
export const readPolicy = (f: FormData) =>
  Object.fromEntries(Object.keys(actions).map((k) => [k, f.get(k)]))
export function Notice({ error, refresh }: { error: string; refresh?: () => void }) {
  return error ? (
    <div className="notice" role="alert">
      {error} {refresh && <button onClick={refresh}>다시 조회</button>}
    </div>
  ) : null
}
export function Stage({ children }: { children: ReactNode }) {
  return <span className="stage">{children}</span>
}
