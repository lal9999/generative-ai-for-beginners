# 课程门户

这是中文课程门户。第一门课是「生成式 AI 入门」。以后可以继续往门户里加课。

## 本地运行

```bash
cd teaching-site
npm install
npm run build
npm start
```

浏览器打开 `http://127.0.0.1:4173`。

## DeepSeek

服务端读取环境变量 `DEEPSEEK_API_KEY`，调用 `https://api.deepseek.com`，模型固定为 `deepseek-flash`。

没有密钥时，课文和导航仍可使用，AI 练习会提示尚未配置。

## 部署

- 内测域名：`course.astrolin.app`
- 正式域名以后再接到 `innovel.ai`
- 只部署 `teaching-site/`，不要把整个课程仓库当网站发布

Cloudflare 上把该主机名指到本服务，并在运行环境中配置 `DEEPSEEK_API_KEY`。服务会读取 `CF-Connecting-IP` 做访问限额。

## 版权

课程内容改编自 Microsoft Generative AI for Beginners，MIT 许可。中文课文来自机器翻译。
