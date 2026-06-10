# AI智能待办中心 - 部署到 Vercel 指南（零命令行版）

## 一、把代码传到 GitHub（全程在浏览器里完成）

1. 打开 https://github.com/new
2. Repository name 填 `ai-todo-app`（或任意名字）
3. 选择 **Public**（Vercel 免费版只支持 Public 仓库）
4. 点击 **Create repository**
5. 在新仓库页面，找到 **"uploading an existing file"** 链接并点击
6. 把 `C:\Users\midoo\WorkBuddy\2026-05-19-task-11\ai-todo-app` 文件夹里的以下内容拖拽上传：
   - `api/` 文件夹（包含 lib.js、tasks/、ai/、config/）
   - `public/` 文件夹（包含 index.html）
   - `package.json`
   - `vercel.json`
   - `.gitignore`
   - `README.md`（可选）
   
   **不要上传**：`node_modules/`、`tasks.db`、`.env`、`uploads/`
7. 点击 **Commit changes**

## 二、在 Vercel 创建项目

1. 打开 https://vercel.com/new
2. 用 GitHub 账号登录（如果没有会自动跳转注册）
3. 在 Import Git Repository 列表里找到刚才创建的 `ai-todo-app`，点击 **Import**
4. Project Name 保持默认或改个名字
5. Framework Preset 选 **Other**
6. 点击 **Deploy**

等待构建完成（约 30-60 秒）。

## 三、创建 Upstash Redis 数据库（免费数据存储）

1. 打开 https://upstash.com/ 并注册账号（支持 GitHub 登录）
2. 进入 Console 后点击 **Create Database**
   - Name: `ai-todo-redis`
   - Region: 选 `AP Northeast (Tokyo)` 或 `AP Southeast (Singapore)`（离国内近）
   - 类型保持默认 **Regional**
3. 点击 **Create**，进入数据库详情页
4. 点击顶部 **Details** 标签页，找到以下两个值：
   - `UPSTASH_REDIS_REST_URL` — 复制这个 URL
   - `UPSTASH_REDIS_REST_TOKEN` — 复制这个 Token

## 四、配置环境变量

1. 回到 Vercel 项目 Dashboard，点击顶部 **Settings** → 左侧 **Environment Variables**
2. 依次添加以下环境变量：
   - Name: `KV_REST_API_URL`，Value: 粘贴 Upstash 的 `UPSTASH_REDIS_REST_URL`
   - Name: `KV_REST_API_TOKEN`，Value: 粘贴 Upstash 的 `UPSTASH_REDIS_REST_TOKEN`
   - Name: `ZHIPU_API_KEY`，Value: `e3722412e9524c11bc48c789184d8ea9.FltMZ4fPiwChbIPc`
3. 每个变量选 **Production / Preview / Development** 全勾选
4. 点击 **Save**
5. 回到项目主页，点击 **Redeploy** 重新部署

## 五、完成！

部署成功后，Vercel 会给你一个 `.vercel.app` 结尾的永久网址，比如：
`https://ai-todo-app-xxx.vercel.app`

这个地址在任何设备、任何网络都能访问，无需启动本地后端。

---

## 后续：绑定自定义域名（可选）

1. 项目 Dashboard → Settings → Domains
2. 输入你自己的域名（如 `todo.yourdomain.com`）
3. 按提示添加 DNS 解析记录

---

## 本地开发（可选）

如果想在本地继续开发，保留原有的 `server.js` + SQLite 方案即可：
```bash
node server.js
```
`vercel.json` 和 `api/` 文件夹不会影响本地开发，它们是并行的两套运行方式。
