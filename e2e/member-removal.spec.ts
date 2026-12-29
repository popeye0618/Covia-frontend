import {
  test as base,
  expect,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test'

const NOTICE = '참여 중인 스터디가 아니에요'
const NOTICE_TEXT =
  '스터디에서 나갔거나 강퇴되었을 수 있어요. 다시 참여하려면 새 초대가 필요해요.'
const OLD_INVITE =
  '나가거나 강퇴된 스터디에는 현재 초대로 참여할 수 없습니다. 새 초대가 필요합니다.'
const TASK = '계획표 읽기'

// ── 준비 단계용 API ────────────────────────────────────────────────

class Api {
  constructor(private request: APIRequestContext) {}
  async get<T>(path: string): Promise<T> {
    const r = await this.request.get('/api' + path)
    expect(r.status(), 'GET ' + path).toBeLessThan(300)
    return (await r.json()).data
  }
  async send<T = void>(
    method: string,
    path: string,
    data?: unknown,
    extra?: Record<string, string>,
  ): Promise<T> {
    const csrf = await this.get<{ headerName: string; token: string }>('/auth/csrf')
    const r = await this.request.fetch('/api' + path, {
      method,
      data,
      headers: { [csrf.headerName]: csrf.token, ...extra },
    })
    expect(r.status(), method + ' ' + path).toBeLessThan(300)
    return (await r.json()).data
  }
}

class Actor {
  readonly api: Api
  constructor(
    readonly id: number,
    private context: BrowserContext,
  ) {
    this.api = new Api(context.request)
  }
  async open(hash: string) {
    const page = await this.context.newPage()
    await page.goto('/' + hash)
    return page
  }
  /** 주기 조회 시각을 테스트가 정할 수 있게 연다. */
  async openWithClock(hash: string) {
    const page = await this.context.newPage()
    await page.clock.install()
    await page.goto('/' + hash)
    return page
  }
}

type Account = { id: number; state: Awaited<ReturnType<APIRequestContext['storageState']>> }
type Actors = { leader: Actor; operator: Actor; member: Actor }
type Accounts = Record<keyof Actors, Account>
type Fixtures = { browser: Browser; baseURL: string | undefined; accounts: Accounts }

const actor = (key: keyof Actors) =>
  async (
    { browser, baseURL, accounts }: Fixtures,
    use: (value: Actor) => Promise<void>,
  ) => {
    const context = await browser.newContext({
      baseURL,
      storageState: accounts[key].state,
    })
    await use(new Actor(accounts[key].id, context))
    await context.close()
  }

const test = base.extend<Actors, { accounts: Accounts }>({
  accounts: [
    async ({ playwright }, use, worker) => {
      const {
        COVIA_E2E_EMAIL_A: emailA,
        COVIA_E2E_EMAIL_B: emailB,
        COVIA_E2E_EMAIL_C: emailC,
        COVIA_E2E_PASSWORD: password,
      } = process.env
      if (!emailA || !emailB || !emailC || !password)
        throw new Error(
          '세 테스트 계정(COVIA_E2E_EMAIL_A, COVIA_E2E_EMAIL_B, COVIA_E2E_EMAIL_C)과 비밀번호(COVIA_E2E_PASSWORD) 환경 변수를 설정하세요.',
        )
      const signIn = async (email: string): Promise<Account> => {
        const request = await playwright.request.newContext({
          baseURL: worker.project.use.baseURL,
        })
        const api = new Api(request)
        await api.send('POST', '/auth/login', { email, password })
        const { userId } = await api.get<{ userId: number }>('/auth/session')
        const state = await request.storageState()
        await request.dispose()
        return { id: userId, state }
      }
      const [leader, operator, member] = await Promise.all([emailA, emailB, emailC].map(signIn))
      await use({ leader, operator, member })
    },
    { scope: 'worker' },
  ],
  leader: actor('leader'),
  operator: actor('operator'),
  member: actor('member'),
})

type RemovalScope = 'LEADER_ONLY' | 'LEADER_AND_OPERATORS'
type Study = {
  id: number
  title: string
  /** 화면 주소 */
  hash: string
  /** API 경로 */
  path: string
  leaderVersion: number
  /** 스터디원이 참여할 때 쓴 초대 코드 */
  code: string
  name: (who: Actor) => string
}

let sequence = 0
async function createStudy(
  leader: Actor,
  { operator, member, scope = 'LEADER_ONLY' }: {
    operator?: Actor
    member?: Actor
    scope?: RemovalScope
  },
): Promise<Study> {
  const title = `강퇴 확인 ${Date.now()}-${++sequence}`
  const { id, leaderVersion } = await leader.api.send<{ id: number; leaderVersion: number }>(
    'POST',
    '/studies',
    { title, purpose: '강퇴 화면 확인', permissions: { REMOVE_STUDY_MEMBER: scope } },
  )
  const path = '/studies/' + id
  const code = await inviteCode(leader, path)
  for (const who of [operator, member])
    if (who) await who.api.send('POST', '/study-invites/join', { code })
  if (operator)
    await leader.api.send('PATCH', `${path}/members/${operator.id}/role`, { role: 'OPERATOR' })
  const members = await leader.api.get<{ userId: number; displayName: string }[]>(path + '/members')
  const names = new Map(members.map((m) => [m.userId, m.displayName]))
  return { id, title, hash: '#' + path, path, leaderVersion, code, name: (who) => names.get(who.id)! }
}
const inviteCode = async (leader: Actor, path: string) =>
  (await leader.api.send<{ code: string }>('POST', path + '/invite-codes')).code

type Phase = 'PREPARING' | 'IN_PROGRESS' | 'ENDED'
type Session = { id: number; title: string }
async function createSession(who: Actor, study: Study, phase: Phase = 'PREPARING') {
  const session = await who.api.send<Session>(
    'POST',
    study.path + '/sessions',
    { title: '실행 계획 실습', goal: '두 인덱스의 차이를 설명한다', commonTasks: [{ content: TASK }] },
    { 'Idempotency-Key': crypto.randomUUID() },
  )
  if (phase !== 'PREPARING') await who.api.send('POST', `${study.path}/sessions/${session.id}/start`)
  if (phase === 'ENDED') await who.api.send('POST', `${study.path}/sessions/${session.id}/end`)
  return session
}
const remove = (by: Actor, study: Study, target: Actor) =>
  by.api.send('DELETE', `${study.path}/members/${target.id}`)
const close = (leader: Actor, study: Study) =>
  leader.api.send('POST', study.path + '/close', { expectedLeaderVersion: study.leaderVersion })

// ── 화면에서 찾기 ─────────────────────────────────────────────────

const button = (p: Page | Locator, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog')
const title = (p: Page, name: string) => p.getByRole('heading', { level: 1, name, exact: true })
const section = (p: Page, name: string) =>
  p.locator('section').filter({ has: p.getByRole('heading', { name, exact: true }) })
const membersOf = (p: Page) => section(p, '멤버')
const removedOf = (p: Page) => section(p, '강퇴 목록')
/** 이름과 버튼을 함께 담은 가장 안쪽 줄의 버튼. */
const buttonFor = (area: Locator, person: string, name: string) =>
  button(
    area
      .locator('div, li, tr, article')
      .filter({ hasText: person })
      .filter({ has: area.page().getByRole('button', { name, exact: true }) })
      .last(),
    name,
  )
async function submit(p: Page, label: string) {
  await button(dialog(p), label).click()
}
async function confirm(p: Page, label: string) {
  await submit(p, label)
  await expect(dialog(p)).toHaveCount(0)
}
const focus = (p: Page) => p.evaluate(() => void window.dispatchEvent(new Event('focus')))
/** 새로고침 없이 주소만 바꾼다. 입력 창이 열려 있어도 옮길 수 있다. */
const move = (p: Page, hash: string) => p.evaluate((h) => void (window.location.hash = h), hash)

async function expectNotice(p: Page, previous: string[] = []) {
  await expect(title(p, NOTICE)).toBeVisible()
  await expect(p.getByRole('heading', { level: 1 })).toHaveCount(1)
  const main = p.getByRole('main')
  await expect(main).toContainText(NOTICE_TEXT)
  await expect(main.getByRole('link', { name: '내 스터디', exact: true })).toHaveAttribute(
    'href',
    '#/studies',
  )
  await expect(dialog(p)).toHaveCount(0)
  await expect(button(p, '다시 조회')).toHaveCount(0)
  await expect(p.getByText('강퇴되었어요')).toHaveCount(0)
  for (const text of previous) await expect(p.getByText(text)).toHaveCount(0)
}
const expectNoNotice = (p: Page) => expect(p.getByText(NOTICE)).toHaveCount(0)

/** 안내가 한 번이라도 그려졌는지 기록한다. 새로고침하지 않는 동안 유지된다. */
async function watchNotice(p: Page) {
  await p.evaluate((text) => {
    const check = () => {
      if (document.body.textContent?.includes(text))
        document.documentElement.dataset.noticeSeen = 'yes'
    }
    new MutationObserver(check).observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    check()
  }, NOTICE)
  return () => p.evaluate(() => document.documentElement.dataset.noticeSeen === 'yes')
}

/** 서버는 실제로 처리하되, release를 부를 때까지 응답을 화면에 전하지 않는다. */
async function holdResponses(p: Page, url: RegExp, method: string) {
  let open!: () => void
  const gate = new Promise<void>((resolve) => (open = resolve))
  const delivered: Promise<void>[] = []
  let answered = 0
  await p.route(url, (route) => {
    if (route.request().method() !== method) return route.fallback()
    const done = (async () => {
      const response = await route.fetch()
      answered++
      await gate
      await route.fulfill({ response })
    })()
    delivered.push(done)
    return done
  })
  return {
    answered: () => expect.poll(() => answered).toBeGreaterThan(0),
    release: async () => {
      open()
      await Promise.all(delivered)
    },
  }
}
const api = (path: string) => new RegExp('/api' + path + '$')
/** 화면을 다시 조회시키고 그 응답까지 기다린다. 먼저 도착한 응답은 이때 이미 처리되어 있다. */
async function refresh(p: Page, path: string) {
  const response = p.waitForResponse(api(path), { timeout: 5_000 })
  await focus(p)
  return (await response).status()
}

// ── 이미 있는 동작 ────────────────────────────────────────────────

test.describe('강퇴와 해제', () => {
  test('스터디장은 운영자와 스터디원을 강퇴하고, 취소하면 그대로 둔다', async ({
    leader,
    operator,
    member,
  }) => {
    const study = await createStudy(leader, { operator, member })
    const page = await leader.open(study.hash + '/settings')
    const members = membersOf(page)
    await expect(members).toContainText(study.name(leader))
    // 강퇴 버튼은 운영자와 스터디원의 것 둘뿐이고, 스터디장 줄에는 없다.
    await expect(button(members, '강퇴')).toHaveCount(2)
    await expect(buttonFor(members, study.name(operator), '강퇴')).toBeVisible()
    await expect(buttonFor(members, study.name(member), '강퇴')).toBeVisible()
    await expect(removedOf(page)).toContainText('강퇴한 멤버가 없어요.')

    await buttonFor(members, study.name(member), '강퇴').click()
    await expect(dialog(page)).toContainText(study.name(member) + '님을 강퇴할까요?')
    await confirm(page, '취소')
    await expect(button(members, '강퇴')).toHaveCount(2)
    expect(await leader.api.get<unknown[]>(study.path + '/members')).toHaveLength(3)

    for (const target of [member, operator]) {
      const name = study.name(target)
      await buttonFor(members, name, '강퇴').click()
      await expect(dialog(page)).toContainText(name)
      await confirm(page, '강퇴')
      await expect(members).not.toContainText(name)
      await expect(removedOf(page)).toContainText(name)
    }
    await expect(button(members, '강퇴')).toHaveCount(0)
    expect(await leader.api.get<unknown[]>(study.path + '/removed-members')).toHaveLength(2)
  })

  test('권한을 받은 운영자는 스터디원만 강퇴하고 해제하지 못한다', async ({
    leader,
    operator,
    member,
  }) => {
    const study = await createStudy(leader, { operator, member, scope: 'LEADER_AND_OPERATORS' })
    const page = await operator.open(study.hash + '/settings')
    const members = membersOf(page)
    await expect(buttonFor(members, study.name(member), '강퇴')).toBeVisible()
    await expect(button(members, '강퇴')).toHaveCount(1)
    await buttonFor(members, study.name(member), '강퇴').click()
    await confirm(page, '강퇴')
    await expect(members).not.toContainText(study.name(member))
    await expect(removedOf(page)).toContainText(study.name(member))
    await expect(button(page, '강퇴 해제')).toHaveCount(0)
  })

  for (const { who, scope } of [
    { who: 'operator', scope: 'LEADER_ONLY' },
    { who: 'member', scope: 'LEADER_AND_OPERATORS' },
  ] as const)
    test(`권한이 없는 ${who === 'operator' ? '운영자' : '스터디원'}에게는 강퇴 버튼과 목록이 없다`, async ({
      leader,
      operator,
      member,
    }) => {
      const study = await createStudy(leader, { operator, member, scope })
      const page = await { operator, member }[who].open(study.hash + '/settings')
      await expect(membersOf(page)).toContainText(study.name(leader))
      await expect(button(page, '강퇴')).toHaveCount(0)
      await expect(page.getByRole('heading', { name: '강퇴 목록' })).toHaveCount(0)
    })

  test('해제한 뒤 옛 초대 코드는 거절되고 새 코드로 다시 참여한다', async ({ leader, member }) => {
    const study = await createStudy(leader, { member })
    await remove(leader, study, member)
    const settings = await leader.open(study.hash + '/settings')
    await buttonFor(removedOf(settings), study.name(member), '강퇴 해제').click()
    await expect(dialog(settings)).toContainText(study.name(member))
    await confirm(settings, '해제')
    await expect(removedOf(settings)).toContainText('강퇴한 멤버가 없어요.')

    const page = await member.open('#/join?code=' + study.code)
    await button(page, '스터디 참여').click()
    await expect(page.getByRole('alert')).toContainText(OLD_INVITE)
    await page.getByLabel('초대 코드').fill(await inviteCode(leader, study.path))
    await button(page, '확인').click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await button(page, '스터디 참여').click()
    await expect(title(page, study.title)).toBeVisible()
  })
})

// ── A. 접근할 수 없는 스터디 안내 ──────────────────────────────────

type Screen = { name: string; at: (s: Study, x: Session) => string; h1: (s: Study, x: Session) => string }
const screens: Screen[] = [
  { name: '홈', at: (s) => s.hash, h1: (s) => s.title },
  { name: '회차 목록', at: (s) => s.hash + '/sessions', h1: () => '회차' },
  { name: '새 회차', at: (s) => s.hash + '/sessions/new', h1: () => '새 회차 준비' },
  { name: '회차', at: (s, x) => `${s.hash}/sessions/${x.id}`, h1: (_, x) => x.title },
  { name: '초대', at: (s) => s.hash + '/invites', h1: () => '초대는 스터디장이 관리해요' },
  { name: '설정', at: (s) => s.hash + '/settings', h1: () => '스터디 설정' },
]

test.describe('접근할 수 없는 스터디 안내', () => {
  for (const screen of screens) {
    test(`${screen.name}: 처음 열 때 안내한다`, async ({ leader, member }) => {
      const study = await createStudy(leader, { member })
      const session = await createSession(leader, study)
      await remove(leader, study, member)
      const page = await member.open(screen.at(study, session))
      await expectNotice(page, [study.title, session.title, study.name(leader)])
    })

    test(`${screen.name}: 보고 있다가 창에 초점이 돌아오면 안내한다`, async ({ leader, member }) => {
      const study = await createStudy(leader, { member })
      const session = await createSession(leader, study)
      const page = await member.open(screen.at(study, session))
      await expect(title(page, screen.h1(study, session))).toBeVisible()
      await remove(leader, study, member)
      await focus(page)
      await expectNotice(page, [study.title, session.title, study.name(leader)])
    })
  }

  // 주기 조회가 있는 화면만 해당한다. 회차 주소는 상태에 따라 세 화면으로 나뉜다.
  for (const { name, screen, phase } of [
    { name: '홈', screen: screens[0], phase: 'PREPARING' },
    { name: '회차 목록', screen: screens[1], phase: 'PREPARING' },
    { name: '회차 준비', screen: screens[3], phase: 'PREPARING' },
    { name: '스터디룸', screen: screens[3], phase: 'IN_PROGRESS' },
    { name: '회차 기록', screen: screens[3], phase: 'ENDED' },
  ] as const)
    test(`${name}: 주기 조회로 알게 되면 안내한다`, async ({ leader, member }) => {
      const study = await createStudy(leader, { member })
      const session = await createSession(leader, study, phase)
      const page = await member.openWithClock(screen.at(study, session))
      await expect(title(page, screen.h1(study, session))).toBeVisible()
      await remove(leader, study, member)
      await page.clock.fastForward(15_000)
      await expectNotice(page, [study.title, session.title, study.name(leader)])
    })

  test('멤버였던 적이 없거나 없는 스터디도 같은 안내를 보인다', async ({ leader, member }) => {
    const study = await createStudy(leader, {})
    const page = await member.open(study.hash)
    await expectNotice(page, [study.title])
    await move(page, '#/studies/999999999/settings')
    await expectNotice(page)
  })

  for (const { name, who, screen, act } of [
    {
      name: '홈의 공통 준비 체크',
      who: 'member',
      screen: screens[0],
      act: (p: Page) => p.getByRole('checkbox', { name: TASK }).click(),
    },
    {
      name: '회차 목록의 시작 입력 창',
      who: 'member',
      screen: screens[1],
      act: async (p: Page) => {
        await button(p, '시작').click()
        await submit(p, '회차 시작')
      },
    },
    {
      name: '새 회차 만들기',
      who: 'member',
      screen: screens[2],
      act: async (p: Page) => {
        await p.getByLabel('회차 제목').fill('강퇴 뒤에 만든 회차')
        await p.getByLabel('이번 회차 학습 목표').fill('저장되지 않는다')
        await button(p, '회차 만들기').click()
      },
    },
    {
      name: '회차 준비 저장',
      who: 'member',
      screen: screens[3],
      act: async (p: Page) => {
        await p.getByLabel('이번 회차 학습 목표').fill('강퇴 뒤에 고친 목표')
        await button(p, '저장').click()
      },
    },
    {
      name: '회차의 질문 등록 입력 창',
      who: 'member',
      screen: screens[3],
      act: async (p: Page) => {
        await button(p, '질문 등록').click()
        await p.getByLabel('질문 내용').fill('강퇴 뒤에 쓴 질문')
        await submit(p, '저장')
      },
    },
    {
      name: '설정의 스터디 나가기 입력 창',
      who: 'member',
      screen: screens[5],
      act: async (p: Page) => {
        await button(p, '스터디 나가기').click()
        await submit(p, '나가기')
      },
    },
    {
      name: '운영자가 설정에서 보낸 강퇴',
      who: 'operator',
      screen: screens[5],
      act: async (p: Page) => {
        await button(p, '강퇴').click()
        await submit(p, '강퇴')
      },
    },
  ] as const)
    test(`변경 요청으로 알게 되면 안내한다: ${name}`, async ({ leader, operator, member }) => {
      const study = await createStudy(leader, { operator, member, scope: 'LEADER_AND_OPERATORS' })
      const session = await createSession(leader, study)
      const removed = { operator, member }[who]
      const page = await removed.openWithClock(screen.at(study, session))
      await expect(title(page, screen.h1(study, session))).toBeVisible()
      // 주기 조회를 멈춰 변경 요청의 응답으로만 알 수 있게 한다.
      await page.clock.pauseAt(Date.now() + 1_000)
      await remove(leader, study, removed)
      await act(page)
      await expectNotice(page, [study.title, session.title, study.name(leader)])
    })

  test('변경 요청으로 알게 되면 안내한다: 승계한 뒤 강퇴된 사람의 초대 코드 발급', async ({
    leader,
    member,
  }) => {
    // 초대 화면의 발급 버튼은 스터디장에게만 있어, 스터디장이던 사람이 화면을 열어 둔 경우를 만든다.
    const study = await createStudy(member, { member: leader })
    const page = await member.open(study.hash + '/invites')
    await expect(title(page, '초대')).toBeVisible()
    await member.api.send('PATCH', study.path + '/leader', {
      newLeaderUserId: leader.id,
      expectedLeaderVersion: study.leaderVersion,
    })
    await remove(leader, study, member)
    await button(page, '초대 코드 발급').click()
    await expectNotice(page, [study.title])
  })

  test('열려 있던 입력 창을 닫고 안내하며, 내 스터디로 갈 수 있다', async ({ leader, member }) => {
    const study = await createStudy(leader, { member })
    const session = await createSession(leader, study)
    const page = await member.openWithClock(screens[3].at(study, session))
    await button(page, '질문 등록').click()
    await page.getByLabel('질문 내용').fill('쓰던 질문')
    await remove(leader, study, member)
    await page.clock.fastForward(10_000)
    await expectNotice(page, [study.title, session.title])
    await page.getByRole('main').getByRole('link', { name: '내 스터디', exact: true }).click()
    await expect(title(page, '내 스터디')).toBeVisible()
    await expectNoNotice(page)
  })
})

test.describe('다른 오류는 안내로 바꾸지 않는다', () => {
  const failures: { name: string; status: number; body?: object; text: string }[] = [
    {
      name: '403',
      status: 403,
      body: { code: 'STUDY_ERR-012', message: '스터디원 강퇴 권한이 없습니다.' },
      text: '스터디원 강퇴 권한이 없습니다.',
    },
    {
      name: '500',
      status: 500,
      body: { code: 'COMMON_ERR-500', message: '서버 오류가 발생했습니다.' },
      text: '서버 오류가 발생했습니다.',
    },
    { name: '본문이 없는 404', status: 404, text: '요청을 완료하지 못했습니다.' },
  ]
  for (const { name, status, body, text } of failures)
    test(`${name} 응답은 오류로 보이고 다시 조회할 수 있다`, async ({ leader, member }) => {
      const study = await createStudy(leader, { member })
      const page = await member.open('#/studies')
      await expect(title(page, '내 스터디')).toBeVisible()
      await page.route(api(study.path), (route) =>
        route.fulfill(body ? { status, json: body } : { status, body: '' }),
      )
      await move(page, study.hash)
      await expect(page.getByRole('alert')).toContainText(text)
      await expectNoNotice(page)
      await page.unroute(api(study.path))
      await button(page, '다시 조회').click()
      await expect(title(page, study.title)).toBeVisible()
    })

  test('통신에 실패하면 보던 내용을 남기고 오류를 보인다', async ({ leader, member }) => {
    const study = await createStudy(leader, { member })
    const page = await member.open(study.hash)
    await expect(title(page, study.title)).toBeVisible()
    await page.route(api(study.path), (route) => route.abort())
    await focus(page)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(button(page, '다시 조회')).toBeVisible()
    await expect(title(page, study.title)).toBeVisible()
    await expectNoNotice(page)
  })

  test('참여 중인 스터디에 없는 회차는 회차 오류로 보인다', async ({ leader, member }) => {
    const study = await createStudy(leader, { member })
    const page = await member.open(study.hash + '/sessions/999999999')
    await expect(page.getByRole('alert')).toContainText(
      '해당 회차 또는 준비 항목을 찾을 수 없습니다.',
    )
    await expect(button(page, '다시 조회')).toBeVisible()
    await expectNoNotice(page)
  })

  test('강퇴하려던 사람이 먼저 나갔으면 입력 창에 그 오류를 보인다', async ({ leader, member }) => {
    // 같은 404지만 코드가 STUDY_ERR-006이다.
    const study = await createStudy(leader, { member })
    const page = await leader.open(study.hash + '/settings')
    await button(membersOf(page), '강퇴').click()
    await member.api.send('DELETE', study.path + '/members/me')
    await submit(page, '강퇴')
    await expect(dialog(page).getByRole('alert')).toContainText(
      '이 스터디의 활성 회원을 찾을 수 없습니다.',
    )
    await expectNoNotice(page)
    await button(dialog(page), '최신 내용 보기').click()
    await expect(membersOf(page)).not.toContainText(study.name(member))
    await expect(title(page, '스터디 설정')).toBeVisible()
  })
})

test.describe('안내에서 벗어나기', () => {
  test('다른 스터디로 옮기면 정상으로 보인다', async ({ leader, member }) => {
    const [study, other] = [
      await createStudy(leader, { member }),
      await createStudy(leader, { member }),
    ]
    await remove(leader, study, member)
    const page = await member.open('#/studies')
    const noticeSeen = await watchNotice(page)
    await move(page, study.hash)
    await expectNotice(page, [study.title])
    expect(await noticeSeen()).toBe(true)
    await move(page, other.hash)
    await expect(title(page, other.title)).toBeVisible()
    await expectNoNotice(page)
  })

  test('늦게 도착한 이전 스터디의 조회 응답이 다른 스터디를 바꾸지 않는다', async ({
    leader,
    member,
  }) => {
    const [study, other] = [
      await createStudy(leader, { member }),
      await createStudy(leader, { member }),
    ]
    const page = await member.open(study.hash)
    await expect(title(page, study.title)).toBeVisible()
    const noticeSeen = await watchNotice(page)
    await remove(leader, study, member)
    const held = await holdResponses(page, new RegExp(`/api${study.path}(/|$)`), 'GET')
    await focus(page)
    await held.answered()
    await move(page, other.hash)
    await expect(title(page, other.title)).toBeVisible()
    await held.release()
    expect(await refresh(page, other.path)).toBe(200)
    await expect(title(page, other.title)).toBeVisible()
    expect(await noticeSeen()).toBe(false)
  })

  test('늦게 도착한 이전 스터디의 변경 응답이 내 스터디를 바꾸지 않는다', async ({
    leader,
    member,
  }) => {
    const study = await createStudy(leader, { member })
    const session = await createSession(leader, study)
    const page = await member.open(screens[3].at(study, session))
    await button(page, '질문 등록').click()
    await page.getByLabel('질문 내용').fill('늦게 거절될 질문')
    const noticeSeen = await watchNotice(page)
    const held = await holdResponses(page, /\/questions$/, 'POST')
    await remove(leader, study, member)
    await submit(page, '저장')
    await held.answered()
    await move(page, '#/studies')
    await expect(title(page, '내 스터디')).toBeVisible()
    await held.release()
    expect(await refresh(page, '/studies')).toBe(200)
    await expect(title(page, '내 스터디')).toBeVisible()
    expect(await noticeSeen()).toBe(false)
  })

  test('새 초대로 다시 참여하면 새로고침하지 않아도 스터디가 보인다', async ({
    leader,
    member,
  }) => {
    const study = await createStudy(leader, { member })
    const page = await member.open(study.hash)
    await expect(title(page, study.title)).toBeVisible()
    await page.evaluate(() => void (document.documentElement.dataset.kept = 'yes'))
    await remove(leader, study, member)
    await focus(page)
    await expectNotice(page, [study.title])

    await leader.api.send('DELETE', `${study.path}/removed-members/${member.id}`)
    const code = await inviteCode(leader, study.path)
    await page.getByRole('main').getByRole('link', { name: '내 스터디', exact: true }).click()
    await page.getByLabel('초대 코드').fill(code)
    await button(page, '확인').click()
    await button(page, '스터디 참여').click()
    await expect(title(page, study.title)).toBeVisible()
    // 다시 조회해도 그대로 보인다.
    expect(await refresh(page, study.path)).toBe(200)
    await expect(title(page, study.title)).toBeVisible()
    await expectNoNotice(page)
    expect(await page.evaluate(() => document.documentElement.dataset.kept)).toBe('yes')
  })
})

test.describe('스터디 나가기', () => {
  test('안내가 끼어들지 않고 바로 내 스터디로 간다', async ({ leader, member }) => {
    const study = await createStudy(leader, { member })
    const page = await member.open(study.hash + '/settings')
    await button(page, '스터디 나가기').click()
    const noticeSeen = await watchNotice(page)
    await confirm(page, '나가기')
    await expect(title(page, '내 스터디')).toBeVisible()
    expect(await noticeSeen()).toBe(false)
  })

  test('나가기 응답보다 조회가 먼저 거절되어도 안내가 끼어들지 않는다', async ({
    leader,
    member,
  }) => {
    const study = await createStudy(leader, { member })
    const page = await member.open(study.hash + '/settings')
    await button(page, '스터디 나가기').click()
    const noticeSeen = await watchNotice(page)
    const held = await holdResponses(page, api(study.path + '/members/me'), 'DELETE')
    await submit(page, '나가기')
    await held.answered()
    await focus(page)
    // 화면이 조회를 보냈다면 그 뒤에 보낸 이 요청보다 먼저 거절된다. 나가는 동안 조회를 멈추는 구현도 허용한다.
    const status = await page.evaluate((p) => fetch('/api' + p).then((r) => r.status), study.path)
    expect(status).toBe(404)
    await held.release()
    await expect(title(page, '내 스터디')).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
    expect(await noticeSeen()).toBe(false)
  })

  test('나간 뒤 그 스터디 주소를 열면 안내한다', async ({ leader, member }) => {
    const study = await createStudy(leader, { member })
    const page = await member.open(study.hash + '/settings')
    await button(page, '스터디 나가기').click()
    await confirm(page, '나가기')
    await expect(title(page, '내 스터디')).toBeVisible()
    await move(page, study.hash)
    await expectNotice(page, [study.title])
  })
})

// ── B. 종료된 스터디의 강퇴 목록 ───────────────────────────────────

test.describe('종료된 스터디의 강퇴 목록', () => {
  for (const { name, viewer, scope, visible } of [
    { name: '스터디장', viewer: 'leader', scope: 'LEADER_ONLY', visible: true },
    { name: '강퇴 권한이 있는 운영자', viewer: 'operator', scope: 'LEADER_AND_OPERATORS', visible: true },
    { name: '강퇴 권한이 없는 운영자', viewer: 'operator', scope: 'LEADER_ONLY', visible: false },
    { name: '스터디원', viewer: 'member', scope: 'LEADER_AND_OPERATORS', visible: false },
  ] as const)
    test(`${name}에게 목록을 ${visible ? '보이고 강퇴·해제 버튼은 없다' : '보이지 않고 조회도 하지 않는다'}`, async ({
      leader,
      operator,
      member,
    }) => {
      const study = await createStudy(leader, { operator, member, scope })
      const removed = viewer === 'member' ? operator : member
      await remove(leader, study, removed)
      await close(leader, study)

      const page = await { leader, operator, member }[viewer].open('#/studies')
      await expect(title(page, '내 스터디')).toBeVisible()
      const asked: string[] = []
      page.on('request', (r) => {
        if (r.url().includes('/removed-members')) asked.push(r.url())
      })
      await move(page, study.hash + '/settings')
      await expect(title(page, '스터디 설정')).toBeVisible()
      await expect(membersOf(page)).toContainText(study.name(leader))
      if (visible) await expect(removedOf(page)).toContainText(study.name(removed))
      else {
        await expect(page.getByRole('heading', { name: '강퇴 목록' })).toHaveCount(0)
        expect(asked).toEqual([])
      }
      await expect(button(page, '강퇴')).toHaveCount(0)
      await expect(button(page, '강퇴 해제')).toHaveCount(0)
    })
})
