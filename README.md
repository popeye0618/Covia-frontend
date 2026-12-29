# Covia 스터디 웹

정회원이 스터디를 만들고 회차의 준비·진행·기록을 함께 관리하는 React·TypeScript 앱이다. 기존 Spring 세션 쿠키와 CSRF 토큰을 사용한다.

## 화면

스터디는 건물 한 채, 회차는 창문이다. 회차를 마치면 창문에 불이 켜진다.

| 주소 | 화면 |
| --- | --- |
| (로그인 전) | 건물 현관에서 로그인, 이메일 인증 가입, 받은 초대 코드 기억 |
| `#/studies` | 내 스터디 골목(스터디마다 건물 한 채), 만들기, 받은 이메일 초대, 코드 입력 |
| `#/join?code=…`, `/invite#token=…` | 참여 확인 |
| `#/studies/:id` | 스터디 홈: 회차 창문, 다음 회차와 공통 준비 체크, 남은 질문, 멤버 |
| `#/studies/:id/sessions` | 회차 목록, 상태 필터와 찾기 |
| `#/studies/:id/sessions/new` | 새 회차 |
| `#/studies/:id/sessions/:sessionId` | 회차 상태에 따라 준비 / 스터디룸 / 기록 |
| `#/studies/:id/invites` | 공유 코드와 이메일 초대(스터디장) |
| `#/studies/:id/settings` | 정보·권한·멤버·강퇴 목록·승계·종료·나가기 |

현재 스터디에 접근할 수 없으면(`STUDY_ERR-001`) 열려 있던 입력 창을 닫고 ‘참여 중인 스터디가 아니에요’ 화면을 보여 준다. 이 화면에서 내 스터디로 돌아가 새 초대로 다시 참여할 수 있다.

홈의 창문은 최대 8개이며 다음 회차 주변을 보여 준다. 다음 회차 창문의 불빛은 내 공통 준비 완료 비율만큼 커진다. 내 스터디 건물의 창문 배열은 장식이라 회차 수와 관계없다.

경로 규칙은 [routes.ts](src/routes.ts)와 [SessionPage.tsx](src/SessionPage.tsx)에, 그림은 [scene.tsx](src/scene.tsx)에 있다. 글꼴은 `pretendard` 패키지를 번들에 포함하며 외부 CDN을 쓰지 않는다. 스터디룸의 참가자 창은 화상을 연결하기 전이라 불을 끈 상태다. 서버 규칙에 따라 진행 중인 회차의 질문·답변은 읽기 전용이며 종료 후 기록에서 이어 쓴다.

## 로컬 실행

백엔드의 환경 변수를 설정하고 MySQL·Redis와 Spring API를 실행한다. 파일을 공유하려면 비공개 S3 버킷과 ClamAV도 연결한다. [백엔드 실행 및 파일 설정](https://github.com/popeye0618/Covia-backend/blob/main/src/test/README.md#첫-회차와-학습-준비)

프런트엔드 저장소의 루트에서 실행한다.

```sh
npm ci
npm run dev
```

개발 화면은 [로컬 웹](http://127.0.0.1:3000)에서 열린다. 기본 API 주소는 `http://127.0.0.1:8080`이다. 다른 백엔드 포트를 사용하면 Vite 시작 전에 `COVIA_API_ORIGIN`을 지정한다. 배포할 때는 `npm run build`로 만든 `dist`를 제공하고 같은 출처의 `/api`를 Spring으로 연결한다. 이메일 초대 링크를 위해 `/invite` 요청에도 `index.html`을 응답해야 한다.

## 두 계정 인수 테스트

검증용 DB에 로그인 가능한 서로 다른 정회원 두 명을 준비한다. 이 테스트는 새 스터디를 만들고 끝에서 종료하며 두 번째 계정은 스터디에서 나간다. 실제 파일 검사와 S3 다운로드도 실행하므로 검증 전용 버킷을 사용한다.

`COVIA_WEB_ORIGIN`, `COVIA_E2E_EMAIL_A`, `COVIA_E2E_EMAIL_B`, 두 테스트 계정의 `COVIA_E2E_PASSWORD`를 설정한다. 시스템 Chrome을 쓰려면 `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome`을 지정한다. 기본 Chromium을 사용하면 최초 한 번 `npx playwright install chromium`을 실행한다.

S3와 ClamAV가 없는 환경에서는 `COVIA_E2E_SKIP_FILES=1`로 파일 업로드·내려받기 구간만 건너뛴다.

강퇴 테스트(`e2e/member-removal.spec.ts`)에는 세 번째 정회원이 필요하다. `COVIA_E2E_EMAIL_C`를 더하고 비밀번호는 세 계정이 같아야 한다. A는 스터디장, B는 운영자, C는 스터디원이 되며 테스트마다 새 스터디를 만들고 남겨 둔다. 다음을 확인한다.

- 역할과 권한에 따른 강퇴·해제 버튼과 강퇴 목록, 해제 뒤 새 초대로 다시 참여
- 강퇴되거나 나간 스터디의 화면이 안내로 바뀌는 것과, 다른 오류·늦은 응답·나가기에는 안내가 끼어들지 않는 것
- 종료된 스터디의 강퇴 목록을 볼 수 있는 역할

403, 5xx, 본문 없는 404, 통신 실패, 늦은 응답만 브라우저에서 흉내 내고 나머지는 실제 백엔드를 쓴다.

```sh
npm run test:e2e
```
