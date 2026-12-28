const BUSINESS_GROUPS = [
  ["AI·데이터", /\bAI\b|생성형|머신러닝|\bML\b|데이터/],
  ["공공·정부", /공공|정부지원|정부|지자체|공공기관/],
  ["소프트웨어·IT 서비스", /소프트웨어|\bSW\b|IT 서비스|\bIT\b|플랫폼|앱|웹/],
  ["R&D·연구", /R&D|연구개발|연구 개발/],
  ["통신·금융", /통신|금융|은행|보험|본인확인/],
  ["콘텐츠/미디어", /콘텐츠|미디어|방송|출판/]
];

const PRODUCT_GROUPS = [
  ["서비스/프로젝트 기획", /기획|\bPM\b|프로덕트|프로젝트/],
  ["플랫폼/커뮤니티/워크플로우", /플랫폼|커뮤니티|워크플로우|시스템/],
  ["PoC/R&D 과제", /PoC|R&D|과제|연구개발/],
  ["가입/개통/본인확인 서비스", /가입|개통|본인확인|통신/],
  ["데이터/분석 서비스", /데이터|분석|지표/],
  ["디지털 서비스", /디지털/]
];

const TECHNOLOGY_GROUPS = [
  ["PM/요구사항 관리", /\bPM\b|프로젝트 관리|요구사항|일정|산출물|이해관계자/],
  ["데이터/지표 분석", /데이터|분석|지표|KPI/],
  ["업무 자동화/워크플로우", /자동화|워크플로우|시스템|연동/],
  ["협업툴", /Notion|Jira|GitHub|Slack|협업툴/],
  ["AI/생성형", /\bAI\b|생성형|머신러닝|\bML\b/],
  ["보안/개인정보/규제", /보안|개인정보|규제|컴플라이언스/],
  ["API/시스템", /API|시스템/]
];

const CUSTOMER_GROUPS = [
  ["공공·기관", /공공|정부|지자체|공공기관|기관/],
  ["기업/B2B", /기업|B2B|사업자/],
  ["고객/사용자", /고객|사용자|이용자/],
  ["개인/소비자", /개인|소비자/],
  ["현업/내부 조직", /현업|내부 조직|운영팀/],
  ["통신사/금융", /통신사|통신|금융|은행/]
];

const TREND_GROUPS = [
  ["AI/생성형", /\bAI\b|생성형|머신러닝|\bML\b/],
  ["AX/디지털 전환", /\bAX\b|디지털 전환|전환/],
  ["업무 자동화", /자동화|워크플로우/],
  ["데이터/분석", /데이터|분석|지표/],
  ["R&D/공공 과제", /R&D|공공|정부지원|과제/],
  ["보안/개인정보/규제", /보안|개인정보|규제/],
  ["클라우드/연동", /클라우드|연동|시스템/],
  ["본인확인/비대면 채널", /본인확인|비대면|셀프/],
  ["서비스 기획/정책 설계", /기획|정책|화면 정의/],
  ["기존 서비스 전환/통합", /전환|통합/]
];

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function labels(groups, text) {
  return unique(groups.filter(([, pattern]) => pattern.test(text)).map(([label]) => label));
}

function extractCompanyDomain({ analysis = {}, jdText = "", fetchMeta = null } = {}) {
  const title = fetchMeta?.jobPosting?.title || "";
  const analysisText = [
    analysis.summary?.join(" "),
    ...(analysis.required || []).map((item) => item.text),
    ...(analysis.preferred || []).map((item) => item.text),
    analysis.workConditions?.raw?.join(" ")
  ].filter(Boolean).join("\n");
  const text = [title, jdText, analysisText].filter(Boolean).join("\n");
  const has = (pattern) => pattern.test(text);

  const businessLabels = labels(BUSINESS_GROUPS, text);
  const productLabels = labels(PRODUCT_GROUPS, text);
  const technologyLabels = labels(TECHNOLOGY_GROUPS, text);
  const customerLabels = labels(CUSTOMER_GROUPS, text);
  const trendLabels = labels(TREND_GROUPS, text);

  const business = businessLabels.length ? businessLabels.join(" / ") : "미확인";
  const product = productLabels.length ? productLabels.join(" / ") : "미확인";
  const technology = technologyLabels.length ? technologyLabels.join(" / ") : "미확인";
  const customers = customerLabels.length ? customerLabels.join(" / ") : "미확인";
  const trends = trendLabels.length ? trendLabels.join(" / ") : "미확인";

  const unknowns = [];
  if (business === "미확인") unknowns.push("사업/분야: 미확인");
  if (product === "미확인") unknowns.push("제품/서비스: 미확인");
  if (technology === "미확인") unknowns.push("기술/도메인: 미확인");
  if (customers === "미확인") unknowns.push("고객/시장: 미확인");
  if (trends === "미확인") unknowns.push("최근 동향: 미확인");
  unknowns.push("구체적 회사명/조직 문화는 미확인");

  const sources = text.trim()
    ? ["JD 분석 결과", "JD 원문 키워드", "규칙 기반 키워드 추출"]
    : ["미확인"];

  return {
    business,
    product,
    technology,
    customers,
    trends,
    unknowns,
    sources,
    method: "rule-based keyword extraction"
  };
}

module.exports = { extractCompanyDomain };