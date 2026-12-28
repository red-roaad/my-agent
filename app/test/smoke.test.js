const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { analyzeJD } = require("../lib/jdAnalyzer");

test("보드 요약본은 담당 업무가 없으면 부분 판정으로 남겨요", () => {
  const jd = "## 자격 요건\n- UI/UX 실무경력 1~3년\n## 우대 사항\n- Figma 활용 경험\n## 근무 조건\n- 고용 형태: 정규직\n- 근무지: 서울";
  const a = analyzeJD(jd, { inputType: "url", postingDetail: true });
  assert.equal(a.status, "partial");
  assert.ok(a.missingSections.includes("담당 업무"));
  assert.equal(a.required.length, 1);
  assert.equal(a.preferred.length, 1);
});

const ROOT = path.join(__dirname, "..");
const PORT = 8110;
const FIXTURE_PORT = 8112;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(ROOT, "data", ".test-"));

let server;
let fixtureServer;
let sampleText;
let sampleCompany;
let sampleJobId;

function startFixture() {
  fixtureServer = http.createServer((request, response) => {
    if (request.url === "/html") {
      const html = `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>테스트 공고</title></head>
<body>
<h1>테스트 공고</h1>
<h2>담당 업무</h2>
<ul>
  <li>제품 일정 관리</li>
  <li>이해관계자 조율</li>
</ul>
<h2>자격 요건</h2>
<ul>
  <li>문서 관리 능력</li>
</ul>
<h2>우대 사항</h2>
<ul>
  <li>프로젝트 관리 경험</li>
</ul>
<h2>학력</h2>
<ul>
  <li>무관</li>
</ul>
<h2>근무 조건</h2>
<ul>
  <li>근무지: 서울</li>
  <li>근무 형태: 상근</li>
</ul>
</body>
</html>`;
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }

    if (request.url === "/plain") {
      response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      response.end(sampleText);
      return;
    }

    if (request.url === "/jsonld") {
      const work = [
        "제품 개발, 고객 PoC, 정부지원사업, R&D 과제 일정 관리",
        "개발팀·연구팀·사업팀 간 업무 조율",
        "회의록, 요구사항, 일정표, 산출물 문서 관리",
        "고객/기관 커뮤니케이션 및 진행 상황 정리",
        "리스크·이슈·변경사항 추적 및 해결 흐름 관리"
      ];
      const qualifications = [
        "여러 이해관계자 사이에서 일을 정리하고 끝까지 밀고 가는 능력",
        "일정·요구사항·산출물을 문서로 명확히 관리하는 능력",
        "기술팀과 비기술팀 사이의 언어를 연결하는 커뮤니케이션 능력",
        "꼼꼼함과 우선순위 판단 능력"
      ];
      const preferred = [
        "IT/SW 프로젝트 관리 경험",
        "정부지원사업·R&D 과제·공공기관 프로젝트 운영 경험",
        "Notion, Jira, GitHub Projects, Slack, Google Workspace 등 협업툴 경험",
        "개인정보보호·AI·데이터 관련 프로젝트 경험"
      ];
      const list = (items) => `<ol>${items.map((item) => `<li>${item}</li>`).join("")}</ol>`;
      const description = `<h3>주요업무</h3>${list(work)}<h3>자격요건</h3>${list(qualifications)}<h3>우대사항</h3>${list(preferred)}`;
      const html = `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>JSON-LD 테스트 공고</title></head>
<body>
<h1>추천 공고</h1>
<h2>주요업무</h2>
<ul>
  <li>데코 업무 1</li>
  <li>데코 업무 2</li>
  <li>데코 업무 3</li>
</ul>
<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "JobPosting",
  title: "프로젝트 매니저(PM) — AI·공공사업",
  hiringOrganization: { "@type": "Organization", name: "테스트 회사" },
  jobLocation: {
    "@type": "Place",
    address: {
      "@type": "PostalAddress",
      addressRegion: "대전광역시",
      addressLocality: "유성구",
      streetAddress: "대학로 99"
    }
  },
  employmentType: ["FULL_TIME"],
  workHours: "풀타임",
  description
})}</script>
</body>
</html>`;
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }

    if (request.url === "/big") {
      const html = `<!doctype html><html><body>${"x".repeat(200000)}</body></html>`;
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }

    if (request.url === "/sample-text") {
      response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      response.end(sampleText);
      return;
    }

    if (request.url === "/empty-text") {
      response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("공고 요약\n직무: 마케팅 기획\n학력: 학력무관\n근무지: 서울\n");
      return;
    }

    if (request.url === "/jobs/123") {
      const html = `<!doctype html><html><body><div id="content"></div><script>setTimeout(async function(){const r = await fetch('/sample-text'); document.getElementById('content').textContent = await r.text();}, 300);</script></body></html>`;
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }

    if (request.url === "/jobs/empty") {
      const html = `<!doctype html><html><body><div id="content"></div><script>setTimeout(async function(){const r = await fetch('/empty-text'); document.getElementById('content').textContent = await r.text();}, 300);</script></body></html>`;
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }

    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("not found");
  });

  return new Promise((resolve) => fixtureServer.listen(FIXTURE_PORT, "127.0.0.1", resolve));
}

