const { groupbyJD } = require("./groupby");
const { analyzeJD } = require("./jdAnalyzer");
const { fetchPageText, fetchSaraminAjax } = require("./fetchPage");
const { fetchSaraminDetailOcr, mergeSaraminOcr } = require("./ocr");
const { renderPageText } = require("./renderPage");

function board(url) {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, "");
  if (host === "groupby.kr" && /^\/positions\/\d+/.test(u.pathname)) return "groupby";
  if (host === "wanted.co.kr" && /^\/wd\/\d+/.test(u.pathname)) return "wanted";
  if (host === "jobkorea.co.kr" && /^\/Recruit\/GI_Read\/\d+/i.test(u.pathname)) return "jobkorea";
  if (host === "saramin.co.kr" && u.pathname === "/zf_user/search") return "search";
  if (host === "saramin.co.kr" && u.searchParams.has("rec_idx")) return "saramin";
}

function extract(url, text) {
  const site = board(url);
  if (site === "groupby") return groupbyJD(url, text);
  const lines = text.split(/\n/).map(s => s.trim()).filter(Boolean);
  const data = { "담당 업무": new Set(), "자격 요건": new Set(), "우대 사항": new Set(),
    "학력": new Set(), "근무 조건": new Set() };
  const headings = new Map([
    ["주요업무","담당 업무"], ["담당업무","담당 업무"], ["업무내용","담당 업무"],
    ["필수요건","자격 요건"], ["자격요건","자격 요건"], ["지원자격","자격 요건"],
    ["우대조건","우대 사항"], ["우대사항","우대 사항"], ["학력","학력"]
  ]);
  let section;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const key = line.replace(/[\s:：•■]/g, "");
    if (/^(추천공고|비슷한공고|이포지션을찾고|본채용정보는|기업정보더보기)/.test(key)) break;
    if (headings.has(key)) {
      section = headings.get(key);
      continue;
    }
    if (/^(근무지역|근무지|근무형태|고용형태|경력|경력사항)$/.test(key)) {
      const value = lines[i+1];
      section = null;
      if (!value || headings.has(value.replace(/\s/g,"")) || /^(급여|학력|근무지|경력)$/.test(value)) continue;
      if (key.startsWith("경력")) data["자격 요건"].add("경력: " + value);
      else data["근무 조건"].add((key.endsWith("형태") ? "고용 형태: " : "근무지: ") + value);
      i++;
      continue;
    }
    if (/^(상세정보더보기|기술스택|태그|마감일|혜택|복지|채용|접수|전형|급여|근무조건|근무시간|지원하기|모집분야|닫기|근무요일|기업정보|스킬|기타사항)/.test(key)) {
      section = null;
      continue;
    }
    if (section && !/^※|상세보기|더보기|^접기$/.test(key)) data[section].add(line);
    if (section === "학력") section = null;
  }
  if (site === "jobkorea") {
    const block = /총\s*1\s*개의?\s*포지션\s*([\s\S]{1,350}?)(정규직|계약직|인턴)/.exec(text);
    if (block) {
      const info = block[1].replace(/\s+/g," ").trim();
      const career = /(신입|경력|무관).*$/.exec(info);
      if (career) data["자격 요건"].add("경력: " + career[0]);
      data["근무 조건"].add("고용 형태: " + block[2]);
    }
  }
  return Object.entries(data).filter(([,items]) => items.size)
    .map(([name, items]) => ["## " + name, ...items].join("\n")).join("\n");
}

function candidates(html, keyword) {
  const ids = new Set();
  for (const a of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const id = /[?&](?:amp;)?rec_idx=(\d+)/.exec(a[1]);
    const title = a[2].replace(/<[^>]*>/g,"").toLowerCase();
    if (id && title.includes(keyword.toLowerCase())) ids.add(id[1]);
  }
  return [...ids].slice(0, 3).map(id => "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=" + id);
}

