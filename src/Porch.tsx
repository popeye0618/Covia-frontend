import type { ReactNode } from 'react'
import { Moon, PorchWindows, Sign, Skyline } from './scene'

/** 로그인·가입·참여 확인이 함께 쓰는 건물 현관. covia 간판은 로그인 전에만 건다. */
export function Porch({
  sign,
  top,
  below,
  children,
}: {
  sign?: boolean
  top?: ReactNode
  below?: ReactNode
  children: ReactNode
}) {
  return (
    <div className={'porch' + (top ? ' inside' : '')}>
      <Skyline />
      <Moon className="moon-porch" />
      {top}
      <main>
        {sign && (
          <>
            <p className="tagline">함께 공부한 내용을 다음 회차로 이어 가는 스터디 공간</p>
            <h1 className="wordmark">covia</h1>
          </>
        )}
        {sign && <Sign />}
        <div className="porch-building">
          <PorchWindows />
          <section className="porch-panel">{children}</section>
          {below}
        </div>
      </main>
    </div>
  )
}
