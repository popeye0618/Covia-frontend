import { send } from './api'
import { useEditor } from './ui'
import type { Header } from './types'

export function useStartSession(sessionsPath: string, after: (s: Header) => unknown) {
  const edit = useEditor()
  return (s: Header) =>
    edit({
      title: '회차 시작',
      button: '회차 시작',
      fields: (
        <p>
          {s.sessionNo}회차를 시작하면 목표와 준비 내용이 잠기고, 종료할 때까지 질문과 답변을 바꿀 수
          없어요.
        </p>
      ),
      submit: async () => {
        await send(sessionsPath + '/' + s.id + '/start', 'POST')
        await after(s)
      },
    })
}
