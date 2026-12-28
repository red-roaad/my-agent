const { loadPersona } = require("./persona");
const { loadMapping, buildEvidenceIndex, evaluateAspects } = require("./mappingEngine");
const { computeScore, buildRecord } = require("./scoringEngine");

function companyDomainFit(persona, company) {
  if (!company) return null;
  const companyText = [company.business, company.product, company.technology, company.customers, company.trends]
    .filter(Boolean)
    .join(" ");
  const personaText = [
    ...(persona.domains || []),
    ...(persona.skills || []).map((skill) => skill.name),
    ...(persona.experience || []).map((experience) => experience.title)
  ]
    .filter(Boolean)
    .join(" ");
  const keywords = ["AI", "공공", "소프트웨어", "데이터", "자동화", "PM", "프로젝트", "R&D", "기획", "분석"];
  const hits = keywords.filter((keyword) => companyText.includes(keyword) && personaText.includes(keyword));
  const score = hits.length >= 4 ? 85 : hits.length >= 2 ? 70 : hits.length === 1 ? 50 : 25;
  return {
    score,
    hits,
    note: hits.length
      ? "페르소나 도메인/기술 키워드와 기업/도메인 텍스트가 일부 겹쳐요."
      : "직접 겹치는 키워드가 적어요. 미확인/보완 항목으로 봐 주세요."
  };
}

function workConditionAdvice(analysis, persona) {
  const jd = analysis.workConditions || {};
  const constraints = persona.constraints || {};
  const issues = [];
  const jdLocation = jd.location || "";
  const personaLocation = constraints.location || "";
  const hardConstraints = (constraints.hard_constraints || []).join(" ");

  if (jdLocation && personaLocation) {
    const personaSeoulGyeonggi = /(서울|경기)/.test(personaLocation);
    const jdDaejeon = /(대전)/.test(jdLocation);
    if (personaSeoulGyeonggi && jdDaejeon) {
      issues.push({
        type: "location",
        label: "근무지",
        jd: jdLocation,
        persona: personaLocation,
        note: "현재 선호 지역(서울/경기)과 대전이 달라요."
      });
    }
  }

  if (/원격|재택/.test(jdLocation) && /원격 전용 불가/.test(hardConstraints)) {
    issues.push({
      type: "work_mode",
      label: "근무 형태",
      jd: jdLocation,
      persona: constraints.work_mode || "",
      note: "프로필의 하드 제약과 충돌할 수 있어요."
    });
  }

  const jdType = jd.employmentType;
  const personaType = constraints.employment_type;
  if (jdType && personaType && jdType !== "unknown" && jdType !== personaType) {
    issues.push({
      type: "employment",
      label: "고용 형태",
      jd: jdType,
      persona: personaType,
      note: "고용 형태가 달라요."
    });
  }

  if (issues.length === 0) {
    return {
      type: "work_condition",
      result: "match",
      advice: "근무지/형태는 현재 프로필과 크게 어긋나지 않아요. 공고의 세부 조건은 채용 담당자에게 확인해 주세요.",
      issues
    };
  }

  return {
    type: "work_condition",
    result: "mismatch",
    advice: "근무지/형태가 현재 프로필의 선호와 맞지 않아 지원 비추천에 가까워요. 공고 조건과 가능 여부를 다시 확인해 주세요.",
    issues
  };
}

function evaluateMatch(job) {
  const persona = loadPersona();
  const analysis = job.analysis;
  const company = job.companyDomain || job.company_domain || null;
  const mapping = loadMapping();
  const evidenceItems = buildEvidenceIndex(persona, mapping.criteria);
  const aspects = evaluateAspects(analysis, mapping, evidenceItems);
  const scoring = computeScore(aspects, mapping, mapping.policy);
  const record = buildRecord({ scoring, analysis, persona, company, mapping });

  const workAdvice = workConditionAdvice(analysis, persona);
  const separateAdvice = [
    {
      type: "work_condition",
      result: workAdvice.result,
      label: "근무지/형태",
      jd: analysis.workConditions,
      persona: {
        location: persona.constraints.location,
        work_mode: persona.constraints.work_mode,
        employment_type: persona.constraints.employment_type
      },
      advice: workAdvice.advice,
      issues: workAdvice.issues
    }
  ];

  const nextActions = [];
  if (scoring.gate === "confirm_required") {
    nextActions.push("미확인 필수 요건의 증거를 보완해 주세요.");
  }
  if (scoring.gate === "fail") {
    nextActions.push("필수 요건 미충족으로 점수를 만들지 않았어요. 지원 여부를 별도로 검토해 주세요.");
  }
  if (scoring.unknowns.length) {
    nextActions.push("미확인/부분 충족 항목의 증거를 보완해 주세요.");
  }
  if (workAdvice.result === "mismatch") {
    nextActions.push("근무지/형태 제약을 채용 담당자에게 확인하고 지원 여부를 다시 판단해 주세요.");
  }
  nextActions.push("판정 결과와 JSONL 레코드를 저장한 뒤, 필요하면 프로필 버전/해시를 확인하고 다시 실행하세요.");

  return {
    jobId: job.id,
    profile: {
      profile_id: persona.profile_id,
      version: persona.version,
      hash: persona._hash,
      mock: Boolean(persona.mock),
      status: persona.status || "unknown"
    },
    companyDomain: company,
    companyDomainFit: companyDomainFit(persona, company),
    gate: scoring.gate,
    score: scoring.score,
    scoreMin: scoring.scoreMin,
    scoreMax: scoring.scoreMax,
    scoreBand: scoring.scoreBand,
    judgment: scoring.scoreBand,
    confidence: scoring.confidence,
    categories: scoring.categories,
    aspects: scoring.aspects,
    requirements: scoring.requirements,
    unknowns: scoring.unknowns,
    uncertainties: scoring.uncertainties,
    coverage: scoring.coverage,
    policyVersion: mapping.policyVersion,
    mappingVersion: mapping.mappingVersion,
    separateAdvice,
    nextActions,
    record
  };
}

module.exports = { evaluateMatch, CATEGORIES: loadMapping().categories };