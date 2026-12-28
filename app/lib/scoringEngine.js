function round1(value) {
  return Math.round(value * 10) / 10;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function buildRequirements(aspects) {
  const map = new Map();

  for (const aspect of aspects) {
    if (!map.has(aspect.requirementId)) {
      map.set(aspect.requirementId, {
        requirementId: aspect.requirementId,
        requirementText: aspect.requirementText,
        type: aspect.type,
        aspects: []
      });
    }
    map.get(aspect.requirementId).aspects.push(aspect);
  }

  return [...map.values()];
}

function categoryLabel(mapping, key) {
  const category = (mapping.categories || []).find((item) => item.key === key);
  return category ? category.label : key === "general" ? "일반/미매핑" : key;
}

function computeScore(aspects, mapping, policy) {
  const requirements = buildRequirements(aspects);
  const requiredCount = requirements.filter((item) => item.type === "required").length;
  const preferredCount = requirements.filter((item) => item.type === "preferred").length;

  const weighted = [];
  for (const requirement of requirements) {
    const baseWeight =
      requirement.type === "required"
        ? policy.requiredWeight / requiredCount
        : policy.preferredWeight / preferredCount;
    const shareSum = requirement.aspects.reduce((sum, aspect) => sum + aspect.share, 0) || 1;

    for (const aspect of requirement.aspects) {
      weighted.push({
        ...aspect,
        weight: round2(baseWeight * (aspect.share / shareSum)),
        shareNormalized: round2(aspect.share / shareSum)
      });
    }
  }

  const known = weighted.filter((aspect) => aspect.fit !== null);
  const unknown = weighted.filter((aspect) => aspect.fit === null);
  const knownWeight = known.reduce((sum, aspect) => sum + aspect.weight, 0);
  const unknownWeight = unknown.reduce((sum, aspect) => sum + aspect.weight, 0);
  const knownContribution = known.reduce((sum, aspect) => sum + aspect.weight * aspect.fit, 0);

  const requiredAspects = weighted.filter((aspect) => aspect.type === "required");
  const hasUnknown = requiredAspects.some((aspect) => aspect.match === "unknown");
  const hasZero = requiredAspects.some((aspect) => aspect.match !== "unknown" && Number(aspect.fit) === 0);
  const hasPartial = requiredAspects.some((aspect) => aspect.match === "partial");

  let gate;
  if (hasUnknown) gate = "confirm_required";
  else if (hasZero) gate = "fail";
  else if (hasPartial) gate = "conditional_pass";
  else gate = "pass";

  let score = null;
  if (gate === "pass" || gate === "conditional_pass") {
    score =
      unknown.length > 0
        ? round2(knownContribution + unknownWeight / 2)
        : round2(knownWeight > 0 ? (knownContribution / knownWeight) * 100 : null);
  }
  const scale = score !== null && knownContribution > 0 ? score / knownContribution : 1;

  const categoryKeys = [...new Set(weighted.map((aspect) => aspect.category))];
  const categories = categoryKeys.map((key) => {
    const items = weighted.filter((aspect) => aspect.category === key);
    const knownItems = items.filter((aspect) => aspect.fit !== null);
    const itemWeight = items.reduce((sum, aspect) => sum + aspect.weight, 0);
    const itemKnownWeight = knownItems.reduce((sum, aspect) => sum + aspect.weight, 0);
    const rawContribution = knownItems.reduce((sum, aspect) => sum + aspect.weight * aspect.fit, 0);
    const contribution = rawContribution * scale;
    const fit = itemKnownWeight > 0 ? (knownItems.reduce((sum, aspect) => sum + aspect.weight * aspect.fit, 0) / itemKnownWeight) * 100 : null;

    return {
      key,
      label: categoryLabel(mapping, key),
      weight: round1(itemWeight),
      fit: round1(fit),
      contribution: round2(contribution),
      missed: round1(Math.max(0, itemWeight - contribution)),
      aspects: items.map((aspect) => ({ ...aspect }))
    };
  });

  if (score !== null && categories.length) {
    const sum = categories.reduce((total, category) => total + category.contribution, 0);
    const residual = round2(score - sum);
    categories[categories.length - 1].contribution = round2(categories[categories.length - 1].contribution + residual);
  }

  const scoreMin = score === null ? round2(knownContribution) : unknown.length > 0 ? round2(knownContribution) : score;
  const scoreMax = score === null ? round2(knownContribution + unknownWeight) : unknown.length > 0 ? round2(knownContribution + unknownWeight) : score;

  let scoreBand;
  if (score === null) scoreBand = gate === "fail" ? "unfit" : "hold_pending";
  else {
    const band = policy.bands.find((item) => score >= item.min);
    scoreBand = band ? band.band : "unfit";
  }

  const unknowns = unknown.map(
    (aspect) => `${aspect.requirementId} ${aspect.atomText}: ${aspect.reason}`
  );
  const uncertainties = known
    .filter((aspect) => aspect.match === "partial")
    .map((aspect) => `${aspect.requirementId} ${aspect.atomText}: 부분 충족 — ${aspect.reason}`);

  const confidence =
    unknown.length > 0 || uncertainties.length > 0
      ? "medium"
      : weighted.every((aspect) => aspect.match === "direct")
        ? "high"
        : "medium";

  return {
    requirements,
    aspects: weighted,
    categories,
    gate,
    score,
    scoreBand,
    scoreMin,
    scoreMax,
    scoreKnown: score,
    coverage: round1((knownWeight / 100) * 100),
    unknowns,
    uncertainties,
    confidence
  };
}

function buildRecord({ scoring, analysis, persona, company, mapping }) {
  const { requirements, aspects, categories, gate, score, scoreMin, scoreMax, unknowns, uncertainties, confidence } = scoring;

  return {
    schema_version: 2,
    record_type: "fit_judgment",
    input_key: analysis.inputKey,
    profile_version: persona.version,
    profile_hash: persona._hash,
    company_domain_key: company
      ? require("crypto").createHash("sha256").update(JSON.stringify(company)).digest("hex")
      : null,
    policy_version: mapping.policyVersion,
    mapping_version: mapping.mappingVersion,
    gate,
    score,
    score_min: scoreMin,
    score_max: scoreMax,
    score_band: score === null ? (gate === "fail" ? "unfit" : "hold_pending") : scoring.scoreBand,
    judgment: score === null ? (gate === "fail" ? "unfit" : "hold_pending") : scoring.scoreBand,
    status: gate === "confirm_required" ? "needs_review" : "saved",
    created_at: new Date().toISOString(),
    confidence,
    evidence_refs: aspects
      .filter((aspect) => aspect.evidence.length)
      .map((aspect) => `${aspect.requirementId} ${aspect.atomText}: ${aspect.evidence.map((item) => `${item.id}/${item.verification}`).join(", ")}`),
    unknowns,
    uncertainties,
    weight_reason:
      "필수 85/우대 15, 요구사항별 동일 가중, 범주 비중으로 분배; 미확인은 0으로 단정하지 않음",
    contribution: Object.fromEntries(
      categories.map((category) => [
        category.key,
        {
          weight: category.weight,
          fit: category.fit,
          contribution: category.contribution,
          missed: category.missed
        }
      ])
    ),
    missed: Object.fromEntries(categories.map((category) => [category.key, category.missed])),
    requirements: requirements.map((requirement) => ({
      requirementId: requirement.requirementId,
      requirementText: requirement.requirementText,
      type: requirement.type,
      aspects: requirement.aspects.map((aspect) => ({
        atomId: aspect.atomId,
        atomText: aspect.atomText,
        category: aspect.category,
        share: aspect.share,
        weight: aspect.weight,
        match: aspect.match,
        fit: aspect.fit,
        ruleId: aspect.ruleId,
        ruleVersion: aspect.ruleVersion,
        evidence: aspect.evidence,
        reason: aspect.reason,
        note: aspect.note
      }))
    })),
    mock: true,
    data_status: "mock"
  };
}

module.exports = { computeScore, buildRecord };