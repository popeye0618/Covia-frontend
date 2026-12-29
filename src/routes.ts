// 해시 경로와 이메일 초대 링크 처리는 이 파일에서만 정한다.
export type Route =
  | { name: 'studies' }
  | { name: 'join'; code: string; byEmail: boolean }
  | { name: 'home' | 'sessions' | 'newSession' | 'invites' | 'settings'; studyId: number }
  | { name: 'session'; studyId: number; sessionId: number }

export function parseRoute(hash: string): Route {
  const [path, query] = hash.replace(/^#/, '').split('?')
  const parts = path.split('/').filter(Boolean)
  const params = new URLSearchParams(query)
  if (parts[0] === 'join')
    return { name: 'join', code: params.get('code') ?? '', byEmail: params.has('email') }
  const studyId = Number(parts[1])
  if (parts[0] !== 'studies' || !studyId) return { name: 'studies' }
  if (parts.length === 2) return { name: 'home', studyId }
  if (parts[2] === 'invites') return { name: 'invites', studyId }
  if (parts[2] === 'settings') return { name: 'settings', studyId }
  if (parts[2] === 'sessions') {
    if (parts.length === 3) return { name: 'sessions', studyId }
    if (parts[3] === 'new') return { name: 'newSession', studyId }
    const sessionId = Number(parts[3])
    if (sessionId) return { name: 'session', studyId, sessionId }
  }
  return { name: 'studies' }
}

export const studyPath = (studyId: number) => '/studies/' + studyId
// 회차 주소는 상태와 무관하게 하나다. 준비·스터디룸·기록 중 무엇을 보일지는 SessionPage가 정한다.
export const sessionPath = (studyId: number, sessionId: number) =>
  studyPath(studyId) + '/sessions/' + sessionId

const TOKEN = 'covia.invite-token'
const CODE = 'covia.invite-code'

// 메일 링크 /invite#token=... 의 토큰은 주소에서 바로 지우고 이 탭에만 보관한다.
export function captureInviteLink() {
  if (window.location.pathname !== '/invite') return
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
  if (!token) return
  sessionStorage.setItem(TOKEN, token)
  window.history.replaceState(null, '', '/#/join?email=1')
}
export const inviteToken = () => sessionStorage.getItem(TOKEN) ?? ''
export const clearInviteToken = () => sessionStorage.removeItem(TOKEN)
export const pendingCode = () => sessionStorage.getItem(CODE) ?? ''
export const setPendingCode = (code: string) =>
  code ? sessionStorage.setItem(CODE, code) : sessionStorage.removeItem(CODE)
export const normalizeCode = (code: string) => code.replace(/[\s-]/g, '').toUpperCase()
