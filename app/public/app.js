const state = {
  jobId: null,
  analysis: null,
  persona: null,
  company: null,
  result: null,
  record: null
};

const $ = (id) => document.getElementById(id);

function currentMode() {
  return document.querySelector(".mode-btn.active")?.dataset.mode || "text";
}

function updateAnalyzeState() {
  const mode = currentMode();
  const value = mode === "url" ? $("jdUrl").value.trim() : $("jdText").value.trim();
  $("analyzeBtn").disabled = !value;
}

function setMode(mode) {
  const next = mode === "url" ? "url" : "text";
  document.querySelectorAll(".mode-btn").forEach((button) => {
    const active = button.dataset.mode === next;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", active ? "true" : "false");
  });
  $("textInputWrap").classList.toggle("hidden", next !== "text");
  $("urlInputWrap").classList.toggle("hidden", next === "text");
  updateAnalyzeState();
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function setStatus(element, message, type = "") {
  if (!element) return;
  element.textContent = message || "";
  element.className = "status" + (type ? ` ${type}` : "");
}

function setBadge(id, text, tone = "ghost") {
  const element = $(id);
  if (!element) return;
  element.textContent = text;
  element.className = `badge ${tone}`;
}

function gateLabel(gate) {
  return {
    pass: "통과",
    conditional_pass: "조건부 통과",
    fail: "불가",
    confirm_required: "확인 필요"
  }[gate] || gate;
}

function bandLabel(band) {
  return {
    fit: "적합",
    partial_fit: "부분 적합",
    unfit: "부적합",
    hold_pending: "보류"
  }[band] || band;
}

function matchTag(match) {
  const className = match === "direct" ? "direct" : match === "partial" ? "partial" : "unknown";
  return `<span class="tag ${className}">${esc(match)}</span>`;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || data.message || `요청이 실패했어요 (${response.status})`);
    error.data = data;
    throw error;
  }
  return data;
}

function markStep(activeNumber) {
  for (let index = 1; index <= 3; index += 1) {
    $(`stepMarker${index}`).classList.toggle("active", index === activeNumber);
  }
}

async function loadSample() {
  try {
    setMode("text");
    setStatus($("status1"), "샘플 공고를 불러오는 중이에요.", "warn");
    const data = await api("/api/samples/jd-demo");
    $("jdText").value = data.text;
    updateAnalyzeState();
    setStatus($("status1"), "샘플 공고를 채웠어요. 내용을 확인한 뒤 분석을 눌러 주세요.", "success");
  } catch (error) {
    setStatus($("status1"), error.message, "error");
  }
}

function fetchNote(analysis) {
  if (!analysis.fetch) return "";
  const posting = analysis.fetch.jobPosting;
  const postingLine = posting
    ? `<br>JSON-LD JobPosting: ${esc(posting.title || "제목 없음")}${posting.company ? ` · ${esc(posting.company)}` : ""}`
    : "";
  if (analysis.fetch.ok) {
    const warnings = (analysis.fetch.warnings || []).filter(w => w !== "JS 렌더링");
    const modeLabel = analysis.fetch.mode === "js" ? "JS 렌더링" : analysis.fetch.mode;
    const warningText = warnings.length ? ` · ${warnings.map(esc).join(", ")}` : "";
    return `<p class="note good">수집: ${esc(modeLabel)} · ${analysis.fetch.bytes} bytes · ${analysis.fetch.ms}ms${warningText}<br>최종 URL: ${esc(analysis.fetch.finalUrl)}${postingLine}</p>`;
  }
  const warnings = (analysis.fetch.warnings || []).filter((item) => !String(item).startsWith("리다이렉트"));
  return `<p class="note bad">수집 실패: ${esc(analysis.fetch.error)}${warnings.length ? `<br>${esc(warnings.join(" · "))}` : ""}</p>`;
}

