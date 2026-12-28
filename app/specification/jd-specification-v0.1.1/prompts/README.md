# JD Standardization & Validation Prompts v0.1.1

기존 JD Data Specification v0.1의 7개 확정 정책과 11개 레이어를 반영한 모델 독립형 분석 프롬프트 설계 초안이다. 채용공고 표준화 한 기능만 대상으로 한다. 이번 개정은 URL→본문→분석→독립 검수→저장·종료 플로우를 기존 계약에 통합한다.

## 파일

- `jd-standardization.system.md`: LLM API의 system 지침. GPT, Claude, Solar, 로컬 모델에 공통 적용하는 내용이며 제공자별 메시지 규격은 Adapter에서 변환한다.
- `jd-standardization.user.json`: 분석 사용자 메시지 입력 예시. 실제 본문을 `jd_text` 값으로 설정하고 참조 데이터가 확보되면 `ncs_reference`를 채운다.
- `jd-validation.system.md`: 분석과 분리된 독립 검수 System Prompt. 검수 입력은 분석 입력을 재사용하여 아래 방식으로 구성한다.

## 호출 및 저장 순서

1. STEP 1: 상위 폴더의 `jd-schema.json`, `jd-template.json`, 정규화 정책, 로컬 NCS 자료를 로드한다. 루트 JD Schema의 `properties` 및 제약을 그대로 사용하고 분석 API용 사본에서는 사용하지 않는 `$defs`를 제거한다. `{{JD_SCHEMA_JSON}}`, `{{JD_TEMPLATE_JSON}}`를 실제 JSON으로 치환한다. 빈 Template에는 배열 항목 구조가 없으므로 Schema도 제공한다. 모델별 Structured Output 지원 범위에 맞춰 Adapter가 요청을 변환하고 최종 공통 Schema는 항상 시스템에서 검증한다.
2. STEP 2: URL 접근, HTML/필요한 OCR을 통해 JD 본문 확보 후 고정한다. 빈 본문이나 주요 내용 확보 실패 시 분석 호출 없이 종료한다. user JSON 예시를 객체로 읽어 `jd_text`를 대입하고 JSON 직렬화한다. 참조 자료가 아직 없으면 `status=not_run`, `version=null`, `coverage=[]`, `records=[]`로 두고 공식 코드를 추측하지 않는다. 실제 참조 후보를 준비하면 분석 및 검수의 스냅샷을 고정한다. API 키는 입력/로그에 넣지 않는다.
3. STEP 3: 선택한 모델에 분석 System Prompt와 user 객체를 전달한다(분석 1회). 모델 응답은 모든 필수 키를 유지하되 metadata 및 validation은 모두 빈 상태다. 문법/Schema 검사 후 시스템이 실제 메타데이터와 고정 원문·SHA-256을 직접 병합한다. 원문 전체는 LLM이 출력하지 않는다. 이 결과는 미검수 draft다.
4. STEP 4: `../validation-rules.md`에 따른 결정적 검사를 먼저 수행한다. 차단 오류가 없으면 분석과 분리된 요청으로 `jd-validation.system.md`를 호출한다(검수 1회). 기존 분석 user 객체를 복사하여 `candidate_jd`를 추가한다. candidate_jd는 미검수 JSON의 복사본이며 `source.metadata.original_text`만 null로 치환하여 중복 전송을 막는다. 원본 분석 결과는 수정하지 않는다. 고정 본문과 NCS 후보는 STEP 3과 완전히 동일하게 유지한다.
5. 검수 Prompt의 `{{JD_VALIDATION_SCHEMA_JSON}}`은 `jd-schema.json`의 `$defs.validation_report` 정의를 그대로 추출하여 치환한다. 모델이 반환하는 검수 결과는 별도 Schema로 검사하고, `validation-rules.md`의 상태·이슈 일관성까지 시스템이 확인한다. `quality.validation`과 최종 상태는 시스템이 작성한다. 전체 JD를 검수 LLM으로 다시 생성하지 않는다.
6. STEP 5: success/partial_success만 상태를 구분하여 로컬 저장·반환한다. 실패 시 정상 JD 결과를 반환하지 않고 실행 기록을 남긴다. 기본 정상 경로는 분석 1회, 검수 1회이며 자동 재시도 0회다(개정 제안 기본값). OCR API 또는 HTTP 호출은 별도다. 각 API 요청은 응답 시 종료하고, 마지막에 파일/브라우저 등 실행 리소스를 정리한다.

