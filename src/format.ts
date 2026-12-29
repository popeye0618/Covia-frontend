import type { Header } from './types'

// 서버의 일시는 시간대가 없는 한국 시각이다. 벽시계 값 그대로 보여 준다.
const date = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })
const time = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' })

export const dateTime = (value?: string) =>
  value ? date.format(new Date(value)) + ' ' + time.format(new Date(value)) : '일정 미정'
export const shortDate = (value?: string) => {
  if (!value) return '일정 미정'
  const d = new Date(value)
  return d.getMonth() + 1 + '. ' + d.getDate() + '.'
}
export function dday(value: string) {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5
  const diff = day(new Date(value)) - day(new Date())
  if (diff < 0) return -diff + '일 지남'
  return ['오늘', '내일', '이틀 뒤'][diff] ?? diff + '일 뒤'
}
export const nextSession = (sessions: Header[]) =>
  sessions.find((s) => s.status === 'IN_PROGRESS') ??
  sessions
    .filter((s) => s.status === 'PREPARING')
    .sort(
      (a, b) =>
        (a.scheduledAt ?? '9').localeCompare(b.scheduledAt ?? '9') || a.sessionNo - b.sessionNo,
    )[0]
