import { get, useRemote } from './api'
import { PreparePage } from './PreparePage'
import { RoomPage } from './RoomPage'
import { RecordPage } from './RecordPage'
import { Loading } from './TopBar'
import type { PanelProps } from './SessionPanels'
import type { Detail, Header, Member, Study } from './types'

export type SessionViewProps = PanelProps & { sessions: Header[]; error: string }

// 회차 상태가 목적지를 정한다: 준비 중 → 준비, 진행 중 → 스터디룸, 종료 → 기록.
export function SessionPage({
  studyId,
  sessionId,
  user,
}: {
  studyId: number
  sessionId: number
  user: number
}) {
  const studyPath = '/studies/' + studyId
  const path = studyPath + '/sessions/' + sessionId
  const { data, error, refresh } = useRemote(async () => {
    const [study, detail, members, sessions] = await Promise.all([
      get<Study>(studyPath),
      get<Detail>(path),
      get<Member[]>(studyPath + '/members'),
      get<Header[]>(studyPath + '/sessions'),
    ])
    return { study, detail, members, sessions }
  }, 10000)
  if (!data) return <Loading error={error} refresh={refresh} />
  const props = { ...data, user, path, refresh, error }
  const status = data.detail.session.status
  if (status === 'IN_PROGRESS') return <RoomPage {...props} />
  if (status === 'ENDED') return <RecordPage {...props} />
  return <PreparePage {...props} />
}
