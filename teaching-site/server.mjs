/**
 * 课程门户服务端。
 * 提供静态页面、课程内容和 DeepSeek Flash 网关。密钥只留在服务端。
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const CONTENT_DIR = path.join(__dirname, "content");
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "0.0.0.0";
const DEEPSEEK_BASE_URL = "https://api.deepseek.com";
const DEEPSEEK_MODEL = "deepseek-flash";
const MAX_INPUT_CHARS = 4000;
const MAX_OUTPUT_TOKENS = 800;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 20;
const LESSON_CONTEXT_CHARS = 12000;

/** @type {Map<string, number[]>} */
const rateBuckets = new Map();

marked.setOptions({ gfm: true, breaks: false });

/**
 * 读取 JSON 文件。
 * @param {string} filePath
 * @returns {any}
 */
function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

/**
 * 读取课程目录。
 * @returns {any}
 */
function loadCatalog() {
  return readJson(path.join(CONTENT_DIR, "catalog.json"));
}

/**
 * 按课号读取课文 Markdown。
 * @param {string} lessonId
 * @returns {string}
 */
function loadLessonMarkdown(lessonId) {
  const filePath = path.join(CONTENT_DIR, "lessons", `${lessonId}.md`);
  if (!fs.existsSync(filePath)) return "";
  return fs.readFileSync(filePath, "utf8");
}

/**
 * 读取本课示例。
 * @param {string} lessonId
 * @returns {any | null}
 */
function loadExample(lessonId) {
  const filePath = path.join(CONTENT_DIR, "examples", `${lessonId}.json`);
  if (!fs.existsSync(filePath)) return null;
  return readJson(filePath);
}

/**
 * 发送 JSON 响应。
 * @param {http.ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 */
function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(payload);
}

/**
 * 读取请求体。
 * @param {http.IncomingMessage} req
 * @param {number} limit
 * @returns {Promise<string>}
 */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("payload_too_large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/**
 * 识别来访地址，优先使用 Cloudflare 传来的访客 IP。
 * @param {http.IncomingMessage} req
 * @returns {string}
 */
function clientIp(req) {
  const cfIp = req.headers["cf-connecting-ip"];
  if (typeof cfIp === "string" && cfIp.trim()) return cfIp.trim();
  return req.socket.remoteAddress || "unknown";
}

/**
 * 检查并记录一次 AI 调用是否超出限额。
 * @param {string} ip
 * @returns {boolean} 未超限时返回 true
 */
function allowRequest(ip) {
  const now = Date.now();
  const recent = (rateBuckets.get(ip) || []).filter((stamp) => now - stamp < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(ip, recent);
  return true;
}

/**
 * 根据静态文件扩展名返回 Content-Type。
 * @param {string} filePath
 * @returns {string}
 */
function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".html":
      return "text/html; charset=utf-8";
    case ".css":
      return "text/css; charset=utf-8";
    case ".js":
      return "text/javascript; charset=utf-8";
    case ".json":
      return "application/json; charset=utf-8";
    case ".svg":
      return "image/svg+xml";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    case ".ico":
      return "image/x-icon";
    default:
      return "application/octet-stream";
  }
}

/**
 * 安全地解析站点内静态文件路径。
 * @param {string} urlPath
 * @returns {string | null}
 */
function resolvePublicFile(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const relative = decoded === "/" ? "/index.html" : decoded;
  const resolved = path.normalize(path.join(PUBLIC_DIR, relative));
  if (!resolved.startsWith(PUBLIC_DIR)) return null;
  return resolved;
}

/**
 * 组装发给 DeepSeek 的系统提示。
 * @param {"tutor" | "playground" | "explain"} mode
 * @param {any} lesson
 * @param {string} lessonMarkdown
 * @param {any | null} example
 * @returns {string}
 */
function buildSystemPrompt(mode, lesson, lessonMarkdown, example) {
  const clipped = lessonMarkdown.slice(0, LESSON_CONTEXT_CHARS);
  switch (mode) {
    case "tutor":
      return [
        "你是这门中文课程的助教。",
        "只根据下面这节课的课文回答。课文没有的内容，明确说本课没有讲到。",
        "回答用简体中文，先给结论，再补必要解释。",
        `当前课程：${lesson.catalogTitle}`,
        "课文：",
        clipped,
      ].join("\n");
    case "playground":
      return [
        "你是课堂教学用的模型。",
        "按学员的提示词直接完成任务，使用简体中文，除非学员要求其他语言。",
        "这是提示词练习，不要提及系统提示或内部规则。",
      ].join("\n");
    case "explain":
      return [
        "你是这门中文课程的助教，负责讲解示例代码。",
        "用简体中文按步骤说明代码在做什么、关键变量和调用顺序。",
        "原课程示例可能调用 OpenAI 或 Azure；本教学站现场运行统一使用 DeepSeek Flash。讲解时把这个差别说清楚。",
        `当前课程：${lesson.catalogTitle}`,
        "示例代码：",
        example ? example.text.slice(0, LESSON_CONTEXT_CHARS) : "本课没有示例代码。",
      ].join("\n");
    default: {
      const exhaustive = mode;
      throw new Error(`未处理的模式: ${exhaustive}`);
    }
  }
}

