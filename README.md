# JD Lens

채용공고(JD)와 내 역량을 NCS 역량기준표 단위로 쪼개 비교하고, 최종적으로는 JD와 내 매칭적합도를 알려주는 도구예요. Solar mini 4.5를 기반으로 URL 본문 파싱, JD 분석, NCS 세분류 맵핑을 수행해요.

## 과제 이름

**JD Lens** — 채용공고(JD)와 내 역량을 NCS 역량기준표 단위로 쪼개 비교하고, 최종적으론 JD와 내 매칭적합도를 알려줍니다.

## 누가 쓰는지

이홍길 님. IT PM·서비스기획자 취업준비생이고, JD 분석 결과를 개인 분석 과정으로 활용해요. 공고 URL과 내 역량 문서(자소서, 이력서, 포트폴리오)를 입력하면 분석 결과를 확인해요.

## 폴더 구성

| 경로 | 내용 |
|---|---|
| `topic.html` | 주제 페이지 — 과제 개요, 입력·처리·출력·제약·성공 기준 |
| `index.html` | 현황판 — 과제 한 줄, 지금과 목표, 로드맵, 막힌 것과 도움, 결과물 링크 |
| `app/` | 메인 앱 — JD 텍스트·URL 분석, 기업/도메인 대조, 적합도 판정 로컬 데모 |
| `app/jd-rapid-demo/` | 채용공고 NCS 표준화 PoC — URL 본문 파싱, JD 분석, NCS 세분류·능력단위 매핑을 Solar mini 4.5로 처리하는 CLI 도구 |
| `app/lib/` | 분석·매칭·점수 엔진 (jdAnalyzer, mappingEngine, scoringEngine, matcher 등) |
| `app/specification/` | JD 명세, 템플릿, 정규화·검증 규칙 |
| `app/reference/ncs/` | 로컬 NCS 자료 (세분류·능력단위·분류표) |
| `app/test/` | 테스트 (fit-engine.test.js 등) |
| `work/` | 작업 문서 — 분석 결과, 흐름(match-task, task4-fit-judgment), 페르소나(profile) |
| `agents-*.md`, `agents-plan.md` | 에이전트 담당·계획 문서 |
| `draft.md` | 요구사항 초안 |
| `github-publish/` | GitHub 게시 스크립트·스킬 명세 |

## 실행 방법

### app/ (JD 분석 → 페르소나 적합도 로컬 데모)

Node.js 20 이상이 필요해요. Playwright 의존성이 있어서 처음 한 번 `npm install` 후 실행해요.

```bash
cd app
npm install
npm start
```

브라우저에서 `http://127.0.0.1:8090`을 열어요. 다른 포트를 쓰려면 `PORT=8095 node server.js`로 실행해요. 흐름은 JD 텍스트·URL 입력 → JD 분석 → 기업/도메인 저장 → 적합도 판정 → JSONL 다운로드 순서예요.

### app/jd-rapid-demo/ (채용공고 NCS 표준화 PoC)

Node.js 22 이상과 `.env`의 `UPSTAGE_API_KEY`가 필요해요. 프로젝트 폴더에서 `npm start`를 실행하면 [로컬 분석 화면](http://127.0.0.1:4173)에서 공고 URL을 입력하거나 원문을 붙여넣을 수 있어요. 기본 모델은 `solar-mini-4-5-261203`이에요. 키는 채팅, Git, 로그에 공개하지 않아요.

렌더링·OCR은 `npm install --include=optional`로 준비해요. 설치된 Chrome 또는 Playwright용 Chromium을 사용하고, 둘 다 없으면 `npx playwright-core install chromium`으로 준비할 수 있어요. 정적 HTML/텍스트 분석과 기본 CLI는 선택 패키지 없이 실행돼요.

## 목표 지표

| 지표 | 지금 값 | 목표 |
|---|---|---|
| URL 본문 파싱 성공률 | 76.2% | 80% 이상 |
| JD 분석 — 필수정보 포함률 | 91.82% | 90% 이상 |
| JD 분석 — 정보 왜곡률 | 1.44% | 3% 이하 |
| NCS 세분류 후보 포함률 | 78.8% | 80% 이상 |
| NCS 세분류 적합률 (정확 매칭) | 47.28% | — |

수치는 `topic.html`과 `index.html`의 2026-12-28 독립 평가 실측치 기준입니다.

## 아직

- 실제 프로필과 증거 데이터 — 아직 없어요. 지금은 가상 예시(demo-001)로만 검증하고 있어요.
- 20~30건 라벨 평가셋과 섀도 운영 — 아직 없어요.
- Solar/LLM 연동 — 미결정·미구현이에요. API·약관·비용·구조화 출력 확인이 필요해요.
- 공개 주소(Pages) — 업로드는 완료됐고, Pages 설정은 별도 요청 시 진행해요.
