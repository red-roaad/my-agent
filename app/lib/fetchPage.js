const dns = require("dns").promises;
const net = require("net");

const TIMEOUT_MS = Number(process.env.JD_FETCH_TIMEOUT_MS || 8000);
const MAX_BYTES = Number(process.env.JD_FETCH_MAX_BYTES || 2 * 1024 * 1024);
const MAX_REDIRECTS = 3;

function isPrivateIp(ip) {
  if (ip === "::1" || ip === "::" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80") || ip.startsWith("ff")) {
    return true;
  }
  if (ip.includes(":")) return false;
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function isAllowedHost(hostname, allowLocal) {
  if (allowLocal) return true;
  if (hostname === "localhost" || hostname.endsWith(".localhost")) return false;
  try {
    const addresses = await dns.lookup(hostname, { all: true });
    if (addresses.length === 0) return false;
    return addresses.every((entry) => !isPrivateIp(entry.address));
  } catch (error) {
    throw new Error("도메인 주소를 확인하지 못했어요 (DNS).");
  }
}

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function decodeBuffer(buffer, contentType) {
  const match = /charset=([^;]+)/i.exec(contentType);
  const charset = match ? match[1].trim().replace(/["']/g, "") : "utf-8";
  try {
    return new TextDecoder(charset, { fatal: false }).decode(buffer);
  } catch (error) {
    return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
  }
}

function getTitle(html) {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return match ? match[1].replace(/\s+/g, " ").trim() : "";
}

function htmlToText(html) {
  let text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  text = text.replace(/<\/(p|div|li|tr|dt|dd|h[1-6]|section|article|header|footer|br)\s*>/gi, "\n");
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/<[^>]+>/g, " ");
  text = decodeEntities(text);
  return text;
}

function normalizePageText(text) {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line, index, lines) => line || (lines[index - 1] || "") !== "" || (lines[index + 1] || "") !== "")
    .join("\n")
    .trim();
}

function findJobPosting(value) {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findJobPosting(item);
      if (found) return found;
    }
    return null;
  }
  if (!value || typeof value !== "object") return null;
  if (value["@type"] === "JobPosting") return value;
  for (const key of Object.keys(value)) {
    const found = findJobPosting(value[key]);
    if (found) return found;
  }
  return null;
}

function locationText(jobLocation) {
  if (!jobLocation) return "";
  const places = Array.isArray(jobLocation) ? jobLocation : [jobLocation];
  return places
    .map((place) => {
      const address = place?.address || {};
      return [address.streetAddress, address.addressLocality, address.addressRegion, address.addressCountry]
        .filter(Boolean)
        .join(" ");
    })
    .filter(Boolean)
    .join(" / ");
}

