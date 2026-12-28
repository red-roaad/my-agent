# JD Rapid Demo — Codex/solar 작업 지침

## 최우선 목표 (2026-12-29 발표)
- 실제 Upstage Solar Mini 4.5 API를 호출해 JD의 유사 업무 명칭 표준화 성능을 실측하고 발표에 사용할 근거를 만든다.
- 이 프로젝트는 엄청나게 가벼워야 한다. 지금은 검증 가능한 실행판이 목적이며 완성 제품이나 추가 설계 회의가 아니다. 기본 npm 의존성 0개, Node.js 22+, 로컬 실행, BYOK를 유지한다.
- 사용자 요청 없이 기존 my-agent 프로젝트의 파일을 덮어쓰거나 범위를 확대하지 않는다. 이 폴더만 작업한다.

## 현재 파일 및 신뢰 기준
- `README.md`: 실행법, 지표 정의, 한계.
- `run.mjs`: 실험 실행 및 자동 채점기. `package.json`의 스크립트도 확인한다.
- `specification/`: 기존 v0.3.0 설계 문서 및 JSON Schema/Template. 장기 목표이며 현재 구현 완료 범위를 나타내지 않는다. 최종 프레임과 공식 NCS 정책을 임의로 변경하지 않는다.
- `data/inputs.json`: 합성 JD 12건. `data/gold.json` 및 `data/gold-review.csv`: 업무 48개, 동등 그룹 16개의 채점 정답 초안. `data/reference-demo.json`: 비교 실험용 비공식 기준 이름 목록(공식 NCS 아님).
- `workspace/`: 실행별 산출물. `.env`와 함께 Git 제외. 키 또는 원본 비밀정보를 채팅, 로그, Git에 노출하지 않는다.
- 실제 Solar API 성능은 아직 미측정이다. 자체 테스트/Mock 결과와 실제 API 결과를 구분한다.

## 이번 작업 순서
1. 파일과 README, 채점 로직을 점검하고 `node -v`, `node run.mjs self-test`를 실행한다. 실패하면 최소 수정 후 재실행한다.
2. 정답 CSV와 입력 원문을 대조해 업무 분해 및 동등/상이 그룹을 점검한다. 사람 검수 전에는 합성 정답 초안으로 표기한다. 예측 결과를 본 뒤 유리하게 정답을 바꾸지 않는다. 모델에는 정답 배정, 그룹 ID 등을 전달하지 않는다.
3. `.env`에 사용자 Key가 있는지 값은 표시하지 않고 확인한다. 없으면 사용자에게 로컬 파일에 입력하도록 안내한다. 실제 외부 API 호출은 사용자 승인 및 네트워크 권한을 확보한 후 수행한다. 모델 ID는 README의 설정을 우선하고 오류 발생 시 공식 Upstage 문서로 확인한다.
4. 연결 확인: `node run.mjs benchmark --limit 3`.
5. 동일한 12건, 모델 및 기타 설정으로 Baseline `node run.mjs benchmark`와 Reference `node run.mjs benchmark --reference`를 비교한다. 정상 경로 각 12회 호출이다. Reference는 정답 명칭의 후보 목록을 제공하는 통제 실험이지 공식 NCS 검증이 아니다. 추가 호출이나 대규모 실험은 임의로 수행하지 않는다.
6. `workspace/`의 실제 report.json, report.md, details.csv, pair-errors.json을 읽고 업무 추출/근거 매칭, 표준명 완전 일치율, 유사 업무 쌍 Precision/Recall/F1, False Merge Rate, 토큰 사용량, 소요 시간, 실패/미실행 건, 오류 사례를 정리한다. 분모와 TP/FP/FN을 명시한다. 지표 계산의 오류를 발견하면 양쪽 실험에 동일하게 적용하고 변경점을 기록한다. 실제 호출 실패 시 측정 실패로 보고하고 수치를 만들지 않는다.
7. 가능하면 발표용 Markdown 요약을 만든다. 시간이 남는 경우에만 사용자 승인 하에 독립적인 실제 JD 표본이나 3회 호출 pipeline 모드 평가를 진행한다. 자동 채점은 완전한 의미적 정확도를 의미하지 않으며, 합성 데이터 결과는 실제 시장 전체 일반화 근거가 아니다.

## 현재 MVP 제외 및 후속 설계
- URL 자동 수집, SSRF 방어, Playwright/Chromium, Tesseract.js, 공식 NCS 수집/재배포, MiniSearch, 전체 V01–V05 및 Patch 복구는 미구현. 발표 전 임의로 추가하지 않는다. 현재 기본 실험은 1회/JD로 초안을 생성하며 pipeline 옵션은 정상 3회/JD, 검수만 하고 수정하지 않는다.
- 장기 아키텍처: 1) 로컬 NCS 기준 프레임 준비 2) URL/이미지 수집 및 LLM 전처리 3) NCS 후보 검색과 표준 프레임 작성 4) 원문/결과 검수 및 제한적 복구 5) 저장/호출 종료. 선정 스택은 Cheerio, Playwright, Tesseract.js, MiniSearch, Ajv, ajv-formats 및 Node 내장 기능. 정상 3회, 최대 논리 호출 5회, 실제 요청 7회 정책은 장기 목표로서 이번 실험 배치 전체의 제한이 아니다. 기술 Roasting R01의 선택 설치안은 미확정.
- 다른 서비스(페르소나 매칭, 자소서 분석, 추천, 기업 뉴스), DB, UI, 서버, 프레임워크, 복잡한 추상화를 추가하지 않는다.
