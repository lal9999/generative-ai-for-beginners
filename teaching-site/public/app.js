/**
 * 课程门户前端。负责路由、课文展示、本地进度和 AI 练习。
 */

const app = document.querySelector("#app");
const PROGRESS_KEY = "course-portal-progress";

/** @type {any} */
let catalogCache = null;

/**
 * 读取本地已读进度。
 * @returns {Record<string, boolean>}
 */
function readProgress() {
  try {
    return JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
  } catch {
    return {};
  }
}

/**
 * 标记一课为已读。
 * @param {string} lessonId
 */
function markRead(lessonId) {
  const progress = readProgress();
  progress[lessonId] = true;
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
}

/**
 * 请求 JSON 接口。
 * @param {string} url
 * @param {RequestInit} [options]
 * @returns {Promise<any>}
 */
async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data;
}

/**
 * 读取课程目录。
 * @returns {Promise<any>}
 */
async function loadCatalog() {
  if (!catalogCache) {
    catalogCache = await fetchJson("/api/catalog");
  }
  return catalogCache;
}

/**
 * 站内跳转。
 * @param {string} href
 */
function navigate(href) {
  history.pushState({}, "", href);
  render().catch(showError);
}

/**
 * 显示错误。
 * @param {unknown} error
 */
function showError(error) {
  const message = error instanceof Error ? error.message : "页面加载失败";
  app.innerHTML = `<section class="hero"><h1>页面暂时打不开</h1><p>${escapeHtml(message)}</p></section>`;
}

/**
 * 转义 HTML。
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * 渲染门户主页。
 * @param {any} catalog
 */
function renderPortal(catalog) {
  const progress = readProgress();
  const readCount = catalog.lessons.filter((lesson) => progress[lesson.id]).length;
  const courseCards = catalog.courses
    .map((course) => {
      const action = course.status === "open"
        ? `<a class="button" href="${course.href}" data-link>进入课程</a>`
        : `<span class="badge soon">即将开设</span>`;
      return `<article class="card">
        <span class="badge ${course.status === "open" ? "open" : "soon"}">${course.status === "open" ? "已开设" : "预留"}</span>
        <h2>${escapeHtml(course.title)}</h2>
        <p>${escapeHtml(course.description)}</p>
        <p>${course.lessonCount} 课 · 已读 ${readCount} 课</p>
        ${action}
      </article>`;
    })
    .join("");

  app.innerHTML = `
    <section class="hero">
      <h1>课程门户</h1>
      <p>这里会陆续放入多门课。现在可以先学「生成式 AI 入门」。阅读课文时，可以直接向课程助教提问，也可以在练习台试用提示词。</p>
    </section>
    <section class="course-grid">${courseCards}</section>
  `;
}

/**
 * 渲染课程首页。
 * @param {any} catalog
 */
function renderCourse(catalog) {
  const course = catalog.courses.find((item) => item.id === "genai");
  const progress = readProgress();
  const cards = catalog.lessons
    .map((lesson) => {
      const done = progress[lesson.id] ? " · 已读" : "";
      return `<article class="card">
        <span class="badge ${lesson.kind}">${lesson.kind === "build" ? "构建" : "学习"}</span>
        <h3>${lesson.id} ${escapeHtml(lesson.catalogTitle)}</h3>
        <p>${escapeHtml(lesson.summary)}${done}</p>
        <a class="button" href="/courses/genai/lessons/${lesson.id}" data-link>开始本课</a>
      </article>`;
    })
    .join("");

  app.innerHTML = `
    <section class="hero">
      <h1>${escapeHtml(course.title)}</h1>
      <p>${escapeHtml(course.description)}</p>
    </section>
    <section class="lesson-grid">${cards}</section>
  `;
}

/**
 * 绑定课程助教、练习台和代码讲解。
 * @param {any} detail
 */
function bindLessonTools(detail) {
  const replyBox = document.querySelector("#reply");
  const input = document.querySelector("#prompt");
  const sendButton = document.querySelector("#send");
  const tabs = [...document.querySelectorAll("[data-mode]")];
  let mode = "tutor";
  /** @type {Array<{role: string, content: string}>} */
  let history = [];

  const placeholders = {
    tutor: "例如：用更简单的话讲讲这一课的重点。",
    playground: "输入你想试验的提示词。",
    explain: "可以直接发送，让助教讲解本课示例。",
  };

  /**
   * 切换练习类型。
   * @param {string} nextMode
   */
  function setMode(nextMode) {
    mode = nextMode;
    history = [];
    tabs.forEach((tab) => tab.classList.toggle("active", tab.getAttribute("data-mode") === mode));
    input.placeholder = placeholders[mode] || "";
    replyBox.textContent = detail.aiReady
      ? "结果会显示在这里。"
      : "教学站还没有配置 DeepSeek 密钥。课文可以继续阅读，AI 练习暂时不可用。";
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.getAttribute("data-mode") || "tutor"));
  });

  sendButton.addEventListener("click", async () => {
    const message = mode === "explain" && !input.value.trim()
      ? "请逐段讲解本课示例代码。"
      : input.value.trim();
    if (!message) {
      replyBox.textContent = "请先输入内容。";
      return;
    }
    sendButton.disabled = true;
    replyBox.textContent = "正在请求 DeepSeek Flash…";
    try {
      const data = await fetchJson("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode,
          lessonId: detail.lesson.id,
          message,
          history,
        }),
      });
      history.push({ role: "user", content: message }, { role: "assistant", content: data.reply });
      replyBox.textContent = data.reply;
    } catch (error) {
      replyBox.textContent = error instanceof Error ? error.message : "请求失败";
    } finally {
      sendButton.disabled = false;
    }
  });

  setMode(detail.example ? "tutor" : "tutor");
  if (!detail.example) {
    const explainTab = document.querySelector('[data-mode="explain"]');
    if (explainTab) explainTab.hidden = true;
  }
}

