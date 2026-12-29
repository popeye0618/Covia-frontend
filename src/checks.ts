import { useState } from 'react'
import { message, send } from './api'
import type { CommonTask } from './types'

// 공통 준비의 내 완료 체크. 누르는 즉시 화면에 반영하고, 버전이 어긋나면 서버 값을 다시 읽는다.
export function useChecks(sessionPath: string, refresh: () => Promise<void>) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState<Record<number, boolean>>({})
  async function check(t: CommonTask, checked: boolean) {
    setError('')
    setPending((previous) => ({ ...previous, [t.id]: checked }))
    try {
      await send(sessionPath + '/common-tasks/' + t.id + '/checks/me', 'PUT', {
        checked,
        taskVersion: t.version,
      })
    } catch (e) {
      setError(message(e))
    }
    await refresh()
    setPending((previous) => {
      const next = { ...previous }
      delete next[t.id]
      return next
    })
  }
  const checked = (t: CommonTask, user: number) => pending[t.id] ?? t.checkedBy.includes(user)
  return { error, pending, check, checked }
}

/** 다음 회차 창문의 불빛 반지름. 공통 준비가 없으면 스탠드 주변만 밝힌다. */
export const glow = (done: number, total: number) => (total ? Math.round((190 * done) / total) : 34)
