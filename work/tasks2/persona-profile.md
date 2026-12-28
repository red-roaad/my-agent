---
type: persona-profile
version: 0.2
updated: 2026-12-23
status: example
description: "tasks2 매칭용 내 역량/페르소나 스키마 + 가상 예시"
---

# 내 역량/페르소나 스키마 + 예시

> 이 파일의 예시 페르소나는 가상의 데이터입니다. 실제 사용 시 개인정보/민감 정보는 최소화하고, 원본 증거는 별도로 보관하세요.

## 1. 스키마 구조

### 1.1 프로필/맥락 (필수)
- `profile_id`: string
- `version`: string
- `updated_at`: date
- `target_roles`: list<string>
- `domains`: list<string>
- `experience_years`: number
- `education`: string (학위/전공/자격 관련)
- `current_role`: string (선택)
- `notes`: string (선택)

### 1.2 기술/도구 (필수)
반복:
- `name`: string
- `category`: string
- `level`: beginner | intermediate | advanced | expert
- `usage`: string (기간/맥락)
- `evidence`: list<string> (프로젝트/증빙 참조)

### 1.3 경험/성과 (필수, 2~4개)
반복:
- `title`: string
- `period`: string
- `role`: string
- `team/scale`: string (선택)
- `problem`: string
- `actions`: list<string>
- `tools`: list<string>
- `outcome`: string
- `metrics`: string (선택)
- `artifacts`: list<string> (선택)
- `collaboration/lessons`: string (선택)

### 1.4 범용/도메인 역량 (권장)
반복:
- `name`: string
- `evidence`: string
- `level`: string (선택)

### 1.5 증거/신뢰도 (필수)
반복:
- `source`: resume | note | portfolio | feedback | metric | other
- `ref`: string
- `date`: date (선택)
- `type`: direct | indirect | self_report
- `verification`: verified | unverified | partial
- `confidence`: low | medium | high

### 1.6 선호/제약 (필수)
- `location`: string (선택)
- `work_mode`: onsite | hybrid | remote | any
- `hours`: string (선택)
- `employment_type`: full_time | contract | intern | any
- `salary`: string (선택)
- `start_date`: string (선택)
- `travel`: string (선택)
- `security/privacy`: string (선택)
- `culture/growth/values`: string (선택)
- `hard_constraints`: list<string>
- `soft_preferences`: list<string>

### 1.7 공백/학습 중 (권장)
- `gaps`: list<string>
- `learning_plan`: string (선택)
- `timeline`: string (선택)

### 1.8 메모/출처 (선택)
- `notes`: string
- `sources`: list<string>

### 1.9 학력/교육 (필수)
- `degree`: 학사 | 석사 | 박사 | 기타
- `major`: string
- `institution`: string
- `graduated_at`: date (선택)
- `relevant_coursework`: list<string> (선택)
- `training`: list<object> (선택)
  - `name`: string
  - `provider`: string
  - `period`: string
  - `evidence`: list<string>

### 1.10 자격증 (선택)
반복:
- `name`: string
- `issuer`: string
- `type`: national_technical | national_professional | private | other
- `level`: string (선택)
- `acquired_at`: date (선택)
- `status`: acquired | in_progress | planned
- `evidence`: list<string>
- `notes`: string (선택)

### 1.11 포트폴리오/프로젝트 (권장)
반복:
- `title`: string
- `period`: string
- `role`: string
- `problem/goal`: string
- `actions`: list<string>
- `tools`: list<string>
- `outcome`: string
- `artifacts`: list<string>
- `evidence`: list<object> (선택)
  - `source`: resume | note | portfolio | feedback | metric | tool | other
  - `verification`: verified | unverified | partial
  - `confidence`: low | medium | high
- `notes`: string (선택)

### 1.12 수상/활동 (선택)
- `name`: string
- `issuer`: string
- `date`: date (선택)
- `type`: award | activity | event | other
- `description`: string
- `evidence`: list<string>

### 수준/상태 범례
- `level`: beginner(입문) / intermediate(실무 가능) / advanced(주도 가능) / expert(교육/설계 가능)
- `type`: direct(직접 수행) / indirect(지원/간접) / self_report(자기 평가)
- `verification`: verified(검증됨) / unverified(미검증) / partial(부분 검증)
- `confidence`: low / medium / high

