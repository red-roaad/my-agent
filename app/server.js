const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");
const { randomUUID, createHash } = require("crypto");

const { analyzeJD } = require("./lib/jdAnalyzer");
const { loadPersona, personaPublic } = require("./lib/persona");
const { evaluateMatch } = require("./lib/matcher");
const { extractCompanyDomain } = require("./lib/companyDomain");
const { appendRecord } = require("./lib/store");
const { appendExtractionRecord } = require("./lib/extractionLog");
const { board, loadBoard } = require("./lib/boards");
const { fetchPageText } = require("./lib/fetchPage");
const { renderPageText } = require("./lib/renderPage");

const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT || 8090);
const PUBLIC_DIR = path.join(__dirname, "public");
const SAMPLES_DIR = path.join(__dirname, "samples");
const jobs = new Map();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(body);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        request.destroy();
        reject(new Error("요청이 너무 커요."));
      }
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(new Error("요청 형식이 올바르지 않아요."));
      }
    });
    request.on("error", reject);
  });
}

function serveStatic(response, pathname) {
  let relative = decodeURIComponent(pathname);
  if (relative === "/") relative = "/index.html";
  const filePath = path.join(PUBLIC_DIR, relative);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("파일을 찾지 못했어요.");
      return;
    }
    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": MIME[extension] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    response.end(data);
  });
}

function readSample(filename) {
  return fs.readFileSync(path.join(SAMPLES_DIR, filename), "utf8");
}

function publicFetchMeta(fetched) {
  if (!fetched.ok) {
    return { ok: false, error: fetched.error, ms: fetched.ms, warnings: fetched.warnings };
  }
  return {
    ok: true,
    mode: fetched.jobPosting ? "static+jsonld" : fetched.mode || "static",
    bytes: fetched.bytes,
    ms: fetched.ms,
    finalUrl: fetched.finalUrl,
    warnings: fetched.warnings,
    jobPosting: fetched.jobPosting
      ? {
          title: fetched.jobPosting.title,
          company: fetched.jobPosting.company,
          location: fetched.jobPosting.location,
          employmentType: fetched.jobPosting.employmentType
        }
      : null
  };
}

function structuredJDInput(fetched) {
  if (!fetched.ok || !fetched.jobPosting?.text) return null;
  const text = fetched.jobPosting.text;
  if (/담당\s*업무|주요\s*업무|자격\s*요건|우대\s*사항|수행\s*업무/i.test(text)) return text;
  return null;
}