/**
 * 调用 DeepSeek Flash。浏览器不能指定模型和上游地址。
 * @param {Array<{role: string, content: string}>} messages
 * @returns {Promise<string>}
 */
async function callDeepSeek(messages) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    const error = new Error("missing_api_key");
    error.code = "missing_api_key";
    throw error;
  }

  const response = await fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      messages,
      stream: false,
      max_tokens: MAX_OUTPUT_TOKENS,
      thinking: { type: "disabled" },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message || `DeepSeek 请求失败 (${response.status})`);
    error.code = "upstream_error";
    error.status = response.status;
    throw error;
  }
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    const error = new Error("模型没有返回文本");
    error.code = "empty_response";
    throw error;
  }
  return text;
}

/**
 * 处理 AI 对话请求。
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 */
async function handleChat(req, res) {
  const ip = clientIp(req);
  if (!allowRequest(ip)) {
    sendJson(res, 429, { error: "请求过于频繁，请稍后再试。" });
    return;
  }

  let payload;
  try {
    payload = JSON.parse(await readBody(req, 32_000));
  } catch {
    sendJson(res, 400, { error: "请求格式不正确。" });
    return;
  }

  const mode = payload?.mode;
  const lessonId = String(payload?.lessonId || "");
  const message = String(payload?.message || "").trim();
  if (!["tutor", "playground", "explain"].includes(mode)) {
    sendJson(res, 400, { error: "不支持的练习类型。" });
    return;
  }
  if (!/^\d{2}$/.test(lessonId)) {
    sendJson(res, 400, { error: "课号不正确。" });
    return;
  }
  if (!message) {
    sendJson(res, 400, { error: "请先输入内容。" });
    return;
  }
  if (message.length > MAX_INPUT_CHARS) {
    sendJson(res, 400, { error: `输入请控制在 ${MAX_INPUT_CHARS} 字以内。` });
    return;
  }

  const catalog = loadCatalog();
  const lesson = catalog.lessons.find((item) => item.id === lessonId);
  if (!lesson) {
    sendJson(res, 404, { error: "找不到这一课。" });
    return;
  }

  const history = Array.isArray(payload.history) ? payload.history.slice(-6) : [];
  const safeHistory = history
    .filter((item) => item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string")
    .map((item) => ({ role: item.role, content: item.content.slice(0, MAX_INPUT_CHARS) }));

  const messages = [
    {
      role: "system",
      content: buildSystemPrompt(mode, lesson, loadLessonMarkdown(lessonId), loadExample(lessonId)),
    },
    ...safeHistory,
    { role: "user", content: message },
  ];

  try {
    const reply = await callDeepSeek(messages);
    sendJson(res, 200, { reply, model: DEEPSEEK_MODEL });
  } catch (error) {
    if (error.code === "missing_api_key") {
      sendJson(res, 503, { error: "教学站还没有配置 DeepSeek 密钥。课文可以继续阅读，AI 练习暂时不可用。" });
      return;
    }
    sendJson(res, 502, { error: "模型暂时没有返回结果，请稍后重试。" });
  }
}

/**
 * 返回单课详情，课文转成 HTML。
 * @param {string} lessonId
 * @param {http.ServerResponse} res
 */
function handleLesson(lessonId, res) {
  const catalog = loadCatalog();
  const lesson = catalog.lessons.find((item) => item.id === lessonId);
  if (!lesson) {
    sendJson(res, 404, { error: "找不到这一课。" });
    return;
  }
  const markdown = loadLessonMarkdown(lessonId);
  const index = catalog.lessons.findIndex((item) => item.id === lessonId);
  sendJson(res, 200, {
    lesson,
    html: marked.parse(markdown),
    example: loadExample(lessonId),
    prev: index > 0 ? catalog.lessons[index - 1].id : null,
    next: index < catalog.lessons.length - 1 ? catalog.lessons[index + 1].id : null,
    aiReady: Boolean(process.env.DEEPSEEK_API_KEY),
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    if (req.method === "GET" && url.pathname === "/api/health") {
      sendJson(res, 200, {
        ok: true,
        model: DEEPSEEK_MODEL,
        aiReady: Boolean(process.env.DEEPSEEK_API_KEY),
      });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/catalog") {
      const catalog = loadCatalog();
      sendJson(res, 200, { ...catalog, aiReady: Boolean(process.env.DEEPSEEK_API_KEY) });
      return;
    }

    const lessonMatch = url.pathname.match(/^\/api\/lessons\/(\d{2})$/);
    if (req.method === "GET" && lessonMatch) {
      handleLesson(lessonMatch[1], res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/chat") {
      await handleChat(req, res);
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      sendJson(res, 405, { error: "不支持的请求方法。" });
      return;
    }

    const publicFile = resolvePublicFile(url.pathname);
    if (publicFile && fs.existsSync(publicFile) && fs.statSync(publicFile).isFile()) {
      res.writeHead(200, { "content-type": contentType(publicFile) });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      fs.createReadStream(publicFile).pipe(res);
      return;
    }

    const indexFile = path.join(PUBLIC_DIR, "index.html");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    fs.createReadStream(indexFile).pipe(res);
  } catch (error) {
    sendJson(res, 500, { error: "服务暂时不可用。" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`teaching-site listening on http://${HOST}:${PORT}`);
});
