/**
 * 从课程仓库生成教学站所需的课文、配图、示例和目录数据。
 * 部署包只包含 teaching-site/，因此生成结果会写进本目录并提交。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SITE_ROOT, "..");
const ZH_ROOT = path.join(REPO_ROOT, "translations", "zh-CN");
const CONTENT_ROOT = path.join(SITE_ROOT, "content");
const IMAGE_ROOT = path.join(SITE_ROOT, "public", "images");

/** @typedef {"learn" | "build"} LessonKind */

/**
 * @typedef {object} LessonSeed
 * @property {string} id
 * @property {string} slug
 * @property {string} title
 * @property {LessonKind} kind
 * @property {string} summary
 * @property {string | null} example
 * @property {string | null} assignment
 */

/** @type {LessonSeed[]} */
const LESSONS = [
  { id: "00", slug: "00-course-setup", title: "课程设置", kind: "learn", summary: "准备学习环境，了解本课如何开始。", example: null, assignment: null },
  { id: "01", slug: "01-introduction-to-genai", title: "生成式 AI 和 LLM 简介", kind: "learn", summary: "了解什么是生成式 AI，以及大型语言模型如何工作。", example: null, assignment: null },
  { id: "02", slug: "02-exploring-and-comparing-different-llms", title: "探索并比较不同的 LLM", kind: "learn", summary: "按使用场景比较和选择合适的模型。", example: null, assignment: null },
  { id: "03", slug: "03-using-generative-ai-responsibly", title: "负责任地使用生成式 AI", kind: "learn", summary: "认识风险，并学习负责任地构建生成式 AI 应用。", example: null, assignment: null },
  { id: "04", slug: "04-prompt-engineering-fundamentals", title: "了解提示工程基础", kind: "learn", summary: "练习写出更清楚、更有效的提示词。", example: "python/aoai-assignment.ipynb", assignment: "python/aoai-assignment.ipynb" },
  { id: "05", slug: "05-advanced-prompts", title: "创建高级提示", kind: "learn", summary: "用提示工程技巧提升模型输出质量。", example: "python/aoai-assignment.py", assignment: "python/aoai-assignment.py" },
  { id: "06", slug: "06-text-generation-apps", title: "构建文本生成应用", kind: "build", summary: "用模型接口做一个文本生成应用。", example: "python/aoai-app.py", assignment: "python/aoai-assignment.ipynb" },
  { id: "07", slug: "07-building-chat-applications", title: "构建聊天应用", kind: "build", summary: "学习如何把对话能力接到应用里。", example: "js-githubmodels/app.js", assignment: "python/aoai-assignment.ipynb" },
  { id: "08", slug: "08-building-search-applications", title: "构建搜索应用和向量数据库", kind: "build", summary: "用嵌入向量做语义搜索。", example: "typescript/search-app/src/main.ts", assignment: "python/aoai-assignment.ipynb" },
  { id: "09", slug: "09-building-image-applications", title: "构建图像生成应用", kind: "build", summary: "了解图像生成应用的基本做法。本站现场调用仍以文本模型为主。", example: "python/aoai-app.py", assignment: "python/aoai-assignment.ipynb" },
  { id: "10", slug: "10-building-low-code-ai-applications", title: "构建低代码 AI 应用", kind: "build", summary: "用低代码工具搭建生成式 AI 应用。", example: null, assignment: "assignment.md" },
  { id: "11", slug: "11-integrating-with-function-calling", title: "使用函数调用集成外部应用", kind: "build", summary: "让模型按约定调用外部函数。", example: "js-githubmodels/app.js", assignment: "python/aoai-assignment.ipynb" },
  { id: "12", slug: "12-designing-ux-for-ai-applications", title: "为 AI 应用设计用户体验", kind: "learn", summary: "为生成式 AI 应用设计更清楚的交互。", example: null, assignment: null },
  { id: "13", slug: "13-securing-ai-applications", title: "保护生成式 AI 应用", kind: "learn", summary: "认识常见威胁，并学习基本防护方法。", example: null, assignment: null },
  { id: "14", slug: "14-the-generative-ai-application-lifecycle", title: "生成式 AI 应用生命周期", kind: "learn", summary: "了解 LLMOps 和上线后的管理方式。", example: null, assignment: null },
  { id: "15", slug: "15-rag-and-vector-databases", title: "检索增强生成 (RAG) 和向量数据库", kind: "build", summary: "把检索结果交给模型，减少凭空作答。", example: "notebook-rag-vector-databases.ipynb", assignment: "notebook-rag-vector-databases.ipynb" },
  { id: "16", slug: "16-open-source-models", title: "开源模型和 Hugging Face", kind: "build", summary: "认识开源模型，以及如何从模型库取用。", example: null, assignment: null },
  { id: "17", slug: "17-ai-agents", title: "构建 AI 智能体", kind: "build", summary: "让模型按步骤使用工具完成任务。", example: "python/agent.py", assignment: null },
  { id: "18", slug: "18-fine-tuning", title: "微调 LLM", kind: "learn", summary: "了解为什么微调、何时微调，以及基本流程。", example: "python/openai/oai-assignment.ipynb", assignment: "python/openai/oai-assignment.ipynb" },
  { id: "19", slug: "19-slm", title: "使用 SLM 构建", kind: "learn", summary: "了解小型语言模型的优势和适用场景。", example: "python/foundrylocal-chat.py", assignment: null },
  { id: "20", slug: "20-mistral", title: "使用 Mistral 模型构建", kind: "learn", summary: "认识 Mistral 系列模型的特点和差异。", example: "python/githubmodels-assignment.ipynb", assignment: "python/githubmodels-assignment.ipynb" },
  { id: "21", slug: "21-meta", title: "使用 Meta 模型构建", kind: "learn", summary: "认识 Meta 系列模型的特点和差异。", example: "python/githubmodels-assignment.ipynb", assignment: "python/githubmodels-assignment.ipynb" },
];

