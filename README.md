# JD Lens

채용공고(JD)와 내 역량을 NCS 역량기준표 단위로 쪼개 비교하고, 최종적으로는 JD와 내 매칭적합도를 알려주는 도구예요. Solar mini 4.5를 기반으로 URL 본문 파싱, JD 분석, NCS 세분류·능력단위 맵핑을 수행해요.

## 과제 이름

**JD Lens** — 채용공고(JD)와 내 역량을 NCS 역량기준표 단위로 쪼개 비교하고, 최종적으론 JD와 내 매칭적합도를 알려줍니다. `topic.html`이 주제 페이지, `index.html`이 현황판이에요.

## 누가 쓰는지

이홍길 님. IT PM·서비스기획자 취업준비생이고, JD 분석 결과를 개인 분석 과정으로 활용해요. 공고 URL과 내 역량 문서(자소서, 이력서, 포트폴리오)를 입력하면 분석 결과를 확인해요.

## 폴더 구성

```
my-agent/
├── topic.html             # 주제 페이지 — 과제 개요·입력·처리·출력·제약·성공 기준
├── index.html             # 현황판 — 과제 한 줄·지금과 목표·로드맵·막힌 것과 도움·결과물 링크
├── README.md              # 이 파일
├── draft.md               # 요구사항 초안
├── agents-plan.md         # 계획표
├── agents-memo.txt        # 사용자 메모
├── agents/                # 에이전트 담당 문서 (develop, document, evaluate, plan, review)
├── github-publish/        # GitHub 게시 스크립트·스킬 명세
├── coding-review-agents/  # 코딩·검수 에이전트 호출 스킬
├── jd-one-to-one/         # JD 1입력→1출력 스킬
├── jd-analyzer.html       # JD 분석 도구 (구)
├── jd-analyzer-ocr/       # OCR 기반 JD 분석 (구)
├── jd-analyzer-link/      # JD 링크 분석 도구 (구)
├── work/                  # 작업 문서
│   ├── results/           # 분석 결과 리뷰 (review-2026-12-23.md 등)
│   └── tasks2/            # 흐름·매칭·적합도·페르소나 문서 (flow.md, match-task.md 등)
├── app/                   # (구) JD 분석 → 페르소나 적합도 로컬 데모 — 현재 중단
│   ├── server.js          # Node 정적 서버
│   ├── lib/               # jdAnalyzer, mappingEngine, scoringEngine, matcher 등 (중단된 엔진)
│   ├── public/            # 정적 페이지
│   ├── data/              # 매핑 규칙·페르소나 데모 등 (중단)
│   ├── test/              # smoke 테스트 등 (중단)
│   └── specification/     # JD 명세 (중단, 구 버전)
└── app/jd-rapid-demo/    # (현재) 채용공고 NCS 표준화 PoC — Solar mini 4.5 연동
    ├── run.mjs            # JD 분석 메인 스크립트 (Solar 호출·전처리·검수 파이프라인)
    ├── web-analysis.mjs   # 웹 분석 파이프라인 (URL 본문 파싱·JD 분석·NCS 매핑·결과 출력)
    ├── server.mjs         # 웹 분석 서버
    ├── block-mapping.mjs  # 블록 매핑 검증 (업무 블록 ↔ NCS 능력단위 배정 검증)
    ├── ncs-units.mjs      # NCS 능력단위 검색·가중치 계산
    ├── render-jd.mjs      # JD 렌더링
    ├── public-jd.mjs      # 공개 JD 처리
    ├── presentation.md    # 발표용 자료 (12건 CLI 벤치마크 실측 결과)
    ├── specification/     # JD 명세 (템플릿·스키마·정규화·검증 규칙·프롬프트)
    ├── reference/ncs/     # NCS 기준표 로컬 데이터 (세분류 1,096개·능력단위 13,304개)
    ├── web/               # 웹 분석 예제
    ├── data/              # 평가용 데이터 (example.txt, gold.json 등)
    ├── dummy-eval-data/   # 평가용 더미 데이터 (Git 제외)
    └── workspace/         # 분석 실행 결과 (Git 제외)
```

