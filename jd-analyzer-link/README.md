# JD 분석기 — 링크 프로토타입

텍스트/이미지 OCR에 링크 수집을 더한 버전이에요. 링크는 사용자가 한 건 붙여넣고 ‘링크로 분석’을 누르면 자동 모드로 처리해요. 사람인 URL이면 `view-ajax` POST를 먼저 시도하고, 아니면 정적 HTML을 먼저 시도해요. 필수 세 블록이 없으면 Playwright로 실제 렌더링을 한 번 더 시도해요. 그래도 실패하면 이전 결과를 숨기고 텍스트 입력이나 캡처 이미지로 진행하도록 안내해요. 실패별 확인 항목은 [failures-backlog.md](failures-backlog.md)에 있어요.

## 실행

- `cd jd-analyzer-link`
- `npm install`
- `npx playwright install chromium` (첫 JS 모드 시도 전)
- `node server.js`
- 브라우저에서 `http://127.0.0.1:8080/`를 열어요.
- `file://`로 열면 링크 분석은 서버 실행을 안내해요. 텍스트/이미지는 그대로 동작해요.
- 8080이 이미 사용 중이면 이전 테스트 서버를 종료하거나 `PORT=8081 node server.js`로 실행해요.

자동 모드는 한 건당 최대 세 번(AJAX → 정적 → JS) 요청할 수 있어요. 크롤링/대량 수집은 아니에요.

## 흐름

1. 링크 입력 → `POST /api/fetch`
2. 정적 fetch: http/https만 확인, 내부/사설 IP 차단, 최대 3회 리다이렉트, 8초/2MB 제한, HTML/텍스트만 처리. 사람인 URL이면 먼저 `view-ajax` POST를 시도해요.
3. 정적 본문에 세 블록이 없으면 Playwright로 실제 렌더링, 모든 프레임 본문 수집, 필요하면 ‘채용공고/상세요강’ 클릭 시도(JS 로딩 타임아웃 30초)
4. 앱이 담당 업무/자격 요건/우대 사항 세 블록을 확인한 뒤 자동 분석
5. 실패하면 이전 결과를 숨기고 텍스트/캡처 입력을 안내

## 확인 결과

- static fixture: 성공(`mode: static`, 122자, 세 블록 포함)
- JS fixture/Saramin JS 모드: 이 실행 환경에서 default headless/Chrome 채널/전체 Chrome 모두 Mach port permission denied로 실패해 실제 검증은 못 했어요. 렌더링/스크린샷 자동 캡처도 같은 이유로 실패했고, `userDataDir`는 `launch`에서 미지원. 코드/의존성은 준비됐어요.
- Saramin 정적: HTML 397KB/텍스트 2355자지만 세 블록이 없어 실패
- 사람인 AJAX: 54105931/55708492 `mode: saramin-ajax`, 2,276/2,923자, 자격/우대/학력 추출. 54105931 UI 성공(담당 업무 블록은 AJAX에 없음). 55796184는 AJAX 텍스트에 세 블록이 없어 실패
- 사설 IP literal: 차단
- 404: 실패
- UI: fixture 성공 결과 표시, Saramin 실패 시 이전 결과 숨김, 실패 상세에 서버/JS/정적/AJAX 오류·길이·미리보기 표시
- 화면/서버: 8081은 서버가 꺼져 있어 이전 결과, 8080은 이전 서버의 `page.goto` URL 객체 오류, 8082는 고정 코드로 실행

## 한계

- JS 모드 실행은 이 샌드박스에서 막혀요. 렌더링 후 캡처 자동화도 같은 이유로 안 되고, 일반 환경에서 다시 검증해야 해요. 사람인 AJAX는 응답에 따라 담당 업무 블록이 없을 수 있어요. 실패 요약은 짧게, 전체 로그는 ‘전체 로그 보기’에 표시돼요.
- 로그인/캡차/유료 자동화 없음, 저장 안 함(응답/메모리 중심), 한 건 최대 3회 요청이에요.
- EUC-KR 등 인코딩은 TextDecoder 지원에 따라 달라질 수 있어요.
- 실제 서비스 전 수집 주체/성공 기준을 다시 검증해야 해요.

## 테스트 fixture

`NODE_ENV=test ALLOW_LOCAL=1 node server.js` 후 `http://127.0.0.1:8080/fixture`(정적)와 `/js-fixture`(JS 주입)로 테스트할 수 있어요. 일반 실행에는 fixture 라우트가 없어요.
