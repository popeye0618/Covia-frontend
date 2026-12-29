import { test, expect, type Page } from '@playwright/test'

async function login(page: Page, email: string, password: string) {
  await page.goto('/')
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(password)
  await page.locator('form').getByRole('button', { name: '로그인', exact: true }).click()
  await expect(page.getByRole('heading', { name: '내 스터디' })).toBeVisible()
}
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog')
async function save(page: Page, label = '저장') {
  await dialog(page).getByRole('button', { name: label, exact: true }).click()
  await expect(dialog(page)).toHaveCount(0)
}

test('두 정회원이 준비하고, 권한을 바꾼 뒤 회차와 스터디를 마친다', async ({
  browser,
  baseURL,
}) => {
  const {
    COVIA_E2E_EMAIL_A: emailA,
    COVIA_E2E_EMAIL_B: emailB,
    COVIA_E2E_PASSWORD: password,
  } = process.env
  // S3·ClamAV가 없는 환경에서는 파일 업로드와 내려받기만 건너뛴다.
  const files = !process.env.COVIA_E2E_SKIP_FILES
  if (!emailA || !emailB || !password)
    throw new Error('두 테스트 계정과 비밀번호 환경 변수를 설정하세요.')
  const ca = await browser.newContext({ baseURL }),
    cb = await browser.newContext({ baseURL })
  try {
    const a = await ca.newPage(),
      b = await cb.newPage()
    await Promise.all([login(a, emailA, password), login(b, emailB, password)])
    await button(a, '스터디 만들기').click()
    await a.getByLabel('스터디 이름').fill('브라우저 학습 ' + Date.now())
    await a.getByLabel('학습 목적').fill('인덱스 실행 계획 읽기')
    await save(a, '스터디 만들기')
    await expect(a.getByRole('heading', { level: 1 })).toContainText('브라우저 학습')
    const studyURL = a.url()
    await a.goto(studyURL + '/invites')
    await button(a, '초대 코드 발급').click()
    await b.getByLabel('초대 코드').fill(await a.getByTestId('invite-code').innerText())
    await button(b, '확인').click()
    await button(b, '스터디 참여').click()
    await b.getByRole('link', { name: '첫 회차 만들기' }).click()
    await b.getByLabel('회차 제목').fill('실행 계획 실습')
    await b.getByLabel('이번 회차 학습 목표').fill('두 인덱스의 차이를 설명한다')
    await button(b, '회차 만들기').click()
    await expect(b.getByRole('heading', { name: '실행 계획 실습' })).toBeVisible()
    const sessionURL = b.url()
    await a.goto(sessionURL)
    // a는 저장 전 버전에서 편집을 시작한 뒤, b가 먼저 저장한다.
    await a.getByLabel('이번 회차 학습 목표').fill('오래된 양식에서 변경')
    await b.getByLabel('녹화 예정 방식').selectOption('AUDIO')
    await button(b, '발표 추가').click()
    await b.getByLabel('발표 주제').fill('실행 계획 분석')
    await button(b, '발표 추가').click()
    await b.getByLabel('발표 주제').last().fill('인덱스 실험')
    await button(b, '앞으로').last().click()
    await button(b, '저장').click()
    await expect(b.getByText('준비 내용을 저장했어요')).toBeVisible()
    await button(a, '저장').click()
    await expect(a.getByRole('alert')).toContainText('다른 멤버')
    await button(a, '최신 내용 보기').click()
    await expect(a.getByLabel('발표 주제').first()).toHaveValue('인덱스 실험')
    await expect(a.getByLabel('녹화 예정 방식')).toHaveValue('AUDIO')
    await expect(a.getByLabel('이번 회차 학습 목표')).toHaveValue('두 인덱스의 차이를 설명한다')
    await button(b, '공통 준비 추가').click()
    await b.getByLabel('준비 항목').fill('계획표 읽기')
    await save(b)
    await b.getByRole('checkbox', { name: '계획표 읽기' }).check()
    await expect(b.getByRole('checkbox', { name: '계획표 읽기' })).toBeChecked()
    await a.reload()
    await expect(a.getByRole('checkbox', { name: '계획표 읽기' })).not.toBeChecked()
    await a.getByRole('checkbox', { name: '계획표 읽기' }).check()
    await expect(a.getByText('1/1 · 100%', { exact: true })).toHaveCount(2)
    const common = a
      .locator('article')
      .filter({ has: a.getByRole('checkbox', { name: '계획표 읽기' }) })
    await common.getByRole('button', { name: '링크 추가' }).click()
    await a.getByLabel('자료 이름').fill('실습 참고 링크')
    await a.getByLabel('웹 주소').fill('https://example.org/reading')
    await save(a)
    await expect(common.getByRole('link', { name: '실습 참고 링크' })).toHaveAttribute(
      'href',
      'https://example.org/reading',
    )
    await button(a, '개인 준비 추가').click()
    await a.getByLabel('담당자').selectOption({ index: 1 })
    await a.getByLabel('개인 준비 내용').fill('예제 쿼리 작성')
    await save(a)
    await b.reload()
    await b
      .locator('article')
      .filter({ hasText: '예제 쿼리 작성' })
      .getByRole('button', { name: '수정', exact: true })
      .click()
    await b.getByLabel('개인 준비 내용').fill('두 가지 예제 쿼리 작성')
    await save(b)
    let downloadURL = ''
    if (files) {
      const resources = b
        .locator('section')
        .filter({ has: b.getByRole('heading', { name: '회차 공용 자료' }) })
      await resources.getByRole('button', { name: '파일 첨부' }).click()
      await b.getByLabel('자료 파일').setInputFiles({
        name: 'notes.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('index notes'),
      })
      await save(b, '업로드')
      downloadURL = (await b.getByRole('link', { name: 'notes.txt' }).getAttribute('href'))!
      expect(downloadURL).toBeTruthy()
      const download = await a.request.get(downloadURL)
      expect(download.status()).toBe(200)
      expect(await download.text()).toBe('index notes')
    }
    await button(b, '질문 등록').click()
    await b.getByLabel('질문 내용').fill('왜 인덱스를 선택할까?')
    await save(b)
    await a.goto(studyURL + '/settings')
    await button(a, '권한 설정').click()
    await a.getByLabel('회차 수동 종료').selectOption('LEADER_ONLY')
    await save(a)
    await b.reload()
    await button(b, '회차 시작').click()
    await save(b, '회차 시작')
    await expect(button(b, '회차 종료')).toHaveCount(0)
    await expect(b.getByText('화상은 아직 준비 중이에요')).toBeVisible()
    await expect(b.getByRole('heading', { name: '왜 인덱스를 선택할까?' })).toBeVisible()
    await button(b, '준비').click()
    await expect(b.getByRole('checkbox', { name: '계획표 읽기' })).toBeDisabled()
    await expect(button(b, '질문 등록')).toHaveCount(0)
    await expect(button(b, '답변 작성')).toHaveCount(0)
    await a.goto(studyURL + '/settings')
    await button(a, '스터디 종료').click()
    await dialog(a).getByRole('button', { name: '스터디 종료', exact: true }).click()
    await expect(dialog(a).getByRole('alert')).toContainText('1회차')
    await dialog(a).getByRole('button', { name: '취소' }).click()
    await a.goto(sessionURL)
    await button(a, '회차 종료').click()
    await save(a, '회차 종료')
    await button(a, '답변 작성').click()
    await a.getByLabel('답변 내용').fill('선택도 차이')
    await save(a)
    await b.reload()
    await expect(b.getByText('선택도 차이', { exact: true })).toBeVisible()
    await a.goto(studyURL + '/settings')
    await button(a, '스터디 종료').click()
    await save(a, '스터디 종료')
    await b.reload()
    await expect(button(b, '질문 등록')).toHaveCount(0)
    const [, studyId, sessionId] = sessionURL.match(/studies\/(\d+)\/sessions\/(\d+)/)!
    const readable = files ? downloadURL : `/api/studies/${studyId}/sessions/${sessionId}`
    expect((await b.request.get(readable)).status()).toBe(200)
    await b.goto(studyURL + '/settings')
    await button(b, '스터디 나가기').click()
    await save(b, '나가기')
    await expect(b.getByRole('heading', { name: '내 스터디' })).toBeVisible()
    expect((await b.request.get(readable)).status()).toBe(404)
  } finally {
    await Promise.all([ca.close(), cb.close()])
  }
})
