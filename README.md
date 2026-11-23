# Covia 스터디 웹

정회원이 내 스터디에서 회차를 만들고 공통 준비·개인 준비·자료·질문을 함께 관리하는 React·TypeScript 앱이다. 기존 Spring 세션 쿠키와 CSRF 토큰을 사용한다.

## 로컬 실행

백엔드의 환경 변수를 설정하고 MySQL·Redis와 Spring API를 실행한다. 파일을 공유하려면 비공개 S3 버킷과 ClamAV도 연결한다. [백엔드 실행 및 파일 설정](https://github.com/popeye0618/Covia-backend/blob/main/src/test/README.md#첫-회차와-학습-준비)

프런트엔드 저장소의 루트에서 실행한다.

```sh
npm ci
npm run dev
```

개발 화면은 [로컬 웹](http://127.0.0.1:3000)에서 열린다. 기본 API 주소는 `http://127.0.0.1:8080`이다. 다른 백엔드 포트를 사용하면 Vite 시작 전에 `COVIA_API_ORIGIN`을 지정한다. 배포할 때는 `npm run build`로 만든 `dist`를 제공하고 같은 출처의 `/api`를 Spring으로 연결한다.

## 두 계정 인수 테스트

검증용 DB에 로그인 가능한 서로 다른 정회원 두 명을 준비한다. 이 테스트는 새 스터디를 만들고 끝에서 종료하며 두 번째 계정은 스터디에서 나간다. 실제 파일 검사와 S3 다운로드도 실행하므로 검증 전용 버킷을 사용한다.

`COVIA_WEB_ORIGIN`, `COVIA_E2E_EMAIL_A`, `COVIA_E2E_EMAIL_B`, 두 테스트 계정의 `COVIA_E2E_PASSWORD`를 설정한다. 시스템 Chrome을 쓰려면 `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome`을 지정한다. 기본 Chromium을 사용하면 최초 한 번 `npx playwright install chromium`을 실행한다.

```sh
npm run test:e2e
```