## 2. 예시 페르소나 (가상)

- `profile_id`: demo-001
- `version`: 0.2
- `updated_at`: 2026-12-23
- `status`: example
- `description`: "tasks2 매칭용 가상 페르소나"
- `target_roles`: [서비스 기획 PM, AI/AX 업무 자동화]
- `domains`: [이커머스, C2C, 거래 중개]
- `experience_years`: 2
- `education`: 경영학 학사(가상 대학, 2024년 졸업), 데이터/AX 교육 이수
- `current_role`: 총무/운영 지원 + AI/AX 학습/적용

### 2.1 기술/도구
- 업무 프로세스 분석: advanced, 2년, 프로모션/운영 프로세스 개선, 증빙: 프로세스 개선 문서, 워크숍 자료
- SQL/데이터 분석: intermediate, 2년, 전환/재구매 지표 조회, 증빙: 리포트, 쿼리 문서
- Python: intermediate, 1년, 자동화 스크립트/파일 처리, 증빙: 스크립트, 실행 로그
- Power Automate/n8n: intermediate, 0.5년, 반복 업무 자동화 PoC, 증빙: 자동화 화면, 실행 결과
- 생성형 AI/에이전트: beginner, 0.5년, 문서 요약/분류 PoC, 증빙: PoC 문서, 프롬프트 노트
- 스프레드시트/BI: advanced, 2년, 대시보드/보고 자동화, 증빙: 대시보드, 보고 템플릿
- 커뮤니케이션/요구사항 정의: advanced, 2년, 운영/개발/인사 협업, 증빙: 요구사항 정의서, 회의록

### 2.2 경험/성과
1. 이커머스 프로모션 기획/운영
   - period: 2025.01~2025.07
   - role: 프로모션 기획/운영 담당
   - team/scale: 커머스 운영팀 6명, 프로모션 10여 건/반년 (가상)
   - problem: 프로모션별 성과 지표가 제각각이고 사후 보고에 시간이 많이 듦
   - actions: 지표 정의서 작성, 전환/재구매/문의 채널 대시보드, A/B 테스트 2회, 주간 운영 회의
   - tools: SQL, 스프레드시트, BI 도구
   - outcome: 프로모션 성과 비교 시간 단축, 다음 기획에 지표 재사용
   - metrics: 예시: 성과 비교 시간 단축(가상), 전환율/재구매율 추적 시작 (수치 미기재)
   - artifacts: 지표 정의서, 대시보드, 기획서
   - collaboration/lessons: 마케팅/개발/고객지원과 지표 합의; 초기 대시보드 정의가 늦어 첫 달은 수작업
2. 업무 자동화 PoC
   - period: 2025.08~2025.12
   - role: 자동화 PoC 기획/실행 담당
   - team/scale: 운영+IT 4명, 2개 프로세스 (가상)
   - problem: 반복 수작업(정산/문의 분류)이 수작업으로 처리되어 오류/지연 발생
   - actions: 업무 흐름 지도, 자동화 후보 선정, Power Automate/n8n PoC, 예외 처리 설계, 사용자 테스트
   - tools: Power Automate, n8n, 스프레드시트, API
   - outcome: 반복 작업 일부 자동화, 예외 처리 규칙 정리
   - metrics: 예시: 처리 시간/오류 감소(실제 수치 미기재)
   - artifacts: PoC 문서, 자동화 흐름, 테스트 결과
   - collaboration/lessons: 외부 입력 형식이 자주 바뀌어 유지보수 부담; 예외 케이스를 먼저 정의하는 것이 중요
3. 인사/총무 지원
   - period: 2026.01~2026.09
   - role: 총무/운영 지원
   - team/scale: 3인 운영 지원 (가상)
   - problem: 채용/근태/자산 관리가 흩어져 있어 처리 속도/일관성 저하
   - actions: 프로세스 정리, 템플릿/체크리스트, 자동화 후보 정리, 팀 교육
   - tools: 스프레드시트, 자동화 도구, 문서 템플릿
   - outcome: 처리 절차 표준화, 문의/재작업 감소
   - metrics: 예시: 처리 시간/재작업 감소(수치 미기재)
   - artifacts: 프로세스 문서, 템플릿, 체크리스트
   - collaboration/lessons: 현장 담당자와 함께 만들어야 실제 사용이 지속됨
