// "불 켜지는 창문" 그림 모음. 모두 장식이라 aria-hidden이며 뜻은 곁의 글자가 전한다.

const night = '#1A1238'
const violet = '#5B3CC4'
const light = '#ECF37C'
const frame = '#CFC4F7'
const dim = '#8F7BEA'
const roofColor = '#4B39A6'

/** 사람 실루엣. 머리 중심이 (0,0)이고 shape가 같으면 어디서나 같은 모습이다. */
function Person({
  shape,
  hat = violet,
  lens = light,
  fill = night,
  body = fill,
}: {
  shape: number
  hat?: string
  lens?: string
  fill?: string
  body?: string
}) {
  const kind = shape % 6
  return (
    <g>
      {kind === 2 && <path d="M-24 0 a24 24 0 0 1 48 0 V40 H-24 Z" fill={fill} />}
      <circle r="19" fill={fill} />
      {kind === 3 && <circle cy="-24" r="9" fill={fill} />}
      <path d="M-36 90 V58 a36 36 0 0 1 72 0 V90 Z" fill={body} />
      {kind === 0 && <path d="M-21 -3 a21 21 0 0 1 42 0 Z" fill={hat} />}
      {kind === 1 && (
        <g fill="none" stroke={lens} strokeWidth="2.5">
          <circle cx="-8" r="6" />
          <circle cx="8" r="6" />
        </g>
      )}
      {kind === 5 && (
        <g fill={hat}>
          <path d="M-23 2 a23 23 0 0 1 46 0 h-5 a18 18 0 0 0 -36 0 Z" />
          <rect x="-25" y="-4" width="9" height="16" />
          <rect x="16" y="-4" width="9" height="16" />
        </g>
      )}
    </g>
  )
}

/** 멤버 초상. userId가 모양을 정한다. unlit은 접속을 알 수 없는 화상 자리다. */
export function Portrait({ id, unlit }: { id: number; unlit?: boolean }) {
  const bright = !unlit && id % 4 === 1
  const background = unlit ? violet : bright ? light : frame
  // 화상 자리는 가로가 긴 창이고 불을 꺼 둔다.
  if (unlit)
    return (
      <svg className="portrait" aria-hidden="true" viewBox="0 0 200 150">
        <rect width="200" height="150" fill={violet} />
        <g transform="translate(100 66)">
          <Person shape={id} hat={frame} />
        </g>
        <rect x="4" y="4" width="192" height="142" fill="none" stroke={dim} strokeWidth="8" />
      </svg>
    )
  return (
    <svg className="portrait" aria-hidden="true" viewBox="0 0 160 130">
      <rect width="160" height="130" fill={background} />
      <g transform="translate(80 58) scale(1.25)">
        <Person
          shape={id}
          lens={background}
          body={bright ? night : [violet, '#2F7A5C', '#382886'][id % 3]}
        />
      </g>
    </svg>
  )
}

export type WindowKind = 'ended' | 'live' | 'next' | 'off' | 'new'

function Scene({ seed }: { seed: number }) {
  const lamp = (
    <>
      <path d="M100 0 V42" stroke={night} strokeWidth="3" />
      <path d="M78 58 a22 18 0 0 1 44 0 Z" fill={violet} />
    </>
  )
  switch (seed % 4) {
    case 0:
      return (
        <>
          {lamp}
          <g transform="translate(62 98)">
            <Person shape={seed + 4} />
          </g>
          <g transform="translate(142 104)">
            <Person shape={seed + 1} />
          </g>
          <path d="M78 156 l22 6 l22 -6 v18 l-22 6 l-22 -6 Z" fill="#FFFFFF" />
          <path d="M100 162 v18" stroke={night} strokeWidth="2" />
        </>
      )
    case 1:
      return (
        <>
          <g fill={violet}>
            <rect x="118" y="34" width="66" height="5" />
            <rect x="124" y="12" width="9" height="22" />
            <rect x="136" y="16" width="9" height="18" />
            <rect x="148" y="10" width="9" height="24" />
          </g>
          <g transform="translate(76 90)">
            <Person shape={seed + 2} />
          </g>
          <rect x="120" y="146" width="64" height="6" fill={night} />
          <path d="M126 146 l8 -34 h44 l-8 34 Z" fill="#FFFFFF" />
          <path d="M22 180 v-20 h-10 v20 Z M18 160 c-12 -14 -4 -30 0 -34 c8 8 10 22 0 34 Z" fill="#2F7A5C" />
        </>
      )
    case 2:
      return (
        <>
          {lamp}
          <g transform="translate(100 108)">
            <Person shape={seed + 1} />
          </g>
        </>
      )
    default:
      return (
        <>
          <g transform="translate(120 100)">
            <Person shape={seed} />
          </g>
          <path d="M36 180 v-30 h26 v30 Z" fill={violet} />
          <path d="M49 150 c-26 -12 -24 -40 -18 -46 c12 8 20 24 18 46 c-2 -24 8 -44 22 -48 c4 22 -4 38 -22 48 Z" fill="#2F7A5C" />
        </>
      )
  }
}

