# 링크 분석 실패 백로그

기준: 2026-12-22 / 프로토타입 `jd-analyzer-link`

목적: 링크 분석이 실패했을 때 화면에서 원인과 다음 확인을 확인할 수 있게 하는 것.

## 현재 상태

- 정적 링크: fixture 성공, Saramin 정적은 본문 없음으로 실패.
- JS 모드: 코드는 준비됐지만 이 실행 환경에서 Chromium/Chrome 실행이 막혀 실제 검증은 못 했어요. 8082 고정 코드에서 `page.goto` 수정 후 `browserType.launch` 실패까지 확인했어요.
- UI: 실패 시 서버/JS/정적 오류, 텍스트 길이, 미리보기를 표시하도록 추가. 요약은 짧게, 전체 로그는 ‘전체 로그 보기’에 표시.
- 화면/서버: 8081은 서버가 꺼져 있어 이전 결과, 8080은 이전 서버가 `page.goto` 버그, 8082는 고정 코드로 실행.

## 2026-12-24 앱(app) 반영

- F01: 앱은 Playwright 1.66.1을 추가하고 Chromium을 `--no-sandbox --single-process`로 실행해요. 로컬 픽스처와 실제 페이지에서 렌더 확인; 페이지마다 브라우저를 열고 닫아요.
- F03: 잡코리아 50543111은 JS 렌더 후에도 업무/자격/우대 본문이 없고 자격·요건/스킬이 비어 있어 실패(수동 입력/캡처 필요)로 남겨요. 원티드는 렌더 후 "상세 정보 더 보기" 전까지 잘라 18/0 부분 입력(우대/근무 없음, 점수 없음)이에요.
- F07: 렌더 타임아웃 20초/페이지별 브라우저. 큰 응답 취소 크래시 수정.
- F08: 사람인 rec_idx 상세는 view-ajax 요약/릴레이 본문을 사용해 자격/우대/학력/근무 조건을 추출해요. 담당 업무가 없으면 partial 4/4(missing 담당 업무, score 없음)로 남겨요. 55764135가 이 경우예요. 검색 페이지는 여전히 제외/실패 처리예요.
- 테스트: JS 렌더링 폴백, 빈 본문 실패 사유, 큰 응답 후 생존, 보드 요약/사라민 AJAX/이미지 OCR 포함 14/14, live-links 5/5.
- F09: 사람인 상세요강 iframe의 업로드 이미지(pds.saramin.co.kr/...png)는 tesseract.js 7.0.0으로 OCR해 담당업무/자격/우대/확인사항을 병합해요. 55709165는 OCR로 8/5 성공, missing 없음, mode ocr.
- 55660993: 상세요강 이미지 3장(인트로 338/86, 담당업무/자격/우대 803/62, 근무장소/전형/안내 398/85). 기존에는 첫 장만 OCR해 파서가 '자격요건 및 우대사항' 헤더를 자격/우대 마커로 오인, AJAX 부분 1/0 score 1. 다중 이미지 OCR + 순서 기반 파서로 수정 후 success 8/5 score 138, missing 없음. PDF 전체 OCR/로그인 뒤/캡차는 미지원.

## P0

### F01 — JS 렌더러 실행 실패
- 증상: 자동 모드에서 정적 실패 후 JS 시도 → `browserType.launch: Target page, context or browser has been closed`. 서버 로그에 `Mach port rendezvous ... Permission denied (1100)`.
- 재현: `/js-fixture` auto, Saramin auto.
- 확인: `node -e`로 `chromium.launch()` 테스트, `~/Library/Caches/ms-playwright`, Chrome 경로, 샌드박스/권한.
- 결과: default headless, Chrome channel, 전체 Chrome 경로 모두 Mach port/launch 실패. `userDataDir`는 `launch`에서 미지원, Chrome CLI는 출력 없음. headless/persistent headless/Chrome channel/persistent Chrome 렌더링과 `example.com` 스크린샷도 같은 이유로 실패. 이 실행 환경의 브라우저 프로세스/포트 권한 문제로 판단; 앱 자동 캡처 불가, 수동/브라우저 도구 캡처만 가능.
- 후보: 브라우저 프로세스/Mach 포트 권한, headless shell/Chrome 채널, 샌드박스.
- 다음: 브라우저 실행이 되는 환경에서 재검증. 필요하면 `executablePath`/채널/샌드박스 옵션 변경.
- 통과: JS fixture가 `mode: js`로 성공, Saramin auto가 세 블록 포함.

