const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { chromium } = require('playwright');

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 8080);
const ROOT = __dirname;
const TIMEOUT_MS = 8000;
const JS_TIMEOUT_MS = Number(process.env.JS_TIMEOUT_MS || 30000);
const SARAMIN_AJAX_TIMEOUT_MS = Number(process.env.SARAMIN_AJAX_TIMEOUT_MS || 20000);
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const ALLOW_LOCAL = process.env.ALLOW_LOCAL === '1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
};

const FIXTURE = `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>테스트 공고</title></head>
<body>
  <h1>테스트 공고</h1>
  <h2>담당 업무</h2>
  <ul>
    <li>커머스 프로모션 기획·운영</li>
    <li>판매 데이터 확인 및 보고</li>
  </ul>
  <h2>자격 요건</h2>
  <ul>
    <li>기획·데이터 관련 경력 2년 이상</li>
    <li>스프레드시트 활용 가능자</li>
  </ul>
  <h2>우대 사항</h2>
  <ul>
    <li>이커머스 운영 경험</li>
    <li>SQL 사용 가능자</li>
  </ul>
  <h2>학력</h2>
  <ul><li>무관</li></ul>
</body>
</html>`;

const JS_FIXTURE = `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>JS 테스트 공고</title></head>
<body>
  <h1>JS 테스트 공고</h1>
  <div id="out"></div>
  <script>
    setTimeout(function () {
      document.getElementById('out').innerHTML =
        '<h2>담당 업무</h2><ul><li>JS 프로모션 기획</li></ul>' +
        '<h2>자격 요건</h2><ul><li>JS 경력 1년 이상</li></ul>' +
        '<h2>우대 사항</h2><ul><li>JS 경험</li></ul>';
    }, 1000);
  </script>
</body>
</html>`;

function isPrivateIp(ip) {
  if (ip === '::1' || ip === '::' || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80') || ip.startsWith('ff')) return true;
  if (ip.includes(':')) return false;
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

function isPrivateHostname(hostname) {
  if (!net.isIP(hostname)) return false;
  return isPrivateIp(hostname);
}

function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true }, (error, addresses) => {
    if (error) return callback(error);
    if (!ALLOW_LOCAL && addresses.some((entry) => isPrivateIp(entry.address))) {
      const error = new Error('내부/사설 주소 링크는 열 수 없어요.');
      error.code = 'EPRIVATE';
      return callback(error);
    }
    if (options && options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

function fetchPage(target, redirects) {
  if (!ALLOW_LOCAL && isPrivateHostname(target.hostname)) {
    return Promise.reject(new Error('내부/사설 주소 링크는 열 수 없어요.'));
  }
  return new Promise((resolve, reject) => {
    const client = target.protocol === 'https:' ? https : http;
    const request = client.get(target, { lookup: safeLookup, timeout: TIMEOUT_MS }, (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        if (redirects >= MAX_REDIRECTS) return reject(new Error('리다이렉트가 너무 많아요.'));
        let next;
        try {
          next = new URL(response.headers.location, target);
        } catch (error) {
          return reject(new Error('리다이렉트 주소를 해석할 수 없어요.'));
        }
        if (next.protocol !== 'http:' && next.protocol !== 'https:') {
          return reject(new Error('http/https 링크만 지원할게요.'));
        }
        return fetchPage(next, redirects + 1).then(resolve, reject);
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        response.resume();
        return reject(new Error(`페이지를 열지 못했어요 (HTTP ${response.statusCode}).`));
      }

      const contentType = response.headers['content-type'] || '';
      if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
        response.resume();
        return reject(new Error('HTML/텍스트 페이지가 아니라서 지원하지 않아요.'));
      }

      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          response.destroy();
          reject(new Error('페이지가 너무 커요.'));
        } else {
          chunks.push(chunk);
        }
      });
      response.on('end', () => resolve({
        buffer: Buffer.concat(chunks),
        finalUrl: target.href,
        contentType
      }));
      response.on('error', reject);
    });

    request.on('timeout', () => request.destroy(new Error('시간이 초과됐어요.')));
    request.on('error', reject);
  });
}

function isSaraminRecruitingUrl(target) {
  return /(^|\.)saramin\.co\.kr$/i.test(target.hostname) && /[?&]rec_idx=\d+/.test(target.href);
}

async function fetchSaraminAjax(target) {
  const match = target.href.match(/saramin\.co\.kr\/.*[?&]rec_idx=(\d+)/);
  if (!match) throw new Error('사람인 공고의 rec_idx를 찾지 못했어요.');
  const recIdx = match[1];
  const response = await fetch('https://www.saramin.co.kr/zf_user/jobs/relay/view-ajax', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      'Referer': `https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=${recIdx}`,
      'Origin': 'https://www.saramin.co.kr',
      'User-Agent': 'JD-Link-Prototype/1.0'
    },
    body: new URLSearchParams({ rec_idx: recIdx, rec_seq: '0', view_type: 'search' }),
    redirect: 'follow',
    signal: AbortSignal.timeout(SARAMIN_AJAX_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`사람인 AJAX 요청이 실패했어요 (HTTP ${response.status}).`);
  const contentType = response.headers.get('content-type') || '';
  if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
    throw new Error('사람인 AJAX 응답이 HTML/텍스트가 아니에요.');
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > MAX_BYTES) throw new Error('사람인 AJAX 응답이 너무 커요.');
  const html = decodeBuffer(buffer, contentType);
  return {
    text: normalizeText(htmlToText(html)),
    title: getTitle(html),
    bytes: buffer.length,
    finalUrl: target.href
  };
}

