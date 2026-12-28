const crypto = require("crypto");

const NOISE = [
  "상세 정보 더 보기",
  "기술 스택 • 툴",
  "기술 스택",
  "태그",
  "채용 정보",
  "회사 소개",
  "메인이동",
  "공고 정보"
];

const SECTION_ALIASES = [
  { key: "workConditions", patterns: ["근무 조건", "근무조건", "근무 형태", "근무형태", "근무지"] },
  { key: "preferred", patterns: ["우대 사항", "우대사항", "우대", "선호 사항"] },
  { key: "education", patterns: ["학력 사항", "학력", "학력/자격"] },
  { key: "qualifications", patterns: ["자격 요건", "자격요건", "자격 요건", "자격", "필수 요건", "요구사항"] },
  { key: "work", patterns: ["담당 업무", "업무 사항", "수행 업무", "주요 업무", "주요업무", "업무"] }
];

const BARE_HEADINGS = new Set([
  "담당 업무",
  "업무 사항",
  "수행 업무",
  "주요 업무",
  "주요업무",
  "자격 요건",
  "자격요건",
  "필수 요건",
  "요구사항",
  "우대 사항",
  "우대사항",
  "학력 사항",
  "학력",
  "근무 조건",
  "근무조건",
  "근무 형태",
  "근무형태",
  "근무지"
]);

const HEADING_RE = /^#{1,4}\s+(.+?)\s*$/;

function normalizeText(text) {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .trim();
}

function stripBullet(line) {
  return line
    .replace(/^\s*(?:[-*•·]\s*)+/, "")
    .replace(/^\s*(?:\d+[.)])\s+/, "")
    .trim();
}

function isHeading(line) {
  const match = HEADING_RE.exec(line.trim());
  if (match) return match[1];
  const trimmed = line.trim();
  if (BARE_HEADINGS.has(trimmed)) return trimmed;
  if (!trimmed || trimmed.includes("|") || trimmed.includes(":") || trimmed.includes("：")) {
    return null;
  }
  const colon = trimmed.split(/[:：]/)[0].trim();
  return SECTION_ALIASES.some((entry) =>
    entry.patterns.some((pattern) => colon === pattern || colon.startsWith(`${pattern}:`))
  ) ? colon : null;
}

function sectionKey(title) {
  const normalized = String(title || "").trim();
  const entry = SECTION_ALIASES.find((item) =>
    item.patterns.some((pattern) => normalized === pattern || normalized.startsWith(`${pattern}:`))
  );
  return entry ? entry.key : "body";
}

function isNoise(line) {
  const text = stripBullet(line);
  if (!text) return true;
  return NOISE.includes(text) || NOISE.some((item) => text === item);
}

function parseWorkConditions(lines) {
  const raw = lines.map(stripBullet).filter(Boolean);
  let location = null;
  let employmentType = null;

  for (const line of raw) {
    const locationMatch = /(?:근무지|근무 위치)\s*[:：]\s*(.+)/.exec(line);
    if (locationMatch) location = locationMatch[1].trim();
    const typeMatch = /(?:근무 형태|고용 형태|고용형태)\s*[:：]\s*(.+)/.exec(line);
    if (typeMatch) {
      const value = typeMatch[1].trim();
      if (/상근|상주/.test(value)) employmentType = "full_time";
      else if (/계약/.test(value)) employmentType = "contract";
      else if (/인턴/.test(value)) employmentType = "intern";
      else if (/원격|재택/.test(value)) employmentType = "remote";
      else employmentType = "unknown";
    }
  }

  return { raw, location, employmentType };
}

