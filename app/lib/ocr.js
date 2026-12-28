const { createWorker } = require("tesseract.js");

const OCR_LANG = process.env.JD_OCR_LANG || "kor+eng";
const OCR_TIMEOUT_MS = Number(process.env.JD_OCR_TIMEOUT_MS || 30000);

function normalizeOcrText(text) {
  return String(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\r\n?/g, "\n")
    .trim();
}

const BULLET = /^[*\u2022\u25cf\u25cb\u25a0\u25a1\u25b6\u25c6\u25a0\u25b2\u25bc\u25c6\u25b6\u25c7\u25a1\u25a0\u314e\u00a9\u203b\uFF0A+]\s*/;

function isBullet(line) {
  return BULLET.test(line);
}

function ocrSection(lines, start, end) {
  const raw = end === -1 ? lines.slice(start + 1) : lines.slice(start + 1, end);
  const items = [];
  let current = "";
  for (const line of raw) {
    if (isBullet(line)) {
      if (current) items.push(current);
      current = line.replace(BULLET, "").trim();
    } else if (current) {
      current += " " + line;
    } else {
      current = line;
    }
  }
  if (current) items.push(current);
  return items.filter((item) => item.length > 1);
}

function parseSaraminOcr(text) {
  const lines = normalizeOcrText(text).split("\n").map((line) => line.trim()).filter(Boolean);
  const workPattern = /합류하면 함께 할 업무|함께 할 업무|담당\s*업무|주요\s*업무/i;
  const qualPattern = /이런 분과 함께하고 싶어요|자격\s*요건|지원\s*자격/i;
  const prefPattern = /이런 경험이 있다면 더 좋아요|우대\s*사항|우대\s*조건/i;
  const notePattern = /꼭 확인해 주세요|확인해 주세요|근무장소|전형절차|안내사항/i;
  const workAt = lines.findIndex((line) => workPattern.test(line));
  const qualAt = workAt === -1 ? -1 : lines.findIndex((line, index) => index > workAt && qualPattern.test(line));
  const prefAt = qualAt === -1 ? -1 : lines.findIndex((line, index) => index > qualAt && prefPattern.test(line));
  const noteAt = prefAt === -1 ? -1 : lines.findIndex((line, index) => index > prefAt && notePattern.test(line));

  if (workAt === -1 || qualAt === -1 || prefAt === -1) {
    return { ok: false, work: [], quals: [], prefs: [], notes: [], text: normalizeOcrText(text) };
  }

  const work = ocrSection(lines, workAt, qualAt);
  const quals = ocrSection(lines, qualAt, prefAt);
  const prefs = ocrSection(lines, prefAt, noteAt);
  const notes = ocrSection(lines, noteAt, -1);

  return {
    ok: work.length + quals.length + prefs.length > 0,
    work,
    quals,
    prefs,
    notes,
    text: normalizeOcrText(text)
  };
}

function sectionBlock(jd, name) {
  const lines = String(jd || "").split("\n");
  const start = lines.findIndex((line) => line.trim() === `## ${name}`);
  if (start === -1) return "";
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (lines[i].trim().startsWith("## ")) break;
    if (lines[i].trim()) out.push(lines[i].trim());
  }
  return out.join("\n");
}

function mergeSaraminOcr(ajaxJd, ocrText) {
  const parsed = parseSaraminOcr(ocrText);
  if (!parsed.ok) return ajaxJd || "";

  const parts = [];
  if (parsed.work.length) parts.push("## 담당 업무", ...parsed.work);
  if (parsed.quals.length) parts.push("## 자격 요건", ...parsed.quals);
  if (parsed.prefs.length) parts.push("## 우대 사항", ...parsed.prefs);

  const education = sectionBlock(ajaxJd, "학력");
  if (education) parts.push("## 학력", education);

  const workConditions = sectionBlock(ajaxJd, "근무 조건");
  if (workConditions) parts.push("## 근무 조건", workConditions);
  if (parsed.notes.length) {
    const notes = parsed.notes.map((note) => `- ${note}`);
    if (workConditions) parts.push(...notes);
    else parts.push("## 근무 조건", ...notes);
  }

  return parts.join("\n");
}

