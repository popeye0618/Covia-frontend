import { useCallback, useEffect, useRef, useState } from 'react'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch('/api' + path, { credentials: 'same-origin', cache: 'no-store', ...init })
  const body = await r.json().catch(() => null)
  if (!r.ok) {
    if (r.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event('covia-signout'))
    if (body?.code === 'STUDY_ERR-001') {
      const id = path.match(/^\/studies\/(\d+)(?:[/?]|$)/)?.[1]
      if (id)
        window.dispatchEvent(new CustomEvent('covia-study-unavailable', { detail: Number(id) }))
    }
    throw new ApiError(
      r.status,
      body?.message ||
        (r.status === 403 ? '이 작업을 할 권한이 없습니다.' : '요청을 완료하지 못했습니다.'),
    )
  }
  return body?.data as T
}
export function get<T>(path: string) {
  return request<T>(path)
}
export async function send<T = void>(
  path: string,
  method: string,
  data?: unknown,
  extra?: Record<string, string>,
) {
  const csrf = await get<{ headerName: string; token: string }>('/auth/csrf')
  const headers: Record<string, string> = { [csrf.headerName]: csrf.token, ...extra }
  let body: BodyInit | undefined
  if (data instanceof FormData) body = data
  else if (data !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(data)
  }
  return request<T>(path, { method, headers, body })
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message : '요청을 완료하지 못했습니다.'
export function useRemote<T>(load: () => Promise<T>, interval = 0) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const current = useRef(load)
  current.current = load
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const id = ++sequence.current
    try {
      const next = await current.current()
      if (id === sequence.current) {
        setData(next)
        setError('')
      }
    } catch (e) {
      if (id === sequence.current) {
        setError(message(e))
        if (e instanceof ApiError && [401, 403, 404].includes(e.status)) setData(undefined)
      }
    }
  }, [])
  useEffect(() => {
    void refresh()
    const visible = () => {
      if (!document.hidden) void refresh()
    }
    window.addEventListener('focus', visible)
    window.addEventListener('covia-refresh', refresh)
    const timer = interval ? window.setInterval(visible, interval) : undefined
    return () => {
      ++sequence.current
      window.removeEventListener('focus', visible)
      window.removeEventListener('covia-refresh', refresh)
      window.clearInterval(timer)
    }
  }, [refresh, interval])
  return { data, error, refresh }
}
export const field = (f: FormData, key: string) => String(f.get(key) ?? '').trim()
export const go = (path: string) => {
  window.location.hash = path
}