검수 입력은 다음 구조로 조립한다(별도 user template 파일은 필요 없음).

```text
review_input = copy(analysis_input)
review_input.candidate_jd = copy(candidate_jd)
review_input.candidate_jd.source.metadata.original_text = null
```

검수 보고서 및 실행 기록의 JSON Schema는 기존 `jd-schema.json`의 `$defs.validation_report`, `$defs.run_receipt`에 통합했다. 루트 JD 데이터 프레임에는 이 보조 정의의 키를 추가하지 않는다.

## NCS 참조 입력 형식 (연동 설계 제안)

`ncs_reference`는 출력 Schema의 일부가 아니다. 후보 검색 및 공식 자료의 구체적인 포맷은 이후 그릴링 대상이므로 아래 계약은 프롬프트 시험용 제안이며 확정된 NCS 공식 API 형식이 아니다.

- `status`: `not_run`, `failed`, `partial`, `complete` 중 하나. 전체 후보 검색 실행 상태.
- `version`: 실제 참조 스냅샷 버전 문자열 또는 null.
- `coverage`: 원문에 존재하는 `responsibility_quote` 문자열과 `sufficient` 불리언을 담는 객체 배열. 충분성은 외부 후보 검색 모듈에서 판단한다. 여러 세부 업무가 포함된 인용은 각 업무가 검색 범위에 포함되는지 확인해야 한다. 기준이 미확정이면 false 또는 빈 배열을 사용한다.
- `records`: 실제 공식 참조 후보 객체 배열. 각 후보에는 `source_locator`, `reference_version`, `major_code`, `major_name`, `middle_code`, `middle_name`, `minor_code`, `minor_name`, `sub_code`, `sub_name`, `ncs_version`, `unit_code`, `unit_name`, `element_id`, `element_name`, `definition`, `source_text`를 제공하도록 제안한다. `source_text`는 공식 인용을 검증할 수 있는 원문이며, KSA를 제공할 때는 `ksa` 배열에 `type`, `name`, `definition`, `source_text`와 필요한 경우 해당 KSA의 별도 `source_locator`, `reference_version`을 포함한다. 공식 출처가 누락된 레코드를 확정 매핑에 쓰지 않는다. 참조 버전 및 분류 버전은 실제 제공된 의미를 유지한다.
- 검색이 충분하다는 증거 없이 모델이 `custom_task`를 선언할 수 없다. 참조 없이 정제하는 초기 PoC에서는 이해 가능한 업무가 `unverified`로 반환되며, 적절한 잠정 업무명과 원문 근거는 보존한다.

## 초기 수동 테스트 예시

`jd_text`에 다음 가상 채용공고를 입력하고 NCS 참조는 비워 둔다.

```text
가상 기업
직무: 서비스 기획자
주요 업무: 고객 요구사항을 수집하고 분석합니다.
필수 자격: SQL 활용 가능
우대사항: B2B SaaS 경험
```

기대 동작(정답 JSON을 강제하지 않는 시험 기준): 원천 업무 문구를 그대로 인용하고 요구사항 수집·분석을 의미에 맞게 보존/분해한다. SQL 및 B2B SaaS 요건의 필수/우대를 구분한다. SQL 개발 업무는 생성하지 않는다. NCS 매핑은 `unverified`, 공식 코드 및 분류는 비어 있어야 한다. 모델이 검증 상태를 `success`로 선언해서는 안 된다.

## 버전 및 범위

- 분석/검수 Prompt version: `0.1.1`; 루트 JD Schema version: `0.1.0`; 명세 패키지 개정: `0.1.1`. 각각 독립 관리한다. 루트 필드 구조는 이전과 동일하며, 검수 보고서/실행 기록 보조 Schema만 추가했다.
- 데이터 사전은 JD 필드의 단일 기준이다. 분석 지침은 기존 파일, 검수 지침은 새 파일에 분리한다. 명세, URL/OCR 정책 및 저장은 `jd-specification.md`, 검수 규칙은 `validation-rules.md`, NCS 참조 정책은 `normalization-rules.yaml`에 통합했다.
- 실제 URL 접근·OCR·NCS 조회·LLM API 호출·운영 검증기·Provider Adapter·GitHub 배포는 구현하거나 시험하지 않았다. 기본 호출 예산, URL/OCR 예외 및 저장 규칙은 구현 전 검토할 초안이다.