function extractJobPosting(html) {
  const blocks = [...String(html || "").matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
  for (const block of blocks) {
    let data;
    try {
      data = JSON.parse(block[1].replace(/<!--[\s\S]*?-->/g, ""));
    } catch (error) {
      continue;
    }
    const posting = findJobPosting(data);
    if (!posting) continue;

    const descriptionText = htmlToText(posting.description || "");
    const title = String(posting.title || "").trim();
    const company = posting.hiringOrganization?.name || "";
    const location = locationText(posting.jobLocation);
    const rawEmploymentType = Array.isArray(posting.employmentType)
      ? posting.employmentType[0]
      : posting.employmentType;
    const employmentType = rawEmploymentType === "FULL_TIME" ? "상근(풀타임)" : rawEmploymentType || "";
    const lines = [];
    if (title) lines.push(`공고: ${title}`);
    if (company) lines.push(`기업: ${company}`);
    lines.push("## 근무 조건");
    if (location) lines.push(`- 근무지: ${location}`);
    if (employmentType) lines.push(`- 고용 형태: ${employmentType}`);
    if (posting.workHours) lines.push(`- 근무 시간: ${posting.workHours}`);
    if (descriptionText) lines.push(descriptionText);
    const text = lines.join("\n").trim();
    if (!text) continue;

    return {
      title,
      company,
      location,
      employmentType,
      workHours: posting.workHours || "",
      url: posting.url || "",
      datePosted: posting.datePosted || "",
      text,
      descriptionChars: descriptionText.length
    };
  }
  return null;
}

async function cancelBody(response) {
  try {
    await response.body?.cancel?.();
  } catch (error) {
    // 이미 소비되었거나 잠긴 스트림은 취소할 수 없어요.
  }
}

async function fetchPageText(rawUrl, options = {}) {
  const allowLocal = options.allowLocal === true || process.env.ALLOW_LOCAL_URLS === "1";
  const started = Date.now();
  const warnings = [];
  let current = String(rawUrl || "").trim();
  let redirects = 0;

  try {
    let parsed = new URL(current);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("http/https 링크만 지원해요.");
    }
    if (parsed.username || parsed.password) {
      throw new Error("링크에 계정/비밀번호가 들어 있지 않게 해 주세요.");
    }

    while (true) {
      if (!(await isAllowedHost(parsed.hostname, allowLocal))) {
        throw new Error("내부/사설 주소 링크는 열 수 없어요.");
      }

      const response = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "User-Agent": "JD-Fit-Demo/1.0",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9"
        }
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await cancelBody(response);
        if (!location) throw new Error("리다이렉트 주소를 찾지 못했어요.");
        if (redirects >= MAX_REDIRECTS) throw new Error("리다이렉트가 너무 많아요.");
        redirects += 1;
        parsed = new URL(location, current);
        if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) throw new Error("지원하지 않는 이동 주소예요.");
        current = parsed.href;
        continue;
      }

      if (!response.ok) {
        throw new Error(`페이지를 열지 못했어요 (HTTP ${response.status}).`);
      }

      const contentType = response.headers.get("content-type") || "";
      if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
        throw new Error("HTML/텍스트 페이지가 아니라서 지원하지 않아요.");
      }

      if (!response.body) {
        throw new Error("페이지 본문을 읽지 못했어요.");
      }

      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > MAX_BYTES) {
          await cancelBody(response);
          throw new Error("페이지가 너무 커요.");
        }
        chunks.push(chunk);
      }

      const buffer = Buffer.concat(chunks);
      const bodyText = decodeBuffer(buffer, contentType);
      const isHtml = /html/i.test(contentType);
      const pageText = isHtml ? htmlToText(bodyText) : bodyText;
      const text = normalizePageText(pageText);
      const jobPosting = isHtml ? extractJobPosting(bodyText) : null;

      if (redirects > 0) warnings.push(`리다이렉트 ${redirects}회`);

      return {
        ok: true,
        text,
        title: isHtml ? getTitle(bodyText) : "",
        searchHtml: parsed.hostname.endsWith("saramin.co.kr") && parsed.pathname === "/zf_user/search" ? bodyText : undefined,
        jobPosting,
        finalUrl: current,
        bytes: buffer.length,
        mode: isHtml ? "static" : "text",
        ms: Date.now() - started,
        warnings
      };
    }
  } catch (error) {
    return {
      ok: false,
      error: error.message,
      ms: Date.now() - started,
      warnings
    };
  }
}

async function fetchSaraminAjax(rawUrl, options = {}) {
  const started = Date.now();
  try {
    const parsed = new URL(String(rawUrl));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("http/https URL만 지원해요.");
    }
    const match = parsed.href.match(/[?&]rec_idx=(\d+)/);
    if (!match) throw new Error("사람인 공고의 rec_idx를 찾지 못했어요.");
    const recIdx = match[1];
    const response = await fetch("https://www.saramin.co.kr/zf_user/jobs/relay/view-ajax", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": `https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=${recIdx}`,
        "Origin": "https://www.saramin.co.kr",
        "User-Agent": "JD-Fit-Demo/1.0"
      },
      body: new URLSearchParams({ rec_idx: recIdx, rec_seq: "0", view_type: "search" }),
      redirect: "follow",
      signal: AbortSignal.timeout(Number(process.env.JD_SARAMIN_AJAX_TIMEOUT_MS || 15000))
    });
    if (!response.ok) throw new Error(`사람인 AJAX 요청이 실패했어요 (HTTP ${response.status}).`);
    const contentType = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
      throw new Error("사람인 AJAX 응답이 HTML/텍스트가 아니에요.");
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_BYTES) throw new Error("사람인 AJAX 응답이 너무 커요.");
    const html = decodeBuffer(buffer, contentType);
    return {
      ok: true,
      text: normalizePageText(htmlToText(html)),
      title: getTitle(html),
      finalUrl: rawUrl,
      bytes: buffer.length,
      mode: "saramin-ajax",
      ms: Date.now() - started,
      warnings: ["사람인 AJAX"]
    };
  } catch (error) {
    return { ok: false, error: error.message, ms: Date.now() - started };
  }
}

module.exports = { fetchPageText, fetchSaraminAjax, isPrivateIp, isAllowedHost, TIMEOUT_MS, MAX_BYTES, MAX_REDIRECTS };