## 실행 방법

### app/jd-rapid-demo/ (현재 메인 — 채용공고 NCS 표준화 PoC)

Node.js 22 이상과 `.env`의 `UPSTAGE_API_KEY`가 필요해요. 프로젝트 폴더에서 `npm start`를 실행하면 [로컬 분석 화면](http://127.0.0.1:4173)에서 공고 URL을 입력하거나 원문을 붙여넣을 수 있어요. 기본 모델은 `solar-mini-4-5-261203`이에요. 키는 채팅, Git, 로그에 공개하지 않아요.

```bash
cd app/jd-rapid-demo
npm start
```

렌더링·OCR은 `npm install --include=optional`로 준비해요. 설치된 Chrome 또는 Playwright용 Chromium을 사용하고, 둘 다 없으면 `npx playwright-core install chromium`으로 준비할 수 있어요. 정적 HTML/텍스트 분석과 기본 CLI는 선택 패키지 없이 실행돼요.

실행 모드 예시:

```bash
node run.mjs self-test          # 채점기 기본 진단 (API 호출 없음)
node run.mjs benchmark --limit 3   # 소량 실제 API 연결 확인 (3개 JD, 3회)
node run.mjs benchmark             # 기본 실험: 12개 JD 업무 정규화
node run.mjs benchmark --reference # 비교 실험: 비공식 표준명 목록 제공
```

### app/ (구 — JD 분석 → 페르소나 적합도 로컬 데모, 현재 중단)

과거 프로젝트로, 현재는 진행하지 않아요. 기록은 남아 있어요.

```bash
cd app
npm install
npm start   # http://127.0.0.1:8090
```

## 목표 지표

| 지표 | 지금 값 | 목표 |
|---|---|---|
| URL 본문 파싱 성공률 | 76.2% | 80% 이상 |
| JD 분석 — 필수정보 포함률 | 91.82% | 90% 이상 |
| JD 분석 — 정보 왜곡률 | 1.44% | 3% 이하 |
| NCS 세분류 후보 포함률 | 78.8% | 80% 이상 |
| NCS 세분류 적합률 (정확 매칭) | 47.28% | — |

수치는 `topic.html`과 `index.html`의 2026-12-28 독립 평가 실측치 기준이에요. 합성 공고 30건 전체 분석(roadmap-results.json, Solar mini 4.5 실제 API 90회 호출) 결과예요.

## 아직

- 실제 프로필과 증거 데이터 — 아직 없어요. 지금은 가상 예시(demo-001)와 합성 공고 30건으로만 검증하고 있어요.
- 20~30건 라벨 평가셋과 섀도 운영 — 아직 없어요. 정량 수치는 합성 30건 기준이고 실데이터/라벨 평가는 다음 단계예요.
- 정식 LLM 연동 목표 — Solar mini 4.5 연동은 됐어요(run.mjs, 실제 API 90회 호출). 하지만 정식 LLM 연동(목표: llm 연동 성공), 구조화 출력·비용·약관 확인은 아직이에요.
- 실제 JD·페르소나 일반화 검증 — 합성 30건과 12건 CLI 벤치마크 결과는 있지만, 규칙 커버리지와 오통과율은 실제 데이터로 확인해야 해요.
- JD 구조화 출력(JSON 사이드카)과 오케스트레이터, 기업 Context 수집 도구 — 아직이에요. 현재는 web-analysis.mjs가 HTML/JSON 결과를 저장하는 단계예요.
- 공개 주소(Pages) — 저장소 업로드는 완료됐고, Pages는 설정돼 있어요. 주소는 `https://red-roaad.github.io/my-agent/`예요(준비 중, 1~2분 후 열림).
