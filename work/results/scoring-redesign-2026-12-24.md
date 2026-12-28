# 증거 매핑/점수 산정 재설계 (2026-12-24)

## 목표

증거 매핑과 점수 산정의 블랙박스를 줄이고, 요구사항/원자/증거/기여를 레코드에서 추적 가능하게 만드는 것. 기존 55/35/10 범주 평균과 R1~R9 하드코딩을 데이터 기반 요구사항 단위 계산으로 바꿨어요.

## 반영 내용

- `app/data/mapping-rules.json`: 정책(필수 85/우대 15), 범주, 증거 조건, 규칙 16개를 데이터로 정의했어요. 정책/매핑 버전은 1.0.0이에요.
- `app/lib/mappingEngine.js`: 페르소나 증거를 skill/experience/capability 색인으로 만들고, 규칙/증거 조건/인접 조건으로 직접/부분/미확인을 판정해요. 규칙이 없으면 `unknown`으로 두고 추정하지 않아요.
- `app/lib/scoringEngine.js`: 요구사항별 동일 가중, 원자 비중 분배, 범주 요약, 게이트, 점수/범위/커버리지/설명 필드를 계산해요. 필수 미확인은 보류, 우대 미확인은 중간값과 범위를 사용해요.
- `app/lib/matcher.js`: 새 파이프라인을 연결하고 레코드에 `policy_version`, `mapping_version`, `score_min`, `score_max`, `coverage`, 요구사항/원자별 기여를 남겨요.
- `app/public/app.js`: 원자/범주/비중/가중치/증거/이유와 범위/커버리지/버전을 표시해요.

## 검증

- `app/test/fit-engine.test.js`: 샘플 13개 요구사항/15개 원자, 70.96/부분 적합, 필수 미매핑 보류, 우대 미매핑 커버리지/범위.
- `app/test/smoke.test.js`: 샘플/URL/JSON-LD/JS 렌더 흐름과 중복 버전.
- 코어 테스트 19개 통과 (`node --test test/smoke.test.js test/fit-engine.test.js test/company-domain.test.js test/boards.test.js test/groupby.test.js`).

## 남은 일

- 실제 JD/페르소나 20~30개 라벨 평가셋과 섀도 운영. 현재 픽스처는 샘플과 합성 케이스예요.
- 새 사이트/직무 패턴별 매핑 규칙 추가와 규칙 버전 관리.
- 미확인 우대의 중간값 정책과 필수 미확인 범위 표시는 정책으로 고정했지만, 사용자용 안내 문구는 UI/리포트에서 더 다듬을 수 있어요.