function renderAnalysis(analysis) {
  const result = $("analysisResult");
  result.classList.remove("hidden");

  const statusTone = analysis.status === "success" ? "good" : analysis.status === "partial" ? "warn" : "bad";
  const statusText = analysis.status === "success" ? "성공" : analysis.status === "partial" ? "부분" : "실패";
  const required = analysis.required || [];
  const preferred = analysis.preferred || [];
  const education = analysis.education || [];
  const work = analysis.workConditions || {};

  const requiredItems = required.length
    ? required.map((item) => `<li><strong>${esc(item.id)}</strong> ${esc(item.text)} <span class="tag">${esc(item.section)}</span></li>`).join("")
    : `<li>요구 사항이 확인되지 않았어요.</li>`;
  const preferredItems = preferred.length
    ? preferred.map((item) => `<li><strong>${esc(item.id)}</strong> ${esc(item.text)}</li>`).join("")
    : `<li>우대 사항이 명시적으로 보이지 않아요.</li>`;
  const educationItems = education.length
    ? education.map((item) => `<li>${esc(item.text)}</li>`).join("")
    : `<li>학력이 명시되지 않았어요.</li>`;
  const workConditionText = [
    work.location ? `근무지: ${esc(work.location)}` : "",
    work.employmentType ? `고용 형태: ${esc(work.employmentType)}` : "",
    ...(work.raw || []).map((line) => `원문: ${esc(line)}`)
  ].filter(Boolean).join("<br>") || "근무 조건이 명시되지 않았어요.";

  result.innerHTML = `
    <div class="result-head">
      <div>
        <h3>JD 분석 결과</h3>
        <p class="hint">${esc(analysis.source)} · ${esc(analysis.inputType)}</p>
      </div>
      <span class="badge ${statusTone === "good" ? "" : statusTone === "warn" ? "warn" : "bad"}">${statusText}</span>
    </div>
    <p class="note ${analysis.status === "success" ? "good" : analysis.status === "partial" ? "warn" : "bad"}">
      ${analysis.status === "success"
        ? "JD 분석이 성공했어요. 점수/판정은 다음 단계에서 만들어요."
        : analysis.status === "partial"
          ? "일부 블록/근거가 비어 있어 부분 분석이에요. 다음 단계로 진행하기 전에 누락 항목을 확인해 주세요."
          : "JD 분석에 실패했어요. 다음 단계로 진행하지 않아요."}
    </p>
    ${fetchNote(analysis)}
    <h4>요약</h4>
    <ul>${analysis.summary.map((line) => `<li>${esc(line)}</li>`).join("") || "<li>요약이 없어요.</li>"}</ul>
    <h4>담당 업무/자격 요건 (${required.length})</h4>
    <ul>${requiredItems}</ul>
    <h4>우대 사항 (${preferred.length})</h4>
    <ul>${preferredItems}</ul>
    <h4>학력/자격</h4>
    <ul>${educationItems}</ul>
    <h4>근무 조건</h4>
    <p>${workConditionText}</p>
    ${analysis.missingSections && analysis.missingSections.length ? `<h4>누락/미확인</h4><ul>${analysis.missingSections.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>` : ""}
    ${analysis.notes && analysis.notes.length ? `<h4>메모</h4><ul>${analysis.notes.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>` : ""}
  `;
}

async function analyze() {
  const mode = currentMode();
  let payload;

  if (mode === "url") {
    const url = $("jdUrl").value.trim();
    if (!url) {
      setStatus($("status1"), "JD URL을 입력해 주세요.", "error");
      return;
    }
    payload = { inputType: "url", url };
  } else {
    const text = $("jdText").value.trim();
    if (!text) {
      setStatus($("status1"), "JD 텍스트를 입력해 주세요.", "error");
      return;
    }
    payload = { jdText: text };
  }

  $("analyzeBtn").disabled = true;
  setStatus($("status1"), "JD를 분석하는 중이에요...", "warn");

  try {
    const data = await api("/api/jobs", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    state.jobId = data.jobId;
    state.analysis = data.analysis;
    state.persona = data.persona;
    state.company = null;
    state.result = null;
    state.record = null;

    renderAnalysis(data.analysis);

    if (data.analysis.status === "success") {
      $("card2").disabled = false;
      $("card3").disabled = true;
      $("matchBtn").disabled = true;
      setBadge("badge1", "성공", "good");
      setBadge("badge2", "대기", "ghost");
      setBadge("badge3", "대기", "ghost");
      markStep(2);
      setStatus($("status1"), "JD 분석이 성공했어요. 기업/도메인 입력으로 넘어가세요.", "success");
      renderPersona(data.persona);
      $("status2").textContent = "";
      $("status3").textContent = "";
      $("result").classList.add("hidden");
      $("personaCard").classList.remove("hidden");
      if (data.companyDomain) {
        fillCompanyFields(data.companyDomain);
        setStatus($("status2"), "STEP1 결과로 필수 항목을 채웠어요. 내용을 확인한 뒤 저장해 주세요.", "success");
      } else {
        setStatus($("status2"), "STEP1 결과로 채울 기업/도메인 정보를 만들지 못했어요. 직접 입력해 주세요.", "warn");
      }
    } else {
      $("card2").disabled = true;
      $("card3").disabled = true;
      $("matchBtn").disabled = true;
      setBadge("badge1", "실패", "bad");
      setBadge("badge2", "대기", "ghost");
      setBadge("badge3", "대기", "ghost");
      markStep(1);
      setStatus($("status1"), "JD 분석이 실패/부분 상태라 다음 단계로 진행하지 않아요.", "error");
    }
  } catch (error) {
    setStatus($("status1"), error.message, "error");
  } finally {
    updateAnalyzeState();
  }
}

function renderPersona(persona) {
  if (!persona) return;
  const skills = (persona.skills || []).map((skill) => `${esc(skill.name)} (${esc(skill.level)})`).join("</li><li>");
  const experiences = (persona.experience || []).map((experience) => esc(experience.title)).join("</li><li>");
  const constraints = persona.constraints || {};
  const constraintText = [
    constraints.location,
    constraints.work_mode,
    constraints.employment_type,
    ...(constraints.hard_constraints || [])
  ].filter(Boolean).map((item) => esc(item)).join(" / ");

  $("personaCard").innerHTML = `
    <h3>페르소나 프로필</h3>
    <div class="persona-meta">
      <span class="badge">${esc(persona.profile_id)}</span>
      <span class="badge">v${esc(persona.version)}</span>
      <span class="badge">${persona.mock ? "모의 데이터" : esc(persona.status || "실제 데이터")}</span>
      <span class="badge">${esc((persona.profile_hash || "").slice(0, 12))}...</span>
    </div>
    <p class="hint">${esc(persona.description || "")}</p>
    <h4>기술/도구</h4>
    <ul class="persona-list">${skills ? `<li>${skills}</li>` : "<li>없음</li>"}</ul>
    <h4>경험/성과</h4>
    <ul class="persona-list">${experiences ? `<li>${experiences}</li>` : "<li>없음</li>"}</ul>
    <h4>선호/제약</h4>
    <p class="hint">${constraintText || "입력 없음"}</p>
    <p class="hint">${esc(persona.notes || "")}</p>
  `;
  $("personaCard").classList.remove("hidden");
}

function fillCompanyFields(company) {
  if (!company) return false;
  $("business").value = company.business || "미확인";
  $("product").value = company.product || "미확인";
  $("technology").value = company.technology || "미확인";
  $("customers").value = company.customers || "미확인";
  $("trends").value = company.trends || "미확인";
  const lines = [
    ...(company.unknowns || []).map((item) => `미확인: ${item}`),
    ...(company.sources || []).map((item) => `출처: ${item}`)
  ];
  $("unknowns").value = lines.join("\n");
  return true;
}

async function loadCompanySample() {
  try {
    setStatus($("status2"), "샘플 기업/도메인을 불러오는 중이에요.", "warn");
    const data = await api("/api/samples/company-demo");
    const company = data.companyDomain;
    if (fillCompanyFields(company)) {
      setStatus($("status2"), "샘플을 채웠어요. 내용을 확인한 뒤 저장해 주세요.", "success");
    } else {
      setStatus($("status2"), "샘플 기업/도메인 정보를 찾지 못했어요.", "error");
    }
  } catch (error) {
    setStatus($("status2"), error.message, "error");
  }
}

function collectCompany() {
  const lines = $("unknowns").value.split("\n").map((line) => line.trim()).filter(Boolean);
  const isSource = (line) => /^(출처|source)\s*[:/-]/i.test(line);
  const unknowns = lines
    .filter((line) => !isSource(line))
    .map((line) => line.replace(/^(미확인|출처)\s*[:/-]\s*/, "").trim())
    .filter(Boolean);
  const sources = lines
    .filter(isSource)
    .map((line) => line.replace(/^(출처|source)\s*[:/-]\s*/i, "").trim());
  return {
    business: $("business").value.trim(),
    product: $("product").value.trim(),
    technology: $("technology").value.trim(),
    customers: $("customers").value.trim(),
    trends: $("trends").value.trim(),
    unknowns,
    sources: sources.length ? sources : ["JD 분석/원문 키워드"]
  };
}

async function saveCompany() {
  if (!state.jobId) {
    setStatus($("status2"), "먼저 JD 분석을 완료해 주세요.", "error");
    return;
  }

  const company = collectCompany();
  if (!company.business || !company.product || !company.technology || !company.customers || !company.trends) {
    setStatus($("status2"), "필수 항목(사업/분야, 제품/서비스, 기술/도메인, 고객/시장, 최근 동향)을 채워 주세요.", "error");
    return;
  }

  try {
    setStatus($("status2"), "기업/도메인을 저장하는 중이에요...", "warn");
    const data = await api(`/api/jobs/${state.jobId}/company`, {
      method: "POST",
      body: JSON.stringify({ companyDomain: company })
    });
    state.company = data.companyDomain;
    $("card3").disabled = false;
    $("matchBtn").disabled = false;
    setBadge("badge2", "저장됨", "good");
    setBadge("badge3", "대기", "ghost");
    markStep(3);
    setStatus($("status2"), "기업/도메인을 저장했어요. 이제 적합도 판정이 가능해요.", "success");
  } catch (error) {
    setStatus($("status2"), error.message, "error");
  }
}

function renderResult(result) {
  const resultEl = $("result");
  resultEl.classList.remove("hidden");
  const score = result.score;
  const band = result.scoreBand || "hold_pending";
  const isHold = score === null;
  const bandTone = band === "fit" ? "fit" : band === "partial_fit" ? "partial_fit" : band === "unfit" ? "unfit" : "hold_pending";
  const noteTone = isHold ? "warn" : result.gate === "fail" ? "bad" : "good";
  const rangeText = result.scoreMin != null && result.scoreMax != null && result.scoreMin !== result.scoreMax
    ? `<span class="hint">범위 ${result.scoreMin}~${result.scoreMax}</span>`
    : "";
  const coverageText = result.coverage != null && result.coverage < 100
    ? `<span class="hint">커버리지 ${result.coverage}%</span>`
    : "";

  const categoryRows = result.categories.map((category) => `
    <tr>
      <td>${esc(category.label)}</td>
      <td class="numeric">${category.weight}</td>
      <td class="numeric">${category.fit == null ? "—" : Number(category.fit).toFixed(1)}</td>
      <td class="numeric">${category.contribution}</td>
      <td class="numeric">${category.missed}</td>
    </tr>
  `).join("");

  const aspectRows = result.aspects.map((aspect) => `
    <tr>
      <td>${esc(aspect.type === "preferred" ? "우대" : "필수")}</td>
      <td>
        <strong>${esc(aspect.requirementId)}</strong> ${esc(aspect.requirementText)}
        <div class="hint">원자: ${esc(aspect.atomText)} · 범주: ${esc(aspect.category)} · 비중 ${Number(aspect.share).toFixed(2)} · 가중치 ${Number(aspect.weight).toFixed(2)}</div>
      </td>
      <td>${matchTag(aspect.match)}</td>
      <td class="numeric">${aspect.fit == null ? "—" : Number(aspect.fit).toFixed(3)}</td>
      <td>
        ${aspect.evidence.length ? aspect.evidence.map((item) => `${esc(item.id)} (${esc(item.verification)})`).join("<br>") : "근거 없음"}
        <div class="hint">${esc(aspect.reason)}${aspect.note ? ` · ${esc(aspect.note)}` : ""}</div>
      </td>
    </tr>
  `).join("");

  resultEl.innerHTML = `
    <div class="result-head">
      <div>
        <h3>적합도 판정</h3>
        <p class="hint">${esc(result.profile.profile_id)} · v${esc(result.profile.version)} · ${result.profile.mock ? "모의 데이터" : "실제 데이터"}</p>
        <p class="hint">정책 v${esc(result.policyVersion)} · 매핑 v${esc(result.mappingVersion)} · 커버리지 ${result.coverage}%</p>
      </div>
      <div class="score">
        <strong>${score === null ? "—" : score}</strong>
        <span>/ 100</span>
        <span class="score-band ${bandTone}">${bandLabel(band)}</span>
        ${rangeText}
        ${coverageText}
      </div>
    </div>
    <p class="note ${noteTone}">
      ${isHold
        ? `게이트/미확인 때문에 점수를 만들지 않았어요.${result.scoreMin != null ? ` 범위는 ${result.scoreMin}~${result.scoreMax}예요.` : ""} 아래 사유와 다음 행동을 확인해 주세요.`
        : `게이트: ${gateLabel(result.gate)}. 필수 요건을 검토한 조건에서만 점수를 계산했어요.${result.scoreMin !== result.scoreMax ? ` 범위는 ${result.scoreMin}~${result.scoreMax}예요.` : ""}`}
    </p>

    <h4>별도 지원 판단: 근무지/형태</h4>
    ${(result.separateAdvice || []).map((advice) => `
      <p class="note ${advice.result === "mismatch" ? "bad" : "good"}">${esc(advice.advice)}</p>
    `).join("") || "<p class=\"note\">근무지/형태 판단 자료가 없어요.</p>"}

    ${result.companyDomainFit ? `<h4>기업/도메인 적합성 (참고)</h4><p class="note">${result.companyDomainFit.score}/100 — ${esc(result.companyDomainFit.note)}</p>` : ""}

    <h4>항목별 점수</h4>
    <div class="table-wrap">
      <table>
        <thead><tr><th>평가 항목</th><th>배점</th><th>충족도</th><th>기여</th><th>미획득</th></tr></thead>
        <tbody>${categoryRows}</tbody>
      </table>
    </div>

    <h4>요구사항/우대 평가</h4>
    <div class="table-wrap">
      <table>
        <thead><tr><th>구분</th><th>요구사항/원자</th><th>평가</th><th>충족도</th><th>증거/이유</th></tr></thead>
        <tbody>${aspectRows}</tbody>
      </table>
    </div>

    ${result.unknowns && result.unknowns.length ? `<h4>미확인</h4><ul>${result.unknowns.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>` : ""}
    ${result.uncertainties && result.uncertainties.length ? `<h4>부분 충족/불확실</h4><ul>${result.uncertainties.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>` : ""}

    <h4>다음 행동</h4>
    <ol>${(result.nextActions || []).map((item) => `<li>${esc(item)}</li>`).join("")}</ol>

    <h4>JSONL 레코드</h4>
    <pre class="json">${esc(JSON.stringify(result.record, null, 2))}</pre>
    <div class="row">
      <button type="button" class="secondary" id="downloadJsonl">JSONL 다운로드</button>
    </div>
  `;

  $("downloadJsonl").addEventListener("click", () => {
    const blob = new Blob([`${JSON.stringify(result.record, null, 2)}\n`], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `fit-record-${result.record.record_id || "job"}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  });
}

async function match() {
  if (!state.jobId) {
    setStatus($("status3"), "먼저 JD 분석을 완료해 주세요.", "error");
    return;
  }

  $("matchBtn").disabled = true;
  setStatus($("status3"), "적합도를 판정하는 중이에요...", "warn");

  try {
    const data = await api(`/api/jobs/${state.jobId}/match`, {
      method: "POST",
      body: JSON.stringify({})
    });
    state.result = data.result;
    state.record = data.result.record;
    renderResult(data.result);
    setBadge("badge3", data.result.score === null ? "보류/불가" : "완료", data.result.score === null ? "warn" : "good");
    setStatus(
      $("status3"),
      data.result.score === null
        ? "점수를 만들지 않았어요. 사유와 다음 행동을 확인해 주세요."
        : `판정이 끝났어요. 점수 ${data.result.score}점, JSONL 레코드를 확인할 수 있어요.`,
      data.result.score === null ? "warn" : "success"
    );
  } catch (error) {
    const data = error.data || {};
    if (data.status === "needs_review") {
      setStatus($("status3"), data.message || "추가 확인이 필요해요.", "warn");
    } else {
      setStatus($("status3"), error.message, "error");
    }
  } finally {
    $("matchBtn").disabled = false;
  }
}

$("loadSample").addEventListener("click", loadSample);
$("analyzeBtn").addEventListener("click", analyze);
$("modeText").addEventListener("click", () => setMode("text"));
$("modeUrl").addEventListener("click", () => setMode("url"));
$("jdText").addEventListener("input", updateAnalyzeState);
$("jdUrl").addEventListener("input", updateAnalyzeState);
$("loadCompanySample").addEventListener("click", loadCompanySample);
$("saveCompanyBtn").addEventListener("click", saveCompany);
$("matchBtn").addEventListener("click", match);

setMode("text");