/**
 * 회차 창문. glow는 다음 회차 창문의 불빛 반지름이다.
 */
export function SessionWindow({
  kind,
  seed = 0,
  glow = 0,
}: {
  kind: WindowKind
  seed?: number
  glow?: number
}) {
  if (kind === 'new')
    return (
      <svg className="window" aria-hidden="true" viewBox="0 0 200 190">
        <rect x="4" y="4" width="192" height="182" fill="none" stroke={dim} strokeWidth="4" strokeDasharray="12 10" />
        <path d="M100 74 v44 M78 96 h44" stroke="currentColor" strokeWidth="6" />
      </svg>
    )
  const lit = kind === 'ended' || kind === 'live'
  const edge = kind === 'ended' ? frame : kind === 'off' ? dim : '#FFFFFF'
  return (
    <svg className="window" aria-hidden="true" viewBox="0 0 200 190">
      <rect width="200" height="180" fill={lit ? light : night} />
      {lit && <Scene seed={seed} />}
      {kind === 'next' && (
        <>
          <circle className="glow" cx="100" cy="58" r={glow} fill={light} />
          <path d="M100 0 V36" stroke={dim} strokeWidth="3" />
          <path d="M78 56 a22 20 0 0 1 44 0 Z" fill={violet} />
          <g fill={violet}>
            <rect x="40" y="136" width="120" height="8" />
            <rect x="50" y="144" width="7" height="36" />
            <rect x="143" y="144" width="7" height="36" />
            <path d="M66 136 l5 -24 h34 l-5 24 Z" />
            <path d="M122 136 v-16 h16 v16 Z" />
          </g>
          <path d="M0 0 H46 C44 60 34 110 14 180 H0 Z M200 0 H154 C156 60 166 110 186 180 H200 Z" fill={dim} />
        </>
      )}
      {kind === 'off' && (
        <>
          <path d="M30 180 L120 0 H150 L60 180 Z" fill="#2C1F6B" />
          {seed % 3 === 0 && (
            <path d="M118 176 c-4 -30 6 -48 24 -48 c18 0 26 20 24 48 Z M128 134 l-3 -20 l12 10 h10 l12 -10 l-3 22 Z" fill={roofColor} />
          )}
        </>
      )}
      <rect x="4" y="4" width="192" height="172" fill="none" stroke={edge} strokeWidth="8" />
      <rect y="176" width="200" height="14" fill={edge} />
    </svg>
  )
}

/** 질문 상태 옆의 작은 창. 보류는 반쯤 켜 두고, 미처리는 꺼 둔다. */
export function QuestionWindow({ half }: { half: boolean }) {
  return (
    <svg className="qwin" aria-hidden="true" width="34" height="40" viewBox="0 0 34 40">
      <rect width="34" height="40" fill={night} />
      {half && <rect y="20" width="34" height="20" fill={light} />}
      <path d="M17 0 V40 M0 20 H34 M1.5 1.5 H32.5 V38.5 H1.5 Z" fill="none" stroke={violet} strokeWidth="3" />
    </svg>
  )
}