/**
 * 确保目录存在。
 * @param {string} dir
 */
function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

/**
 * 读取文本；文件不存在时返回空字符串。
 * @param {string} filePath
 * @returns {string}
 */
function readText(filePath) {
  if (!fs.existsSync(filePath)) return "";
  return fs.readFileSync(filePath, "utf8");
}

/**
 * 从笔记本中抽出代码单元，便于在网页上阅读。
 * @param {string} filePath
 * @returns {string}
 */
function notebookToText(filePath) {
  const raw = readText(filePath);
  if (!raw) return "";
  try {
    const notebook = JSON.parse(raw);
    const cells = Array.isArray(notebook.cells) ? notebook.cells : [];
    const chunks = [];
    for (const cell of cells) {
      if (cell.cell_type !== "code") continue;
      const source = Array.isArray(cell.source) ? cell.source.join("") : String(cell.source || "");
      if (source.trim()) chunks.push(source.replace(/\s+$/, ""));
      if (chunks.length >= 4) break;
    }
    return chunks.join("\n\n# ---\n\n");
  } catch {
    return raw.slice(0, 4000);
  }
}

/**
 * 读取示例或作业文件。笔记本会转成代码摘录。
 * @param {string} lessonSlug
 * @param {string | null} relativePath
 * @returns {{ path: string, language: string, text: string } | null}
 */
function loadSnippet(lessonSlug, relativePath) {
  if (!relativePath) return null;
  const filePath = path.join(REPO_ROOT, lessonSlug, relativePath);
  if (!fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  let text = "";
  let language = "text";
  if (ext === ".ipynb") {
    text = notebookToText(filePath);
    language = "python";
  } else {
    text = readText(filePath);
    if (ext === ".py") language = "python";
    else if (ext === ".ts") language = "typescript";
    else if (ext === ".js") language = "javascript";
    else if (ext === ".md") language = "markdown";
  }
  if (!text.trim()) return null;
  const lines = text.split("\n");
  if (lines.length > 120) {
    text = `${lines.slice(0, 120).join("\n")}\n\n# 其余内容见原课程文件 ${lessonSlug}/${relativePath}`;
  }
  return { path: `${lessonSlug}/${relativePath}`, language, text };
}

/**
 * 复制课程横幅图。优先使用较小的中文 webp，没有时再用英文 png。
 * @param {string} lessonId
 * @param {string} lessonSlug
 * @returns {string | null}
 */
function copyBanner(lessonId, lessonSlug) {
  const zhDir = path.join(REPO_ROOT, "translated_images", "zh-CN");
  if (fs.existsSync(zhDir)) {
    const match = fs.readdirSync(zhDir).find((name) => name.startsWith(`${lessonId}-lesson-banner`) && name.endsWith(".webp"));
    if (match) {
      const dest = `${lessonId}-lesson-banner.webp`;
      fs.copyFileSync(path.join(zhDir, match), path.join(IMAGE_ROOT, dest));
      return `/images/${dest}`;
    }
  }
  const png = path.join(REPO_ROOT, lessonSlug, "images", `${lessonId}-lesson-banner.png`);
  if (fs.existsSync(png)) {
    const dest = `${lessonId}-lesson-banner.png`;
    fs.copyFileSync(png, path.join(IMAGE_ROOT, dest));
    return `/images/${dest}`;
  }
  return null;
}

/**
 * 把课文里的相对链接改成教学站路由，并替换横幅图地址。
 * @param {string} markdown
 * @param {string | null} bannerUrl
 * @returns {string}
 */
function rewriteMarkdown(markdown, bannerUrl) {
  let output = markdown.replace(/\]\(\.\.\/(\d{2}-[a-z0-9-]+)\/README\.md(?:\?[^)]*)?\)/g, (_match, slug) => {
    const id = slug.slice(0, 2);
    return `](/courses/genai/lessons/${id})`;
  });
  output = output.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, src) => {
    if (bannerUrl && /lesson-banner/i.test(src)) {
      return `![${alt}](${bannerUrl})`;
    }
    if (/^https?:\/\//i.test(src)) return match;
    return "";
  });
  output = output.replace(/\]\((?:\.\.\/)+translated_images\/[^)]+\)/g, "](#)");
  return output;
}