function analyzeJD(text, options = {}) {
  const normalized = normalizeText(text);
  const source = options.source || "user input";
  const inputType = options.inputType || "text";
  const contentKey = crypto.createHash("sha256").update(normalized).digest("hex");
  const inputKey = options.inputKey || contentKey;
  const fetchMeta = options.fetch || null;
  const emptyMessage = options.emptyMessage || "JD 텍스트가 비어 있어요. 공고 본문을 입력해 주세요.";

  if (!normalized) {
    return {
      status: "failure",
      inputType,
      source,
      inputKey,
      contentKey,
      fetch: fetchMeta,
      summary: [],
      required: [],
      preferred: [],
      education: [],
      workConditions: { raw: [], location: null, employmentType: null },
      notes: [emptyMessage],
      missingSections: ["전체"]
    };
  }

  const lines = normalized.split("\n");
  const sections = new Map();
  let current = "body";
  sections.set(current, []);

  for (const rawLine of lines) {
    const heading = isHeading(rawLine);
    if (heading) {
      current = sectionKey(heading);
      if (!sections.has(current)) sections.set(current, []);
      continue;
    }
    if (!sections.has(current)) sections.set(current, []);
    sections.get(current).push(rawLine);
  }

  const collect = (key) =>
    (sections.get(key) || [])
      .map(stripBullet)
      .map((line) => line.trim())
      .filter((line) => line && !isNoise(line));

  const work = collect("work");
  const qualifications = collect("qualifications");
  const preferred = collect("preferred");
  const education = collect("education");
  const workLines = collect("workConditions");
  const body = collect("body");

  const requiredTexts = [...work, ...qualifications];
  const required = requiredTexts.map((text, index) => ({
    id: `R${index + 1}`,
    text,
    section: index < work.length ? "work" : "qualifications",
    source
  }));

  const preferredItems = preferred.map((text, index) => ({
    id: `P${index + 1}`,
    text,
    section: "preferred",
    source
  }));

  const workConditions = parseWorkConditions(workLines);
  const missingSections = [];
  if (!work.length && !qualifications.length) missingSections.push("담당 업무/자격 요건");
  if (!preferred.length) missingSections.push("우대 사항");
  if (!workLines.length) missingSections.push("근무 조건");
  if (options.postingDetail && !work.length) missingSections.push("담당 업무");

  let status = "failure";
  // Some boards publish no preferences. Keep this visible in missingSections.
  const optionalOnly = options.postingDetail && missingSections.every(name => name === "우대 사항");
  if (required.length > 0) status = !missingSections.length || optionalOnly ? "success" : "partial";

  const summary = [];
  if (work.length) {
    summary.push(`핵심 업무: ${work.slice(0, 2).join(" / ")}`);
  } else if (qualifications.length) {
    summary.push(`핵심 요건: ${qualifications.slice(0, 2).join(" / ")}`);
  }
  if (preferred.length) {
    summary.push(`우대: ${preferred.slice(0, 2).join(" / ")}`);
  } else if (status !== "failure") {
    summary.push("우대 사항이 명시적으로 보이지 않아요.");
  }
  if (summary.length > 2) summary.length = 2;

  const notes = [];
  if (body.length && !work.length && !qualifications.length) {
    notes.push(
      options.inputType === "url"
        ? "공고 본문에서 담당 업무/자격 요건/우대 사항 섹션을 찾지 못했어요. 로그인/추가 로딩/수동 입력이 필요할 수 있어요."
        : "제목 없이 본문이 있어 요구 사항으로 해석했어요. 원문 확인이 필요해요."
    );
  }
  if (missingSections.length) notes.push(`누락/미확인 섹션: ${missingSections.join(", ")}`);
  if (!education.length) notes.push("학력 항목은 명시되지 않았어요(선택 항목).");
  notes.push("점수/판정은 포함하지 않아요.");

  return {
    status,
    inputType,
    source,
    inputKey,
    contentKey,
    fetch: fetchMeta,
    summary,
    required,
    preferred: preferredItems,
    education: education.map((text) => ({ id: `E${education.indexOf(text) + 1}`, text, section: "education" })),
    workConditions,
    workSections: work.length > 0,
    notes,
    missingSections,
    processedAt: new Date().toISOString()
  };
}

module.exports = { analyzeJD, normalizeText };