async function ocrBuffer(buffer) {
  const worker = await createWorker(OCR_LANG);
  try {
    const { data } = await worker.recognize(buffer);
    return { text: data.text || "", confidence: data.confidence ?? 0 };
  } finally {
    if (typeof worker.terminate === "function") {
      try { await worker.terminate(); } catch (error) { /* 종료 실패는 무시해요. */ }
    } else if (typeof worker.release === "function") {
      try { worker.release(); } catch (error) { /* 종료 실패는 무시해요. */ }
    }
  }
}

async function fetchSaraminDetailOcr(rawUrl, options = {}) {
  const started = Date.now();
  try {
    const parsed = new URL(String(rawUrl));
    const recIdx = parsed.searchParams.get("rec_idx");
    if (!recIdx) throw new Error("사람인 공고의 rec_idx를 찾지 못했어요.");
    const detailUrl = `https://www.saramin.co.kr/zf_user/jobs/relay/view-detail?rec_idx=${encodeURIComponent(recIdx)}&rec_seq=0&t_category=non-logged_relay_view&t_content=view_detail&t_ref=&t_ref_content=`;
    const response = await fetch(detailUrl, {
      headers: {
        "User-Agent": "JD-Fit-Demo/1.0",
        "Referer": rawUrl,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      },
      redirect: "follow",
      signal: AbortSignal.timeout(Number(process.env.JD_SARAMIN_DETAIL_TIMEOUT_MS || 15000))
    });
    if (!response.ok) throw new Error(`사람인 상세요강 요청이 실패했어요 (HTTP ${response.status}).`);
    const html = await response.text();
    const tags = [...html.matchAll(/<img\b[^>]*>/gi)].map((match) => match[0]);
    const imageTags = tags.filter((tag) => /pds\.saramin\.co\.kr/i.test(tag) || /업로드한 이미지/i.test(tag));
    const sources = [...new Set(imageTags.map((tag) => /src=["']([^"']+)["']/i.exec(tag)?.[1]).filter(Boolean))];
    if (!sources.length) throw new Error("상세요강 업로드 이미지를 찾지 못했어요.");
    const images = [];
    const texts = [];
    for (const src of sources) {
      const imageUrl = new URL(src, detailUrl).toString();
      try {
        const imageResponse = await fetch(imageUrl, {
          headers: { "User-Agent": "JD-Fit-Demo/1.0", "Referer": detailUrl },
          redirect: "follow",
          signal: AbortSignal.timeout(Number(process.env.JD_OCR_IMAGE_TIMEOUT_MS || 20000))
        });
        if (!imageResponse.ok) throw new Error(`업로드 이미지 요청이 실패했어요 (HTTP ${imageResponse.status}).`);
        const contentType = imageResponse.headers.get("content-type") || "";
        if (!/image\//i.test(contentType)) throw new Error("업로드 이미지가 이미지가 아니에요.");
        const buffer = Buffer.from(await imageResponse.arrayBuffer());
        if (buffer.length > Number(process.env.JD_OCR_MAX_BYTES || 10 * 1024 * 1024)) {
          throw new Error("업로드 이미지가 너무 커요.");
        }
        const { text, confidence } = await ocrBuffer(buffer);
        texts.push(text);
        images.push({ url: imageUrl, confidence, chars: text.length });
      } catch (error) {
        images.push({ url: imageUrl, error: error.message });
      }
    }
    if (!texts.length) throw new Error("업로드 이미지 OCR에 실패했어요.");
    const text = texts.join("\n\n");
    const confidence = images.length ? images.reduce((sum, item) => sum + (item.confidence || 0), 0) / images.length : 0;
    const parsedOcr = parseSaraminOcr(text);
    if (!parsedOcr.ok) {
      return {
        ok: false,
        error: "이미지 OCR에서 업무/자격/우대 항목을 찾지 못했어요.",
        text,
        confidence,
        images,
        imageUrl: images[0]?.url,
        ms: Date.now() - started
      };
    }
    return {
      ok: true,
      text,
      confidence,
      images,
      imageUrl: images[0]?.url,
      ms: Date.now() - started,
      warnings: [],
      mode: "ocr"
    };
  } catch (error) {
    return { ok: false, error: error.message, ms: Date.now() - started };
  }
}

module.exports = {
  parseSaraminOcr,
  mergeSaraminOcr,
  fetchSaraminDetailOcr,
  ocrBuffer
};