let browser;

async function getBrowser() {
  if (!browser) browser = await chromium.launch({ headless: true });
  return browser;
}

async function fetchWithBrowser(target) {
  const client = await getBrowser();
  const context = await client.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 1024 }
  });
  try {
    const page = await context.newPage();
    let response;
    try {
      response = await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: JS_TIMEOUT_MS });
    } catch (error) {
      if (String(error.message).includes('Timeout')) {
        throw new Error(`페이지 로딩이 ${JS_TIMEOUT_MS / 1000}초 안에 끝나지 않았어요. 링크를 일반 브라우저에서 열어 확인한 뒤 텍스트/캡처로 진행해 주세요. (원인: ${error.message})`, { cause: error });
      }
      throw error;
    }
    if (!response || response.status() < 200 || response.status() >= 400) {
      throw new Error(`페이지를 열지 못했어요 (HTTP ${response ? response.status() : '?'}).`);
    }
    await page.waitForTimeout(3000);

    const collect = async () => {
      const parts = [];
      for (const frame of page.frames()) {
        try {
          const text = await frame.locator('body').innerText({ timeout: 3000 });
          if (text && text.trim()) parts.push(text);
        } catch (error) {
          // 프레임별 실패는 건너뛰고 남은 텍스트를 사용해요.
        }
      }
      return normalizeText(parts.join('\n'));
    };

    let text = await collect();
    if (text.length < 80 || !/(담당\s*업무|자격\s*요건|우대\s*사항)/.test(text)) {
      for (const label of ['채용공고', '상세요강']) {
        const loc = page.getByText(label, { exact: false }).first();
        try {
          if (await loc.isVisible({ timeout: 1000 })) {
            await loc.click({ timeout: 2000 });
            await page.waitForTimeout(1500);
          }
        } catch (error) {
          // 클릭이 안 되면 넘어가요.
        }
      }
      text = await collect();
    }
    return { text, title: await page.title() };
  } finally {
    await context.close();
  }
}