async function startServer() {
  server = spawn(process.execPath, [path.join(ROOT, "server.js")], {
    env: {
      ...process.env,
      PORT: String(PORT),
      DATA_DIR,
      ALLOW_LOCAL_URLS: "1",
      JD_FETCH_MAX_BYTES: "100000"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  server.stderr.on("data", (chunk) => process.stderr.write(chunk));

  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return;
    } catch (error) {
      // 서버 시작을 기다리는 동안은 무시해요.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("테스트 서버가 시작되지 않았어요.");
}

async function stopServer() {
  if (server) {
    server.kill();
    await new Promise((resolve) => server.once("exit", resolve));
  }
  if (fixtureServer) {
    await new Promise((resolve) => fixtureServer.close(resolve));
  }
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}

async function post(pathname, body) {
  const response = await fetch(`${BASE}${pathname}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {})
  });
  return { response, data: await response.json().catch(() => ({})) };
}

before(async () => {
  sampleText = fs.readFileSync(path.join(ROOT, "samples", "jd-demo.md"), "utf8");
  sampleCompany = JSON.parse(fs.readFileSync(path.join(ROOT, "samples", "company-demo.json"), "utf8"));
  await startFixture();
  await startServer();
});

after(async () => {
  await stopServer();
});

test("샘플 JD 분석/기업·도메인 저장/판정/중복 버전", async () => {
  const created = await post("/api/jobs", { jdText: sampleText });
  assert.equal(created.response.status, 201);
  assert.equal(created.data.inputType, "text");
  assert.equal(created.data.analysis.status, "success");
  assert.equal(created.data.analysis.required.length, 9);
  assert.equal(created.data.analysis.preferred.length, 4);
  assert.equal(created.data.analysis.workConditions.location, "대전");
  assert.equal(created.data.analysis.workConditions.employmentType, "full_time");
  sampleJobId = created.data.jobId;

  const missingCompany = await post(`/api/jobs/${sampleJobId}/match`, {});
  assert.equal(missingCompany.response.status, 409);
  assert.equal(missingCompany.data.status, "needs_review");

  const saved = await post(`/api/jobs/${sampleJobId}/company`, { companyDomain: sampleCompany });
  assert.equal(saved.response.status, 200);

  const matched = await post(`/api/jobs/${sampleJobId}/match`, {});
  assert.equal(matched.response.status, 200);
  const result = matched.data.result;
  assert.equal(result.gate, "conditional_pass");
  assert.equal(result.score, 70.96);
  assert.equal(result.scoreBand, "partial_fit");
  assert.equal(result.judgment, "partial_fit");
  assert.equal(result.separateAdvice[0].result, "mismatch");
  assert.equal(result.categories.reduce((sum, category) => sum + category.contribution, 0), 70.96);
  assert.equal(result.record.score, 70.96);
  assert.equal(result.record.profile_version, "0.2");
  assert.equal(result.requirements.length, 13);
  assert.equal(result.aspects.length, 15);
  assert.equal(result.policyVersion, "1.0.0");
  assert.equal(result.mappingVersion, "1.0.0");
  assert.equal(result.coverage, 100);
  assert.ok(result.scoreMin <= result.score && result.score <= result.scoreMax);
  assert.equal(result.record.policy_version, "1.0.0");
  assert.equal(result.record.mapping_version, "1.0.0");

  const again = await post(`/api/jobs/${sampleJobId}/match`, {});
  assert.equal(again.response.status, 200);
  const records = fs
    .readFileSync(path.join(DATA_DIR, "records.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const matches = records.filter(
    (record) => record.input_key === result.record.input_key && record.profile_version === "0.2"
  );
  assert.equal(matches.length, 2);
  assert.equal(matches[matches.length - 1].version, 2);
  assert.ok(matches[matches.length - 1].supersedes);
});

test("JD 분석 성공만 추출 성공 레코드로 남겨요", async () => {
  const ok = await post("/api/jobs", { jdText: sampleText });
  assert.equal(ok.response.status, 201);
  assert.equal(ok.data.extractionRecord.record_type, "jd_extraction");
  assert.equal(ok.data.extractionRecord.event, "success");
  assert.equal(ok.data.extractionRecord.counts.required, 9);
  assert.equal(ok.data.extractionRecord.counts.preferred, 4);
  assert.equal(ok.data.extractionRecord.job_id, ok.data.jobId);

  const big = await post("/api/jobs", { inputType: "url", url: `http://127.0.0.1:${FIXTURE_PORT}/big` });
  assert.equal(big.response.status, 201);
  assert.equal(big.data.analysis.status, "failure");
  assert.equal(big.data.extractionRecord, null);

  const records = fs
    .readFileSync(path.join(DATA_DIR, "extraction-records.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.ok(records.some((record) => record.job_id === ok.data.jobId));
  assert.equal(records.some((record) => record.job_id === big.data.jobId), false);
});

test("URL 분석은 정적 HTML/텍스트를 추출해 같은 흐름을 타요", async () => {
  const html = await post("/api/jobs", { inputType: "url", url: `http://127.0.0.1:${FIXTURE_PORT}/html` });
  assert.equal(html.response.status, 201);
  assert.equal(html.data.inputType, "url");
  assert.equal(html.data.analysis.inputType, "url");
  assert.equal(html.data.analysis.status, "success");
  assert.equal(html.data.analysis.required.length, 3);
  assert.equal(html.data.analysis.preferred.length, 1);
  assert.equal(html.data.analysis.fetch.ok, true);
  assert.equal(html.data.analysis.fetch.mode, "static");
  assert.ok(html.data.analysis.fetch.finalUrl.endsWith("/html"));

  const plain = await post("/api/jobs", { inputType: "url", url: `http://127.0.0.1:${FIXTURE_PORT}/plain` });
  assert.equal(plain.response.status, 201);
  assert.equal(plain.data.analysis.status, "success");
  assert.equal(plain.data.analysis.required.length, 9);
  assert.equal(plain.data.analysis.preferred.length, 4);
  assert.equal(plain.data.analysis.fetch.ok, true);

  const saved = await post(`/api/jobs/${plain.data.jobId}/company`, { companyDomain: sampleCompany });
  assert.equal(saved.response.status, 200);
  const matched = await post(`/api/jobs/${plain.data.jobId}/match`, {});
  assert.equal(matched.response.status, 200);
  assert.equal(matched.data.result.score, 70.96);
  assert.notEqual(matched.data.result.record.company_domain_key, null);
  assert.ok(
    matched.data.result.record.evidence_refs.every((ref) => !ref.startsWith("undefined:")),
    "evidence_refs에 undefined ID가 남아요"
  );
  assert.ok(
    matched.data.result.unknowns.every((item) => !item.startsWith("undefined ")),
    "unknowns에 undefined ID가 남아요"
  );
});

test("URL의 JSON-LD JobPosting을 우선 사용해 추천 공고를 무시해요", async () => {
  const created = await post("/api/jobs", { inputType: "url", url: `http://127.0.0.1:${FIXTURE_PORT}/jsonld` });
  assert.equal(created.response.status, 201);
  const analysis = created.data.analysis;
  assert.equal(analysis.status, "success");
  assert.equal(analysis.required.length, 9);
  assert.equal(analysis.preferred.length, 4);
  assert.equal(analysis.fetch.ok, true);
  assert.equal(analysis.fetch.mode, "static+jsonld");
  assert.match(analysis.fetch.jobPosting.title, /프로젝트 매니저/);
  assert.match(analysis.workConditions.location, /대전/);
  assert.equal(analysis.workConditions.employmentType, "full_time");

  const saved = await post(`/api/jobs/${created.data.jobId}/company`, { companyDomain: sampleCompany });
  assert.equal(saved.response.status, 200);
  const matched = await post(`/api/jobs/${created.data.jobId}/match`, {});
  assert.equal(matched.response.status, 200);
  assert.equal(matched.data.result.score, 70.96);
  assert.equal(matched.data.result.gate, "conditional_pass");
  assert.equal(matched.data.result.separateAdvice[0].result, "mismatch");
});

test("큰 응답 뒤에도 서버가 죽지 않고 다음 요청을 처리해요", async () => {
  const big = await post("/api/jobs", { inputType: "url", url: `http://127.0.0.1:${FIXTURE_PORT}/big` });
  assert.equal(big.response.status, 201);
  assert.equal(big.data.analysis.status, "failure");
  assert.match(big.data.analysis.notes[0] || "", /너무 커요/);

  const after = await post("/api/jobs", { inputType: "url", url: `http://127.0.0.1:${FIXTURE_PORT}/html` });
  assert.equal(after.response.status, 201);
  assert.equal(after.data.analysis.status, "success");
  assert.equal(after.data.analysis.required.length, 3);

  const health = await fetch(`${BASE}/api/health`);
  assert.equal(health.status, 200);
});

test("정적 본문이 없으면 JS 렌더링으로 JD를 읽어요", async () => {
  const created = await post("/api/jobs", { inputType: "url", url: `http://127.0.0.1:${FIXTURE_PORT}/jobs/123` });
  assert.equal(created.response.status, 201);
  const analysis = created.data.analysis;
  assert.equal(analysis.status, "success", JSON.stringify({ status: analysis.status, fetch: analysis.fetch, notes: analysis.notes, required: analysis.required.length, preferred: analysis.preferred.length }));
  assert.equal(analysis.required.length, 9);
  assert.equal(analysis.preferred.length, 4);
  assert.equal(analysis.fetch.mode, "js");
  assert.ok(analysis.fetch.warnings.includes("JS 렌더링"));

  const saved = await post(`/api/jobs/${created.data.jobId}/company`, { companyDomain: sampleCompany });
  assert.equal(saved.response.status, 200);
  const matched = await post(`/api/jobs/${created.data.jobId}/match`, {});
  assert.equal(matched.response.status, 200);
  assert.equal(matched.data.result.score, 70.96);
  assert.equal(matched.data.result.gate, "conditional_pass");
});

test("JS 렌더링 후에도 본문이 없으면 실패 사유를 남겨요", async () => {
  const created = await post("/api/jobs", { inputType: "url", url: `http://127.0.0.1:${FIXTURE_PORT}/jobs/empty` });
  assert.equal(created.response.status, 201);
  assert.equal(created.data.analysis.status, "failure");
  assert.equal(created.data.analysis.required.length, 0);
  assert.match(created.data.analysis.notes.join(" "), /섹션을 찾지 못했어요/);
});

test("URL 실패는 실패로 표시하고 조용히 성공으로 바꾸지 않아요", async () => {
  const missing = await post("/api/jobs", { inputType: "url", url: `http://127.0.0.1:${FIXTURE_PORT}/missing` });
  assert.equal(missing.response.status, 201);
  assert.equal(missing.data.analysis.status, "failure");
  assert.equal(missing.data.analysis.fetch.ok, false);
  assert.match(missing.data.analysis.notes[0], /404/);

  const invalid = await post("/api/jobs", { inputType: "url", url: "file:///etc/passwd" });
  assert.equal(invalid.response.status, 400);
});

test("부분 JD는 점수를 만들지 않아요", async () => {
  const created = await post("/api/jobs", { jdText: "## 담당 업무\n- 테스트 업무\n" });
  assert.equal(created.data.analysis.status, "partial");
  assert.ok(created.data.analysis.missingSections.length > 0);

  const matched = await post(`/api/jobs/${created.data.jobId}/match`, {});
  assert.equal(matched.response.status, 200);
  assert.equal(matched.data.status, "partial");
  assert.equal(matched.data.score, null);
});

test("실패 JD는 점수를 만들지 않아요", async () => {
  const created = await post("/api/jobs", {
    jdText: "상세 정보 더 보기\n기술 스택 • 툴\n태그\n"
  });
  assert.equal(created.data.analysis.status, "failure");
  assert.equal(created.data.analysis.required.length, 0);

  const matched = await post(`/api/jobs/${created.data.jobId}/match`, {});
  assert.equal(matched.response.status, 200);
  assert.equal(matched.data.status, "failure");
  assert.equal(matched.data.score, null);
});