4. 생성형 AI/에이전트 실무 학습
   - period: 2026.10~현재
   - role: AI/AX 학습/적용 담당
   - team/scale: 개인 학습 + 소규모 적용 (가상)
   - problem: 문서 요약/분류/초안 작성에서 반복 시간 소요
   - actions: 사용 사례 정의, 프롬프트/데이터 처리 실험, 사람 검토 절차 설계, 결과 기록
   - tools: 생성형 AI 도구, 스프레드시트, Python(보조)
   - outcome: 일부 업무 초안/분류 시간 단축, 검토 절차 정착
   - metrics: 예시: 초안/분류 시간 감소(수치 미기재)
   - artifacts: 사용 사례 노트, 프롬프트/결과 예시, 검토 체크리스트
   - collaboration/lessons: 기밀/민감 데이터 처리 규칙과 사람 검토 없이 자동화하면 안 됨

### 2.3 범용/도메인 역량
- 문제 정의/분석: 프로세스 개선 경험, 지표 정의서/흐름 지도 작성
- 기획/설계: 프로모션/자동화 PoC 기획, 요구사항/예외 처리 설계
- 실행/관리: 일정/이해관계자 조정, 주간 운영 회의
- 소통/협업: 운영/개발/인사/마케팅 협업, 문서화/교육
- 학습/적응: AI 도구 학습/적용, PoC/검토 절차 설계
- 도메인: 이커머스/C2C/거래 중개 이해, 프로모션/정산/문의 흐름

### 2.4 증거/신뢰도
- `source`: portfolio | note | feedback | metric | tool | other
- `ref`: 문서/화면/로그/피드백 위치
- `type`: direct | indirect | self_report
- `verification`: verified | unverified | partial
- `confidence`: low | medium | high

예시:
- 프로모션 지표 정의서/대시보드: portfolio, direct, verified, high
- 자동화 PoC 문서/실행 결과: portfolio, direct, partial, medium
- Python 스크립트: tool, indirect, partial, medium
- 사용자 피드백: feedback, direct, verified, high
- AI 적용 사용 사례 노트: note, self_report, partial, low
- 포트폴리오/프로젝트 문서: portfolio, direct, verified, high
- 해커톤 수상 안내: other, direct, verified, medium

### 2.5 선호/제약
- location: 서울/경기, 하이브리드 선호
- work_mode: hybrid (주 2~3회 출근 가정)
- hours: 주 5일 09:00~18:00, 집중 시간 보호 선호
- employment_type: 정규직/계약직 가능, 인턴은 경험 목적
- salary: 협의/미정
- start_date: 협의
- travel: 제한적 가능(월 1~2회 가정)
- security/privacy: 업무 데이터 보안 준수, 개인정보 최소 처리
- culture/growth/values: 성장/자율성/협업 중시, 실험과 회고를 환영
- hard_constraints: 원격 전용 불가, 야간/주말 상시 호출 불가
- soft_preferences: 성장, 자율성, 협업, 명확한 피드백

### 2.6 공백/학습 중
- gaps: 고급 AI 에이전트 구축, 대규모 데이터 엔지니어링, 시스템 연계/보안
- learning_plan: AI/AX 실무 과정, 시스템 연계 실습, 데이터 엔지니어링 기초
- timeline: 3~6개월
- evidence/uncertainty: 학습 계획은 자기 보고이며 실행 전 검증 필요

### 2.7 메모/출처
- 이 문서의 예시는 가상 데이터이며, 실제 인물/회사와 무관하다.
- 원본 증거는 별도 보관하고, 실제 사용 시 개인정보/민감 정보를 최소화한다.
- confidence/verification은 예시이며, 실제 증거로 갱신한다.

### 2.8 학력/교육
- degree: 학사
- major: 경영학
- institution: 가상 대학 (실제 기관 아님)
- graduated_at: 2024.02
- relevant_coursework: 마케팅원론, 경영정보시스템, 데이터분석개론
- training:
  - name: Upstage AX 컨설턴트 양성 과정
    provider: Upstage
    period: 2024.09~2025.01 (5개월)
    evidence: 수료증/과제

