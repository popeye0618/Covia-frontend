export type Scope = 'ALL_MEMBERS' | 'LEADER_AND_OPERATORS' | 'LEADER_ONLY'
export type Action =
  | 'CREATE_SESSION'
  | 'EDIT_SESSION'
  | 'START_SESSION'
  | 'END_SESSION'
  | 'SET_COMMON_TASK'
  | 'ASSIGN_PERSONAL_TASK'
  | 'REMOVE_STUDY_MEMBER'
  | 'REMOVE_VIDEO_PARTICIPANT'
export const actions: Record<Action, string> = {
  CREATE_SESSION: '회차 생성',
  EDIT_SESSION: '회차 내용 수정',
  START_SESSION: '회차 시작',
  END_SESSION: '회차 수동 종료',
  SET_COMMON_TASK: '공통 과제 설정',
  ASSIGN_PERSONAL_TASK: '개인 과제 배정',
  REMOVE_STUDY_MEMBER: '스터디원 강퇴',
  REMOVE_VIDEO_PARTICIPANT: '화상 참가자 강퇴',
}
// 강퇴 권한은 서버가 '모두'를 거절한다.
export const leaderOnlyByDefault: Action[] = ['REMOVE_STUDY_MEMBER', 'REMOVE_VIDEO_PARTICIPANT']
export const scopes: Record<Scope, string> = {
  ALL_MEMBERS: '모두',
  LEADER_AND_OPERATORS: '스터디장·운영자',
  LEADER_ONLY: '스터디장만',
}
export type Role = 'LEADER' | 'OPERATOR' | 'MEMBER'
export const roles: Record<Role, string> = {
  LEADER: '스터디장',
  OPERATOR: '운영자',
  MEMBER: '스터디원',
}
export type Identity = {
  accountType: 'USER' | 'GUEST'
  userId: number
  email?: string
  studyId?: number
}
export type Member = { userId: number; displayName: string; role: Role }
export type Study = {
  id: number
  title: string
  purpose: string
  description?: string
  status: 'ACTIVE' | 'CLOSED'
  leaderVersion: number
  myRole: Role
  leaderUserId: number
  permissions: Record<Action, Scope>
  allowedActions: Action[]
}
export type Phase = 'PREPARING' | 'IN_PROGRESS' | 'ENDED'
export const phases: Record<Phase, string> = {
  PREPARING: '준비 중',
  IN_PROGRESS: '진행 중',
  ENDED: '종료',
}
export type Recording = 'OFF' | 'AUDIO' | 'AUDIO_VIDEO'
export const recordings: Record<Recording, string> = {
  OFF: '사용 안 함',
  AUDIO: '음성',
  AUDIO_VIDEO: '음성·영상',
}
export type QuestionState = 'PENDING' | 'RESOLVED' | 'ON_HOLD'
export const states: Record<QuestionState, string> = {
  PENDING: '미처리',
  RESOLVED: '해결',
  ON_HOLD: '보류',
}
export type Header = {
  id: number
  sessionNo: number
  title: string
  goal: string
  description?: string
  scheduledAt?: string
  status: Phase
  recording: Recording
  version: number
  startedAt?: string
  endedAt?: string
}
export type Presentation = { presenterId: number; topic: string }
export type CommonTask = {
  id: number
  content: string
  activity?: string
  checkedBy: number[]
  version: number
}
export type PersonalTask = {
  id: number
  ownerId: number
  createdBy: number
  content: string
  version: number
}
export type Material = {
  id: number
  taskId?: number
  title: string
  url?: string
  sizeBytes?: number
  version: number
}
export type Answer = {
  id: number
  questionId: number
  authorId: number
  content: string
  version: number
}
export type Question = {
  id: number
  authorId: number
  content: string
  state: QuestionState
  summary?: string
  version: number
  answers: Answer[]
}
export type Detail = {
  session: Header
  presentations: Presentation[]
  commonTasks: CommonTask[]
  personalTasks: PersonalTask[]
  materials: Material[]
  questions: Question[]
}
export const person = (members: Member[], id: number) =>
  members.find((m) => m.userId === id)?.displayName ?? '이전 멤버'
export type RemovedMember = { userId: number; displayName: string; removedAt: string }
export type Invite = {
  id: number
  studyId: number
  studyTitle: string
  inviterDisplayName: string
  recipientEmail: string
  status: 'PENDING' | 'EXPIRED'
  expiresAt: string
}
export type InvitePreview = {
  studyId: number
  studyTitle: string
  emailRestricted: boolean
  expiresAt: string
}