/**
 * 渲染单课页面。
 * @param {string} lessonId
 */
async function renderLesson(lessonId) {
  const detail = await fetchJson(`/api/lessons/${lessonId}`);
  markRead(lessonId);
  const exampleBlock = detail.example
    ? `<h2>本课示例</h2>
       <p class="muted">原课程示例对接的是 OpenAI 或 Azure。本站现场调用统一使用 DeepSeek Flash。</p>
       <pre class="example-box"><code>${escapeHtml(detail.example.text)}</code></pre>`
    : `<p class="muted">本课以阅读和练习为主，没有单独的代码示例。</p>`;
  const assignmentBlock = detail.lesson.assignmentPath
    ? `<h2>作业</h2>
       <p>作业文件：<a href="${detail.lesson.sourceUrl}" target="_blank" rel="noreferrer">${escapeHtml(detail.lesson.assignmentPath)}</a></p>
       ${detail.lesson.assignmentText ? `<pre class="example-box"><code>${escapeHtml(detail.lesson.assignmentText.slice(0, 1800))}</code></pre>` : "<p class=\"muted\">原课程这份作业文件目前是空的，可先完成本页练习。</p>"}`
    : `<h2>作业</h2><p class="muted">本课以阅读理解和提示词练习为主。</p>`;

  app.innerHTML = `
    <section class="lesson-layout">
      <article class="lesson-main">
        <p><a href="/courses/genai" data-link>返回课程目录</a></p>
        <span class="badge ${detail.lesson.kind}">${detail.lesson.kind === "build" ? "构建" : "学习"}</span>
        <div class="lesson-body">${detail.html}</div>
        ${exampleBlock}
        ${assignmentBlock}
        <div class="pager">
          ${detail.prev ? `<a class="button" href="/courses/genai/lessons/${detail.prev}" data-link>上一课</a>` : "<span></span>"}
          ${detail.next ? `<a class="button" href="/courses/genai/lessons/${detail.next}" data-link>下一课</a>` : "<span></span>"}
        </div>
      </article>
      <aside class="lesson-side">
        <h2>课堂练习</h2>
        <p class="muted">不用填写 API Key。请求由教学站服务端发给 DeepSeek Flash。</p>
        <div class="tabs">
          <button type="button" data-mode="tutor" class="active">课程助教</button>
          <button type="button" data-mode="playground">提示词练习</button>
          <button type="button" data-mode="explain">代码讲解</button>
        </div>
        <textarea id="prompt" placeholder="例如：用更简单的话讲讲这一课的重点。"></textarea>
        <p><button type="button" id="send">发送</button></p>
        <div class="reply" id="reply">结果会显示在这里。</div>
      </aside>
    </section>
  `;
  bindLessonTools(detail);
}

/**
 * 按当前地址渲染页面。
 * @returns {Promise<void>}
 */
async function render() {
  const catalog = await loadCatalog();
  const path = location.pathname;
  document.title = "课程门户";

  if (path === "/" || path === "") {
    renderPortal(catalog);
    return;
  }
  if (path === "/courses/genai") {
    document.title = "生成式 AI 入门";
    renderCourse(catalog);
    return;
  }
  const lessonMatch = path.match(/^\/courses\/genai\/lessons\/(\d{2})$/);
  if (lessonMatch) {
    document.title = `第 ${lessonMatch[1]} 课`;
    await renderLesson(lessonMatch[1]);
    return;
  }
  app.innerHTML = `<section class="hero"><h1>没有这个页面</h1><p><a href="/" data-link>回到课程门户</a></p></section>`;
}

document.body.addEventListener("click", (event) => {
  const link = event.target.closest("a[data-link]");
  if (!link) return;
  const href = link.getAttribute("href");
  if (!href || href.startsWith("http")) return;
  event.preventDefault();
  navigate(href);
});

window.addEventListener("popstate", () => {
  render().catch(showError);
});

render().catch(showError);
