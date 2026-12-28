const { chromium } = require("playwright");
const { isAllowedHost } = require("./fetchPage");

const LAUNCH_ARGS = ["--no-sandbox", "--single-process"];
const TIMEOUT_MS = Number(process.env.JD_RENDER_TIMEOUT_MS || 20000);
const IDLE_TIMEOUT_MS = Number(process.env.JD_RENDER_IDLE_TIMEOUT_MS || 5000);
const SETTLE_MS = Number(process.env.JD_RENDER_SETTLE_MS || 1000);

async function renderPageText(rawUrl, options = {}) {
  const allowLocal = options.allowLocal === true || process.env.ALLOW_LOCAL_URLS === "1";
  const started = Date.now();
  let browser;

  try {
    const parsed = new URL(String(rawUrl || ""));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("http/https URL만 지원해요.");
    }
    if (parsed.username || parsed.password) {
      throw new Error("URL에 계정/비밀번호가 들어 있지 않게 해 주세요.");
    }
    if (!(await isAllowedHost(parsed.hostname, allowLocal))) {
      throw new Error("내부/사설 주소 링크는 열 수 없어요.");
    }

    browser = await chromium.launch({ args: LAUNCH_ARGS, headless: true });
    const page = await browser.newPage({ userAgent: "JD-Fit-Demo/1.0" });
    await page.goto(parsed.href, { waitUntil: "domcontentloaded", timeout: TIMEOUT_MS });
    await page.waitForLoadState("networkidle", { timeout: IDLE_TIMEOUT_MS }).catch(() => {});
    if (SETTLE_MS > 0) await page.waitForTimeout(SETTLE_MS);
    await page.addStyleTag({ content: "body { white-space: pre-wrap !important; }" }).catch(() => {});

    if (/^(www\.)?wanted\.co\.kr$/.test(parsed.hostname)) {
      const more = page.getByText("상세 정보 더 보기", { exact:true }).first();
      if (await more.isVisible()) await more.click({ timeout:2000 }).catch(() => {});
    }
    let text = await page.locator("body").innerText();
    if (/^(www\.)?(jobkorea|saramin)\.co\.kr$/.test(parsed.hostname)) {
      for (const frame of page.frames().slice(1, 10)) {
        const body = await frame.locator("body").innerText({ timeout:800 }).catch(() => "");
        if (/담당\s*업무|자격\s*요건|우대\s*사항/.test(body)) text = body + "\n채용절차\n" + text;
      }
    }
    const searchHtml = parsed.pathname === "/zf_user/search" ? await page.content() : undefined;
    const title = await page.title().catch(() => "");

    return {
      ok: true,
      text,
      title,
      searchHtml,
      finalUrl: page.url(),
      bytes: Buffer.byteLength(text),
      mode: "js",
      ms: Date.now() - started,
      warnings: ["JS 렌더링"]
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
      ms: Date.now() - started
    };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

module.exports = { renderPageText, LAUNCH_ARGS, TIMEOUT_MS };