### 2.9 자격증
- name: 정보처리기사
  issuer: 한국산업인력공단
  type: national_technical
  acquired_at: 2025.06
  status: acquired
  evidence: 자격증 사본/합격 발표
- name: 컴퓨터활용능력 1급
  issuer: 대한상공회의소
  type: national_technical
  acquired_at: 2024.11
  status: acquired
  evidence: 자격증 사본
- name: 빅데이터분석기사
  issuer: 한국산업인력공단
  type: national_technical
  acquired_at: null
  status: in_progress
  evidence: 학습 계획/모의 결과
  notes: 2027년 목표

### 2.10 포트폴리오/프로젝트
1. 이커머스 프로모션 성과 대시보드/지표 체계
   - period: 2025.01~2025.07
   - role: 기획/운영 담당
   - problem/goal: 프로모션별 지표가 제각각이고 성과 비교/보고에 시간이 많이 듦
   - actions: 지표 정의서 작성, 전환/재구매/문의 채널 대시보드, A/B 테스트 2회, 주간 운영 회의
   - tools: SQL, 스프레드시트, BI 도구
   - outcome: 성과 비교 시간 단축, 지표 재사용
   - artifacts: 지표 정의서, 대시보드, 기획서
   - evidence:
     - source: portfolio
       verification: verified
       confidence: high
   - notes: 가상 예시
2. 반복 업무 자동화 PoC
   - period: 2025.08~2025.12
   - role: PoC 기획/실행 담당
   - problem/goal: 정산/문의 분류 등 반복 수작업의 오류/지연 감소
   - actions: 업무 흐름 지도, 자동화 후보 선정, Power Automate/n8n PoC, 예외 처리 설계, 사용자 테스트
   - tools: Power Automate, n8n, 스프레드시트, API
   - outcome: 반복 작업 일부 자동화, 예외 처리 규칙 정리
   - artifacts: PoC 문서, 자동화 흐름, 테스트 결과
   - evidence:
     - source: portfolio
       verification: partial
       confidence: medium
   - notes: 가상 예시
3. 인사/총무 프로세스 표준화/템플릿
   - period: 2026.01~2026.09
   - role: 총무/운영 지원
   - problem/goal: 채용/근태/자산 관리 산재, 처리 속도/일관성 저하
   - actions: 프로세스 정리, 템플릿/체크리스트, 자동화 후보 정리, 팀 교육
   - tools: 스프레드시트, 자동화 도구, 문서 템플릿
   - outcome: 처리 절차 표준화, 문의/재작업 감소
   - artifacts: 프로세스 문서, 템플릿, 체크리스트
   - evidence:
     - source: portfolio
       verification: partial
       confidence: medium
   - notes: 가상 예시
4. AI 문서 요약/분류 적용
   - period: 2026.10~현재
   - role: AI/AX 학습/적용 담당
   - problem/goal: 문서 요약/분류/초안 작성의 반복 시간 감소
   - actions: 사용 사례 정의, 프롬프트/데이터 처리 실험, 사람 검토 절차 설계, 결과 기록
   - tools: 생성형 AI 도구, 스프레드시트, Python(보조)
   - outcome: 일부 초안/분류 시간 단축, 검토 절차 정착
   - artifacts: 사용 사례 노트, 프롬프트/결과 예시, 검토 체크리스트
   - evidence:
     - source: note
       verification: partial
       confidence: low
   - notes: 진행 중, 가상 예시

### 2.11 수상/활동
- name: AX 해커톤 우수상
  issuer: 가상 주최
  date: 2026.09
  type: award
  description: AX/AI 업무 자동화 제안으로 우수상 수상 (가상)
  evidence: 수상 안내/결과 요약

## 3. 오늘 갱신/사용 상태 (2026-12-23, Day 3)

- 스키마(v0.2)와 가상 예시 페르소나(demo-001)를 정리했어요.
- 실제 프로필과 증거는 아직 미입력이에요. 현재는 구조 검증용 예시로만 사용해요.
- 13848 모의 계산에서 이 예시를 입력으로 썼고, 화면 설계/웹/배포/API 등은 '미확인'으로 남았어요.
- 실제 사용 시 프로필 버전/해시를 고정하고, 예시 데이터는 'example' 상태로 유지해요.