/**
 * 读取课文标题。第 16 课中文稿没有一级标题，回退到目录标题。
 * @param {string} markdown
 * @param {string} fallback
 * @returns {string}
 */
function extractTitle(markdown, fallback) {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : fallback;
}

ensureDir(CONTENT_ROOT);
ensureDir(path.join(CONTENT_ROOT, "lessons"));
ensureDir(path.join(CONTENT_ROOT, "examples"));
ensureDir(IMAGE_ROOT);

const catalogLessons = [];

for (const lesson of LESSONS) {
  const markdownPath = path.join(ZH_ROOT, lesson.slug, "README.md");
  const markdown = readText(markdownPath);
  if (!markdown.trim()) {
    throw new Error(`缺少中文课文: ${markdownPath}`);
  }
  const banner = copyBanner(lesson.id, lesson.slug);
  const rewritten = rewriteMarkdown(markdown, banner);
  fs.writeFileSync(path.join(CONTENT_ROOT, "lessons", `${lesson.id}.md`), rewritten, "utf8");

  const example = loadSnippet(lesson.slug, lesson.example);
  const assignment = loadSnippet(lesson.slug, lesson.assignment);
  if (example) {
    fs.writeFileSync(
      path.join(CONTENT_ROOT, "examples", `${lesson.id}.json`),
      JSON.stringify(example, null, 2),
      "utf8",
    );
  } else if (fs.existsSync(path.join(CONTENT_ROOT, "examples", `${lesson.id}.json`))) {
    fs.unlinkSync(path.join(CONTENT_ROOT, "examples", `${lesson.id}.json`));
  }

  catalogLessons.push({
    id: lesson.id,
    slug: lesson.slug,
    title: extractTitle(markdown, lesson.title) || lesson.title,
    catalogTitle: lesson.title,
    kind: lesson.kind,
    summary: lesson.summary,
    banner,
    hasExample: Boolean(example),
    examplePath: example ? example.path : null,
    assignmentPath: assignment ? assignment.path : lesson.assignment ? `${lesson.slug}/${lesson.assignment}` : null,
    assignmentText: assignment ? assignment.text : "",
    sourceUrl: `https://github.com/lal9999/generative-ai-for-beginners/tree/main/${lesson.slug}`,
  });
}

const catalog = {
  site: {
    name: "课程门户",
    betaHost: "course.astrolin.app",
    futureHost: "innovel.ai",
  },
  courses: [
    {
      id: "genai",
      title: "生成式 AI 入门",
      subtitle: "面向初学者的 22 课中文课程",
      description: "从概念、提示词到文本生成、检索增强和智能体，按课阅读，并在页面上直接向课程助教提问、试用提示词。",
      status: "open",
      lessonCount: catalogLessons.length,
      href: "/courses/genai",
    },
  ],
  lessons: catalogLessons,
};

fs.writeFileSync(path.join(CONTENT_ROOT, "catalog.json"), JSON.stringify(catalog, null, 2), "utf8");
console.log(`已生成 ${catalogLessons.length} 课内容`);