async function loadBoard(url, fetchStatic = fetchPageText, render = renderPageText, fetchDetailOcr = fetchSaraminDetailOcr) {
  const site = board(url);
  const target = new URL(url);
  if (site === "jobkorea") target.searchParams.delete("eventToken");
  const page = await fetchStatic(target.href);
  const canRender = process.env.JD_JS_RENDER !== "0";
  if (site === "search") {
    const query = new URL(url).searchParams.get("searchword") || "";
    let links = candidates(page.searchHtml || "", query);
    if (!links.length && canRender) links = candidates((await render(target.href)).searchHtml || "", query);
    let partial;
    for (const link of links) {
      const detail = await loadBoard(link, fetchStatic, render, fetchDetailOcr);
      if (!detail.ok) continue;
      detail.warnings.push("검색 결과에서 선택한 공고 " + (detail.title || link));
      if (detail.analysisStatus === "success") return detail;
      partial ||= detail;
    }
    return partial || { ok:false, error: page.error || "검색 결과에서 분석 가능한 공고를 찾지 못했어요.", warnings:[], ms:page.ms };
  }
  let best;
  function consider(p) {
    if (!p.ok || board(p.finalUrl) !== site) return;
    const inputs = [extract(url, p.text)];
    if (p.jobPosting?.text) inputs.push(p.jobPosting.text);
    for (const input of inputs) {
      if (!input) continue;
      const a = analyzeJD(input, { inputType:"url", postingDetail:true });
      const score = (a.status === "success" ? 100 : 0) + (a.preferred.length ? 20 : 0)
        + (a.workSections ? 10 : 0) + Math.min(a.required.length, 9);
      if (!a.required.length || (best && best.score >= score)) continue;
      best = { ...p, score, analysisStatus:a.status, jd:input, warnings:[...(p.warnings || [])] };
    }
  }
  let ajaxBest = null;
  if (site === "saramin") {
    const ajax = await fetchSaraminAjax(target.href);
    if (ajax.ok) {
      const ajaxJd = extract(url, ajax.text);
      if (ajaxJd) {
        const a = analyzeJD(ajaxJd, { inputType: "url", postingDetail: true });
        const score = (a.status === "success" ? 100 : 0) + (a.preferred.length ? 20 : 0)
          + (a.workSections ? 10 : 0) + Math.min(a.required.length, 9);
        ajaxBest = {
          ...ajax,
          score,
          analysisStatus: a.status,
          jd: ajaxJd,
          finalUrl: target.href,
          warnings: ["사람인 AJAX 요약/릴레이 본문", ...(ajax.warnings || [])]
        };
      }
    }
  }

  let ocrBest = null;
  if (site === "saramin") {
    const ocr = await fetchDetailOcr(target.href);
    if (ocr.ok) {
      const merged = mergeSaraminOcr(ajaxBest?.jd || "", ocr.text);
      if (merged && merged !== (ajaxBest?.jd || "")) {
        const a = analyzeJD(merged, { inputType: "url", postingDetail: true });
        const score = (a.status === "success" ? 100 : 0) + (a.preferred.length ? 20 : 0)
          + (a.workSections ? 10 : 0) + Math.min(a.required.length, 9);
        ocrBest = {
          ...ocr,
          score,
          analysisStatus: a.status,
          jd: merged,
          finalUrl: target.href,
          warnings: ["사람인 업로드 이미지 OCR", ...(ocr.warnings || [])]
        };
      }
    }
  }

  consider(page);
  const shouldRender = canRender && (site !== "saramin" || (!ajaxBest && !ocrBest)) && (!best || best.score < 130 || process.env.JD_JS_RENDER === "1");
  if (shouldRender) {
    const rendered = await render(target.href);
    consider(rendered);
    if (!rendered.ok && best) best.warnings.push("추가 렌더링 실패: " + rendered.error);
  }
  if (ocrBest && (!best || ocrBest.score > best.score)) best = ocrBest;
  else if (ajaxBest && (!best || ajaxBest.score > best.score)) best = ajaxBest;
  if (best) {
    if (site === "jobkorea" && !best.jd.includes("## 담당 업무")) best.warnings.push("상세 업무 미확인. 공개된 포지션 요건 기준");
    if (site === "saramin" && best.jd && !best.jd.includes("## 담당 업무")) {
      best.warnings.push("사람인 요약/릴레이 본문이라 담당 업무 상세가 없을 수 있어요. 자격요건/우대사항 중심으로 봤어요.");
    }
    return best;
  }
  return { ok:false, error:page.error || "공고에서 업무나 자격 요건을 확인하지 못했어요.", warnings:[], ms:page.ms };
}
module.exports = { board, loadBoard, extract, candidates };