export function LiveMark() {
  return (
    <svg aria-hidden="true" width="14" height="16" viewBox="0 0 14 16">
      <rect width="14" height="16" fill={light} />
      <path d="M7 0 V16 M0 8 H14" stroke={night} strokeWidth="2" />
    </svg>
  )
}

export function Moon({ className }: { className?: string }) {
  return (
    <svg className={'moon ' + (className ?? '')} aria-hidden="true" viewBox="0 0 108 108">
      <path d="M56 0 A54 54 0 1 1 9 84 A48 48 0 0 0 56 0 Z" fill={light} />
    </svg>
  )
}

export function Stars() {
  const stars = [
    [820, 96, 2.5],
    [905, 188, 2],
    [960, 84, 2],
    [1165, 98, 2.5],
    [1210, 214, 2],
    [742, 172, 2],
    [1130, 246, 2],
  ]
  return (
    <svg className="stars" aria-hidden="true" viewBox="0 0 1280 420" preserveAspectRatio="xMaxYMin slice">
      {stars.map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill="#B9AAF2" />
      ))}
    </svg>
  )
}

/** 홈 건물 위의 지붕 장식. */
export function Rooftop() {
  return (
    <svg className="rooftop" aria-hidden="true" viewBox="0 0 1176 64">
      <path d="M150 64 V22 H214 V64 Z" fill="#2C1F6B" />
      <path d="M140 22 H224 V12 H140 Z" fill={roofColor} />
      <path d="M820 64 V6 M820 14 H852 M820 26 H844" stroke={roofColor} strokeWidth="4" fill="none" />
      <path d="M930 64 v-18 h46 v18 Z" fill={roofColor} />
      <path d="M953 46 c-20 -2 -22 -20 -16 -28 c10 4 14 12 16 20 c2 -12 10 -20 20 -20 c2 14 -6 26 -20 28 Z" fill="#6FA287" />
      <path d="M0 64 V54 H1176 V64 Z" fill={roofColor} />
    </svg>
  )
}

const facades = [
  { wall: '#382886', roof: '#4B39A6', chimney: '#2C1F6B' },
  { wall: '#1F5A4B', roof: '#2F7A5C', chimney: '#1F5A4B' },
  { wall: '#2C1F6B', roof: '#4B39A6', chimney: '#382886' },
]
export const wallColor = (studyId: number) => facades[studyId % facades.length].wall

/** 내 스터디 골목의 건물. 창문 배열은 장식이라 회차 수와 관계없다. */
export function Building({ id, dark }: { id: number; dark: boolean }) {
  const { roof, chimney } = facades[id % facades.length]
  const wall = wallColor(id)
  const rows = id % 4 === 1 ? 3 : 2
  const height = 66 + rows * 118 + 8
  return (
    <svg className="facade" aria-hidden="true" viewBox={`0 0 340 ${height}`}>
      <rect y="60" width="340" height={height - 60} fill={wall} />
      <rect y="50" width="340" height="12" fill={roof} />
      {id % 4 === 1 && (
        <>
          <path d="M56 50 V18 H104 V50 Z" fill={chimney} />
          <rect x="48" y="10" width="64" height="9" fill={roof} />
        </>
      )}
      {id % 4 === 2 && <path d="M250 50 V4 M250 10 H280 M250 22 H272" fill="none" stroke={roof} strokeWidth="4" />}
      {id % 4 === 3 && <path d="M150 50 l40 -34 l40 34 Z" fill={roof} />}
      {id % 4 === 0 && <path d="M230 50 v-28 h54 v28 h-8 v-14 h-38 v14 Z" fill={roof} />}
      {Array.from({ length: rows * 3 }, (_, i) => {
        // studyId로 정하는 고정 배열: 새로고침해도 같은 창에 불이 켜진다.
        const n = (id * 7 + i * 5) % 9
        const lit = !dark && n < 6
        return (
          <svg key={i} x={26 + (i % 3) * 102} y={84 + Math.floor(i / 3) * 118} width="84" height="90" viewBox="0 0 84 90">
            <rect width="84" height="90" fill={lit ? light : night} />
            {!lit && n !== 7 && <path d="M8 90 L52 0 H68 L24 90 Z" fill="#2C1F6B" />}
            {!lit && n === 7 && (
              <path d="M20 90 c-4 -26 5 -42 21 -42 c16 0 23 18 21 42 Z M26 54 l-3 -18 l11 9 h9 l11 -9 l-3 20 Z" fill={roofColor} />
            )}
            {lit && n === 2 && (
              <>
                <path d="M42 0 V22" stroke={night} strokeWidth="3" />
                <path d="M24 36 a18 15 0 0 1 36 0 Z" fill={violet} />
              </>
            )}
            {lit && n !== 2 && (
              <g transform="translate(42 46)">
                <Person shape={id + i} />
              </g>
            )}
            <rect x="3" y="3" width="78" height="84" fill="none" stroke={lit ? frame : dim} strokeWidth="6" />
          </svg>
        )
      })}
    </svg>
  )
}

