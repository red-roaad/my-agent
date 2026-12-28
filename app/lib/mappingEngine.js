const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "..", "data", "mapping-rules.json");

function loadMapping() {
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  const data = JSON.parse(raw);
  const rules = data.rules
    .map((rule) => ({
      ...rule,
      regexes: (rule.patterns || []).map((pattern) => new RegExp(pattern, "i"))
    }))
    .sort((left, right) => right.priority - left.priority);
  return { ...data, rules, policy: data };
}

function normalizeText(text) {
  return String(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function criteriaFor(text, criteria) {
  const normalized = normalizeText(text);
  return Object.entries(criteria || {})
    .filter(([, keywords]) => keywords.some((keyword) => normalized.includes(String(keyword).toLowerCase())))
    .map(([key]) => key);
}

function buildEvidenceIndex(persona, criteria) {
  const items = [];

  (persona.skills || []).forEach((skill, index) => {
    const text = [skill.name, skill.usage, ...(skill.evidence || [])].filter(Boolean).join(" ");
    items.push({
      id: `skill:${index}`,
      kind: "skill",
      name: skill.name,
      text,
      type: "indirect",
      verification: "partial",
      confidence: "medium",
      level: skill.level,
      criteria: criteriaFor(text, criteria)
    });
  });

  (persona.experience || []).forEach((experience, index) => {
    const text = [
      experience.title,
      experience.role,
      experience.problem,
      ...(experience.actions || []),
      ...(experience.tools || []),
      experience.outcome,
      experience.metrics,
      ...(experience.artifacts || []),
      experience.collaboration_lessons
    ]
      .filter(Boolean)
      .join(" ");
    const evidence = (experience.evidence || [])[0] || {};
    items.push({
      id: `experience:${index}`,
      kind: "experience",
      name: experience.title,
      text,
      type: evidence.type || "self_report",
      verification: evidence.verification || "partial",
      confidence: evidence.confidence || "low",
      criteria: criteriaFor(text, criteria)
    });
  });

  (persona.general_capabilities || []).forEach((capability, index) => {
    const text = [capability.name, capability.evidence].filter(Boolean).join(" ");
    items.push({
      id: `capability:${index}`,
      kind: "capability",
      name: capability.name,
      text,
      type: "indirect",
      verification: "partial",
      confidence: "medium",
      level: capability.level,
      criteria: criteriaFor(text, criteria)
    });
  });

  return items;
}

function isStrong(item) {
  return item.type === "direct" && item.verification !== "unverified";
}

function capFor(item, caps) {
  if (item.verification === "verified") return caps.verified;
  if (item.type === "self_report") return caps.selfReport;
  if (item.verification === "partial") return caps.partial;
  return caps.adjacent;
}

function bestCap(items, caps) {
  if (!items.length) return 0;
  return Math.max(...items.map((item) => capFor(item, caps)));
}

function summarizeEvidence(item) {
  return {
    id: item.id,
    kind: item.kind,
    name: item.name,
    type: item.type,
    verification: item.verification,
    confidence: item.confidence
  };
}

function evaluateAspect(aspect, evidenceItems, caps) {
  const directCriteria = aspect.evidenceCriteria || [];
  const adjacentCriteria = aspect.adjacentCriteria || [];
  const direct = evidenceItems.filter(
    (item) => item.criteria.some((criterion) => directCriteria.includes(criterion)) && isStrong(item)
  );
  const adjacent =
    direct.length === 0
      ? evidenceItems.filter((item) => item.criteria.some((criterion) => adjacentCriteria.includes(criterion)))
      : [];

  if (direct.length) {
    return {
      ...aspect,
      match: "direct",
      fit: Math.min(aspect.fit, bestCap(direct, caps)),
      reason: "직접/부분 검증 증거가 있어요.",
      evidence: direct.slice(0, 3).map(summarizeEvidence)
    };
  }

  if (adjacent.length) {
    const fit = aspect.partialFit == null ? Math.round(Math.min(aspect.fit * 0.5, caps.adjacent) * 100) / 100 : aspect.partialFit;
    return {
      ...aspect,
      match: "partial",
      fit,
      reason: "직접 증거는 없고 인접 경험만 있어요.",
      evidence: adjacent.slice(0, 3).map(summarizeEvidence)
    };
  }

  return {
    ...aspect,
    match: "unknown",
    fit: null,
    reason: "매핑 규칙에 해당하는 증거를 찾지 못했어요.",
    evidence: []
  };
}

function findRule(requirement, rules) {
  const text = normalizeText(requirement.text);
  return rules.find((rule) => rule.regexes.some((regex) => regex.test(text))) || null;
}

function evaluateAspects(analysis, mapping, evidenceItems) {
  const aspects = [];
  const requirements = [...(analysis.required || []), ...(analysis.preferred || [])];

  for (const requirement of requirements) {
    const type = requirement.section === "preferred" ? "preferred" : "required";
    const rule = findRule(requirement, mapping.rules);

    if (!rule) {
      aspects.push({
        requirementId: requirement.id,
        requirementText: requirement.text,
        type,
        atomId: `${requirement.id}-unknown`,
        atomText: requirement.text,
        category: "general",
        share: 1,
        fit: null,
        match: "unknown",
        reason: "매핑 규칙이 없어서 점수를 추정하지 않았어요.",
        evidence: [],
        ruleId: null,
        ruleVersion: null,
        note: ""
      });
      continue;
    }

    for (const aspect of rule.aspects) {
      const evaluated = evaluateAspect(aspect, evidenceItems, mapping.fitCaps);
      aspects.push({
        requirementId: requirement.id,
        requirementText: requirement.text,
        type,
        atomId: aspect.id,
        atomText: aspect.text,
        category: aspect.category,
        share: aspect.share,
        fit: evaluated.fit,
        match: evaluated.match,
        reason: evaluated.reason,
        evidence: evaluated.evidence,
        ruleId: rule.id,
        ruleVersion: mapping.mappingVersion,
        note: aspect.note || ""
      });
    }
  }

  return aspects;
}

module.exports = { loadMapping, buildEvidenceIndex, evaluateAspects, criteriaFor };