### F02 — 서버 미실행/file://
- 증상: `로컬 서버와 연결하지 못했어요...` / `링크 분석은 로컬 서버를 실행해야...`
- 확인: `node server.js`, `http://127.0.0.1:8080/`로 열었는지, file://이 아닌지.
- 통과: 서버 실행 후 링크 요청이 성공하거나 실패 상세가 보임.

### F03 — 정적 추출 실패
- 증상: `본문에서 공고 내용을 찾지 못했어요`. Saramin 정적 HTML 397,876 bytes/텍스트 2,355자, 세 헤더 없음.
- 확인: 응답의 `length`, `preview`, `text.includes('담당 업무')`.
- 후보: JS/프레임/모달 콘텐츠가 초기 HTML에 없음.
- 다음: JS 모드 성공 시 통과, 실패 시 수동 복사/캡처.

## P1

### F04 — HTTP/타임아웃/용량/내부 IP
- 404/5xx, PDF/이미지, 8초/2MB 초과, 내부/사설 IP.
- 확인: 응답 상태/Content-Type/바이트/시간, `staticError`.
- 통과: 사용자에게 원인과 다음 행동을 표시.

### F05 — 실패 상세가 안 보임
- 증상: 앱이 `error.message`만 표시하고 `jsError`/`staticError`/길이/미리보기를 숨김.
- 수정/확인: 실패 상세 패널 추가, 8082에서 상세 표시 확인.
- 통과: 실패 시 상세에 JS/정적 오류·길이·미리보기 표시, 콘솔 로그.

### F06 — page.goto에 URL 객체 전달
- 증상: 8080 이전 서버에서 `page.goto: url: expected string, got object`.
- 원인: `fetchWithBrowser`가 URL 객체를 `page.goto`에 전달.
- 수정: `target.href`로 변경.
- 확인: 8082 고정 코드에서 `page.goto` 오류가 사라지고 `browserType.launch` 오류가 확인됨.
- 통과: `page.goto` 오류 없이 JS 모드 시도 로그가 정상.

### F07 — JS 페이지 로딩 타임아웃
- 증상: `page.goto: Timeout 15000ms exceeded` (rec_idx=55796184). 캡처 전에 로드가 끝나지 않아 스크린샷도 아직 없음.
- 원인: 15초 상한이 Saramin 광고/추적/리다이렉트에 짧을 수 있음. 일반 브라우저에서 페이지가 열리는지 먼저 확인.
- 수정: `JS_TIMEOUT_MS` 기본 30000, 타임아웃 시 안내 문구로 변경.
- 리뷰 반영: `newPage()`를 try 안으로 옮겨 컨텍스트 누수 방지, 원본 오류를 `cause`와 메시지에 보존.
- 확인: 일반 터미널에서 서버 재시작 후 재시도. 30초에도 실패하면 수동 텍스트/캡처로 진행.

### F08 — 사람인 AJAX 분기
- 방식: `POST /zf_user/jobs/relay/view-ajax`, `rec_idx`/`rec_seq=0`/`view_type=search`, Referer/Origin/X-Requested-With 헤더. `htmlToText`에서 SVG 제거.
- 확인: 54105931/55708492 `mode: saramin-ajax`, 2,276/2,923자, 자격/우대/학력 추출. 54105931 UI 성공(담당 업무 블록은 AJAX에 없음). 55796184는 AJAX 텍스트에 세 블록이 없어 실패. 정적 fixture 122자 성공.
- 다음: 업무 블록이 있는 열린 공고로 재검증. 부분 성공을 허용할지 확정 필요. 55796184는 전체 페이지/수동 캡처 검토.

## 확인 명령

```bash
cd jd-analyzer-link
PORT=8110 NODE_ENV=test ALLOW_LOCAL=1 node server.js
```

다른 터미널:

```bash
curl -sS -X POST http://127.0.0.1:8110/api/fetch \
  -H 'Content-Type: application/json' \
  -d '{"url":"http://127.0.0.1:8110/js-fixture","mode":"auto"}'
```

Saramin은 `ALLOW_LOCAL` 없이 같은 명령에서 URL만 실제 링크로 바꿔 확인할 수 있어요. 실패 응답의 `jsError`, `staticError`, `length`, `preview`를 먼저 보세요.