function decodeBuffer(buffer, contentType) {
  const match = /charset=([^;]+)/i.exec(contentType);
  const charset = match ? match[1].trim().replace(/["']/g, '') : 'utf-8';
  try {
    return new TextDecoder(charset, { fatal: false }).decode(buffer);
  } catch (error) {
    return new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  }
}

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function htmlToText(html) {
  let text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  text = text.replace(/<\/(p|div|li|tr|h[1-6]|section|article)\s*>/gi, '\n');
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<[^>]+>/g, ' ');
  text = decodeEntities(text);

  return text
    .split('\n')
    .map((line) => line.replace(/[ \t\r]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function normalizeText(text) {
  return text
    .replace(/업무\s*사항/gi, '담당 업무')
    .replace(/수행\s*업무/gi, '담당 업무')
    .replace(/자격\s*요건/gi, '자격 요건')
    .replace(/우대\s*사항/gi, '우대 사항')
    .replace(/학력\s*사항/gi, '학력');
}

function getTitle(html) {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return match ? match[1].replace(/\s+/g, ' ').trim() : '';
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(body);
}

const server = http.createServer((request, response) => {
  const requestUrl = new URL(request.url, `http://${HOST}:${PORT}`);

  if (request.method === 'POST' && requestUrl.pathname === '/api/fetch') {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
      if (body.length > 4096) {
        request.destroy();
        sendJson(response, 413, { ok: false, error: '요청이 너무 커요.' });
      }
    });
    request.on('end', async () => {
      let payload;
      try {
        payload = JSON.parse(body || '{}');
      } catch (error) {
        return sendJson(response, 400, { ok: false, error: '요청 형식이 올바르지 않아요.' });
      }

      let target;
      try {
        target = new URL(String(payload.url || ''));
      } catch (error) {
        return sendJson(response, 400, { ok: false, error: '올바른 링크가 아니에요.' });
      }
      if (target.protocol !== 'http:' && target.protocol !== 'https:') {
        return sendJson(response, 400, { ok: false, error: 'http/https 링크만 지원할게요.' });
      }
      if (target.username || target.password) {
        return sendJson(response, 400, { ok: false, error: '링크에 계정/비밀번호가 들어 있지 않게 해 주세요.' });
      }

      const mode = String(payload.mode || 'auto');
      if (!['auto', 'static', 'js'].includes(mode)) {
        return sendJson(response, 400, { ok: false, error: 'mode는 auto/static/js 중 하나여야 해요.' });
      }

      const started = Date.now();
      let saraminError = null;
      let staticText = '';
      let staticTitle = '';
      let staticFinalUrl = target.href;
      let staticBytes = 0;
      let staticError = null;

      if (mode === 'auto' && isSaraminRecruitingUrl(target)) {
        try {
          const saramin = await fetchSaraminAjax(target);
          if (saramin.text.length >= 80 && /(담당\s*업무|자격\s*요건|우대\s*사항)/.test(saramin.text)) {
            sendJson(response, 200, {
              ok: true,
              mode: 'saramin-ajax',
              title: saramin.title,
              text: saramin.text,
              finalUrl: target.href,
              bytes: saramin.bytes,
              ms: Date.now() - started
            });
            return;
          }
          saraminError = new Error('AJAX 응답에서 공고 본문을 찾지 못했어요.');
        } catch (error) {
          saraminError = error;
        }
      }

      try {
        const page = await fetchPage(target, 0);
        const html = decodeBuffer(page.buffer, page.contentType);
        staticText = normalizeText(htmlToText(html));
        staticTitle = getTitle(html);
        staticFinalUrl = page.finalUrl;
        staticBytes = page.buffer.length;
      } catch (error) {
        staticError = error;
      }

      const staticLooksComplete = staticText.length >= 80 && /(담당\s*업무|자격\s*요건|우대\s*사항)/.test(staticText);

      if (mode === 'js') {
        try {
          const js = await fetchWithBrowser(target);
          if (js.text.length < 80 || !/(담당\s*업무|자격\s*요건|우대\s*사항)/.test(js.text)) {
            return sendJson(response, 502, {
              ok: false,
              error: 'JS 렌더링에서도 공고 본문을 찾지 못했어요. 텍스트 입력이나 캡처로 진행해 주세요.',
              mode: 'js',
              staticError: staticError ? staticError.message : null,
              ms: Date.now() - started
            });
          }
          sendJson(response, 200, {
            ok: true,
            mode: 'js',
            title: js.title,
            text: js.text,
            finalUrl: target.href,
            bytes: 0,
            ms: Date.now() - started
          });
        } catch (error) {
          sendJson(response, 502, {
            ok: false,
            error: 'JS 렌더링으로 본문을 열지 못했어요. 텍스트 입력이나 캡처로 진행해 주세요.',
            mode: 'js',
            staticError: staticError ? staticError.message : null,
            jsError: error.message,
            ms: Date.now() - started
          });
        }
        return;
      }

      if (staticLooksComplete) {
        sendJson(response, 200, {
          ok: true,
          mode: 'static',
          title: staticTitle,
          text: staticText,
          finalUrl: staticFinalUrl,
          bytes: staticBytes,
          ms: Date.now() - started
        });
        return;
      }

      if (mode === 'static') {
        return sendJson(response, 502, {
          ok: false,
          error: '본문에서 공고 내용을 찾지 못했어요. 텍스트 입력이나 캡처로 진행해 주세요.',
          length: staticText.length,
          preview: staticText.slice(0, 500),
          staticError: staticError ? staticError.message : null,
          ajaxError: saraminError ? saraminError.message : null,
          ms: Date.now() - started
        });
      }

      try {
        const js = await fetchWithBrowser(target);
        if (js.text.length < 80 || !/(담당\s*업무|자격\s*요건|우대\s*사항)/.test(js.text)) {
          return sendJson(response, 502, {
            ok: false,
            error: 'JS 렌더링에서도 공고 본문을 찾지 못했어요. 텍스트 입력이나 캡처로 진행해 주세요.',
            mode: 'js',
            staticError: staticError ? staticError.message : null,
            ms: Date.now() - started
          });
        }
        sendJson(response, 200, {
          ok: true,
          mode: 'js',
          title: js.title,
          text: js.text,
          finalUrl: target.href,
          bytes: 0,
          ms: Date.now() - started
        });
      } catch (error) {
        sendJson(response, 502, {
          ok: false,
          error: '정적/JS 모두 본문을 찾지 못했어요. 텍스트 입력이나 캡처로 진행해 주세요.',
          staticError: staticError ? staticError.message : null,
          jsError: error.message,
          ajaxError: saraminError ? saraminError.message : null,
          ms: Date.now() - started
        });
      }
    });
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/fixture' && process.env.NODE_ENV === 'test') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(FIXTURE);
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/js-fixture' && process.env.NODE_ENV === 'test') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(JS_FIXTURE);
    return;
  }

  if (request.method === 'GET' || request.method === 'HEAD') {
    const pathname = requestUrl.pathname === '/' ? '/index.html' : decodeURIComponent(requestUrl.pathname);
    const filePath = path.join(ROOT, pathname);
    if (!filePath.startsWith(ROOT)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }
    fs.readFile(filePath, (error, data) => {
      if (error) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('파일을 찾지 못했어요.');
        return;
      }
      const extension = path.extname(filePath).toLowerCase();
      response.writeHead(200, { 'Content-Type': MIME[extension] || 'application/octet-stream' });
      if (request.method === 'HEAD') response.end();
      else response.end(data);
    });
    return;
  }

  response.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end('Method Not Allowed');
});

server.listen(PORT, HOST, () => {
  console.log(`JD link prototype: http://${HOST}:${PORT}/`);
});