const SEARCH_URL = /[?&]searchword=|^[^?]*\/search([?/#]|$)/i;
const DETAIL_URL = /\/wd\/\d+|\/Recruit\/GI_Read\/|\/positions\/\d+|\/jobs?\/\d+/i;
const SECTION_HEADING = /담당\s*업무|주요\s*업무|자격\s*요건|우대\s*사항|업무내용|모집부문/i;
const NOISE_TEXT = /상세\s*정보\s*더\s*보기|추천\s*공고|AI추천|비슷한\s*조건/i;

function shouldTryRender(text, url) {
  if (process.env.JD_JS_RENDER === "0") return false;
  if (process.env.JD_JS_RENDER === "1") return true;
  if (SEARCH_URL.test(url)) return false;
  if (!text) return true;
  const hasSection = SECTION_HEADING.test(text);
  const noisy = NOISE_TEXT.test(text);
  const detailUrl = DETAIL_URL.test(url);
  return (!hasSection || noisy) && (detailUrl || text.length > 2000);
}

function extractMainJobText(text, url) {
  if (!/\/wd\/\d+/i.test(url)) return text;
  const marker = String(text || "").search(/상세\s*정보\s*더\s*보기/);
  return marker === -1 ? text : String(text).slice(0, marker).trim();
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, `http://${HOST}:${PORT}`);
  const pathname = requestUrl.pathname;

  try {
    if (request.method === "GET" && pathname === "/api/health") {
      return sendJson(response, 200, {
        ok: true,
        service: "jd-fit-demo",
        persona_mock: true,
        time: new Date().toISOString()
      });
    }

    if (request.method === "GET" && pathname === "/api/persona") {
      return sendJson(response, 200, personaPublic(loadPersona()));
    }

    if (request.method === "GET" && pathname === "/api/samples/jd-demo") {
      return sendJson(response, 200, { text: readSample("jd-demo.md") });
    }

    if (request.method === "GET" && pathname === "/api/samples/company-demo") {
      return sendJson(response, 200, { companyDomain: JSON.parse(readSample("company-demo.json")) });
    }

    if (request.method === "POST" && pathname === "/api/jobs") {
      const body = await readBody(request);
      const inputType = body.inputType === "url" ? "url" : "text";
      let jdText = "";
      let url = null;
      let analysis;

      if (inputType === "url") {
        if (typeof body.url !== "string" || !body.url.trim()) {
          return sendJson(response, 400, { error: "JD URL을 입력해 주세요." });
        }
        let parsed;
        try {
          parsed = new URL(body.url.trim());
        } catch (error) {
          return sendJson(response, 400, { error: "올바른 http/https URL이 아니에요." });
        }
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          return sendJson(response, 400, { error: "http/https URL만 지원해요." });
        }
        if (parsed.username || parsed.password) {
          return sendJson(response, 400, { error: "URL에 계정/비밀번호가 들어 있으면 안 돼요." });
        }

        url = parsed.toString();
        const site = board(url);
        const fetched = site ? await loadBoard(url) : await fetchPageText(url, { allowLocal: process.env.ALLOW_LOCAL_URLS === "1" });
        let effective = fetched;
        const inputKey = createHash("sha256").update(site === "search" && effective.ok ? effective.finalUrl : url).digest("hex");
        const hasUsableJsonld = Boolean(effective.jobPosting && structuredJDInput(effective));
        const staticAnalysis =
          !hasUsableJsonld && effective.ok
            ? analyzeJD(effective.text, {
                inputType: "url",
                source: "static pre-check",
                inputKey,
                fetch: null
              })
            : null;
        const incomplete =
          Boolean(staticAnalysis) &&
          (staticAnalysis.status !== "success" ||
            staticAnalysis.required.length > 15 ||
            (staticAnalysis.preferred.length === 0 && staticAnalysis.required.length > 0));

        if (!site && effective.ok && !hasUsableJsonld && (shouldTryRender(effective.text, url) || incomplete)) {
          const rendered = await renderPageText(url, { allowLocal: process.env.ALLOW_LOCAL_URLS === "1" });
          if (rendered.ok) {
            effective = {
              ok: true,
              text: extractMainJobText(rendered.text, url),
              title: rendered.title,
              jobPosting: null,
              finalUrl: rendered.finalUrl,
              bytes: rendered.bytes,
              mode: "js",
              ms: rendered.ms,
              warnings: [...new Set([...(fetched.warnings || []), ...rendered.warnings])]
            };
          } else {
            effective = {
              ...fetched,
              warnings: [...(fetched.warnings || []), `JS 렌더링 실패: ${rendered.error}`]
            };
          }
        }

        const fetchMeta = publicFetchMeta(effective);
        const jdInput = effective.ok
          ? effective.jd || structuredJDInput(effective) || effective.text
          : "";
        analysis = analyzeJD(jdInput, {
          postingDetail: Boolean(effective.jd),
          inputType: "url",
          source: `url:${effective.ok ? effective.finalUrl : url}`,
          inputKey,
          fetch: fetchMeta,
          emptyMessage: effective.ok ? undefined : effective.error
        });
        jdText = effective.ok ? jdInput : "";
      } else {
        if (typeof body.jdText !== "string" || !body.jdText.trim()) {
          return sendJson(response, 400, { error: "JD 텍스트를 입력해 주세요." });
        }
        jdText = body.jdText;
        analysis = analyzeJD(jdText, { source: "user input" });
      }

      const persona = loadPersona();
      const companyDomain = extractCompanyDomain({ analysis, jdText, fetchMeta: analysis.fetch });
      const job = {
        id: randomUUID(),
        inputType,
        url,
        jdText,
        inputKey: analysis.inputKey,
        analysis,
        persona_id: persona.profile_id,
        persona_version: persona.version,
        persona_hash: persona._hash,
        created_at: new Date().toISOString(),
        company_domain: null,
        result: null,
        record: null
      };
      jobs.set(job.id, job);
      const extractionRecord = analysis.status === "success"
        ? appendExtractionRecord(analysis, { job_id: job.id, url: url || null })
        : null;
      return sendJson(response, 201, {
        jobId: job.id,
        inputType,
        url,
        analysis,
        persona: personaPublic(persona),
        companyDomain,
        extractionRecord
      });
    }

    const jobMatch = pathname.match(/^\/api\/jobs\/([^/]+)(?:\/(company|match))?$/);
    if (jobMatch) {
      const job = jobs.get(jobMatch[1]);
      if (!job) return sendJson(response, 404, { error: "작업을 찾지 못했어요." });

      if (request.method === "GET" && !jobMatch[2]) {
        return sendJson(response, 200, job);
      }

      if (request.method === "POST" && jobMatch[2] === "company") {
        const body = await readBody(request);
        if (!body.companyDomain || typeof body.companyDomain !== "object") {
          return sendJson(response, 400, { error: "기업/도메인 분석 결과를 입력해 주세요." });
        }
        job.company_domain = body.companyDomain;
        return sendJson(response, 200, {
          jobId: job.id,
          companyDomain: job.company_domain,
          analysisStatus: job.analysis.status
        });
      }

      if (request.method === "POST" && jobMatch[2] === "match") {
        if (job.analysis.status !== "success") {
          return sendJson(response, 200, {
            status: job.analysis.status,
            score: null,
            message: "JD 분석이 성공 상태가 아니어서 점수를 만들지 않았어요."
          });
        }
        if (!job.company_domain) {
          return sendJson(response, 409, {
            status: "needs_review",
            score: null,
            message: "기업/도메인 분석 결과가 없어요. 먼저 저장해 주세요."
          });
        }
        const currentPersona = loadPersona();
        if (currentPersona._hash !== job.persona_hash) {
          return sendJson(response, 409, {
            status: "needs_review",
            score: null,
            message: "페르소나가 변경되었어요. 새로 분석을 시작해 주세요."
          });
        }
        const result = evaluateMatch(job);
        const record = appendRecord(result.record);
        const finalResult = { ...result, record };
        job.result = finalResult;
        job.record = finalResult.record;
        return sendJson(response, 200, { result: finalResult });
      }

      return sendJson(response, 405, { error: "허용되지 않은 요청이에요." });
    }

    if (request.method === "GET" || request.method === "HEAD") {
      return serveStatic(response, pathname);
    }

    return sendJson(response, 405, { error: "허용되지 않은 요청이에요." });
  } catch (error) {
    return sendJson(response, 400, { error: error.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`JD fit demo: http://${HOST}:${PORT}`);
});