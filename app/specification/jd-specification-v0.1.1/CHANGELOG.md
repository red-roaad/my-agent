# Changelog

## 0.1.1 — 2026-12-28 (Draft / flow alignment)

- 사용자 지정 5단계 흐름을 기존 jd-specification.md에 통합: 로컬 프레임/NCS → URL·HTML/OCR → 미검수 JD → 독립 검수 → 상태별 저장 및 종료.
- 기존 루트 JD Schema 0.1.0, 11개 레이어 및 108개 필드 경로 유지. 빈 Template, 분석 user JSON은 변경하지 않음.
- 분석 모델의 본문 전체 재출력 제거. 시스템이 고정 원문 및 메타데이터 직접 병합.
- 기존 검수 정책 및 README에 실행 순서·실패·저장 규칙을 통합. 별도 호출용 jd-validation.system.md 한 파일만 신규 추가. 검수 보고서 및 실행 기록 Schema는 기존 jd-schema.json의 $defs에 통합.
- 가상 URL 공고 예시로 교체. 기본 정상 경로 분석 1회 + 검수 1회, 자동 재시도 0회는 개정 제안값.
- 실제 NCS 참조, URL/OCR, 모델 호출, 실행 및 의미 정확도는 아직 미검증.

## 0.1.0 — 2026-12-28 (Draft)

- 그릴링 Q01~Q07 확정 정책 반영: NCS 기반, KSA 범위, 원천/분석 분리, 관계/근거 중심, NCS 우선 확장 분류, 통합 명세형 사전, 다층 검증.
- 3개 그룹 / 11개 레이어 / ROOT 포함 108개 필드 경로 정의(컨테이너 포함).
- JSON Template 및 Draft 2020-12 JSON Schema, 정규화 및 검증 정책 초안 작성.
- 실제 NCS 조회가 없는 가상 부분 성공 예제 추가.
- JSON Schema 구조 검사 및 일부 예시 참조 검사 완료. LLM API 연결, 실제 NCS 매핑, 운영용 검증 엔진 및 GitHub 배포는 미수행.
- 미확정: 공식 데이터 버전/라이선스, 후보 검색 기준, 모델별 API 적용, 전역 확장 업무 ID, 실패 응답 envelope, 테스트셋/목표 검증.