/** 스터디가 없는 빈 터. */
export function EmptyLot() {
  return (
    <svg className="facade" aria-hidden="true" viewBox="0 0 340 260">
      <path d="M4 260 V64 H336 V260" fill="none" stroke={dim} strokeWidth="4" strokeDasharray="14 12" />
      <path d="M170 122 v64 M138 154 h64" stroke="#FFFFFF" strokeWidth="6" />
    </svg>
  )
}

/** 로그인 뒤편의 거리. */
export function Skyline() {
  const windows = (fill: string, at: number[][]) => (
    <g fill={fill}>
      {at.map(([x, y]) => (
        <rect key={x + '-' + y} x={x} y={y} width="38" height="48" />
      ))}
    </g>
  )
  return (
    <svg className="skyline" aria-hidden="true" viewBox="0 0 1280 600" preserveAspectRatio="xMidYMax slice">
      <g fill="#B9AAF2">
        <circle cx="120" cy="40" r="2.5" />
        <circle cx="250" cy="120" r="2" />
        <circle cx="980" cy="70" r="2.5" />
        <circle cx="1180" cy="150" r="2" />
      </g>
      <path d="M0 600 V300 H150 V240 H330 V600 Z M950 600 V200 H1120 V330 H1280 V600 Z" fill="#2C1F6B" />
      {windows(roofColor, [[30, 340], [180, 280], [250, 360], [30, 430], [990, 240], [1060, 320], [1210, 450]])}
      {windows(light, [[250, 280], [100, 430], [1060, 240], [1150, 370]])}
    </svg>
  )
}

export function Sign() {
  return (
    <svg className="sign-legs" aria-hidden="true" viewBox="0 0 520 44">
      <path d="M130 0 H390 M160 0 V34 M260 0 V34 M360 0 V34 M160 34 L210 0 M360 34 L310 0" fill="none" stroke={dim} strokeWidth="5" />
      <rect y="32" width="520" height="12" fill={roofColor} />
    </svg>
  )
}

/** 현관 위의 창 네 칸. */
export function PorchWindows() {
  return (
    <svg className="porch-windows" aria-hidden="true" viewBox="0 0 520 152">
      {[0, 3, -1, 1].map((shape, i) => (
        <svg key={i} x={24 + i * 124} y="26" width="100" height="112" viewBox="0 0 100 112">
          <rect width="100" height="112" fill={shape < 0 ? night : light} />
          {shape < 0 ? (
            <path d="M10 112 L64 0 H84 L30 112 Z" fill="#2C1F6B" />
          ) : (
            <g transform={`translate(50 ${shape === 3 ? 72 : 62})`}>
              <Person shape={shape} />
            </g>
          )}
          {shape === 3 && (
            <>
              <path d="M50 0 V22" stroke={night} strokeWidth="3" />
              <path d="M32 36 a18 15 0 0 1 36 0 Z" fill={violet} />
            </>
          )}
          <rect x="3" y="3" width="94" height="106" fill="none" stroke={shape < 0 ? dim : frame} strokeWidth="6" />
        </svg>
      ))}
    </svg>
  )
}
