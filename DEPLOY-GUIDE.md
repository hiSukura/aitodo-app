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

## 三、创建 Vercel KV 数据库（数据存储）

1. 构建完成后，进入项目 Dashboard
2. 顶部菜单点击 **Storage**
3. 点击 **Connect Store** → 选择 **KV**
4. 如果还没有 KV 数据库，点击 **Create New**
   - Name: `ai-todo-kv`
   - Region: 选 `Hong Kong (HKG)` 或 `Singapore (SIN)`（离国内近）
5. 点击 **Create**，系统会自动把连接信息注入为环境变量

## 四、配置智谱 AI API Key

1. 在项目 Dashboard，点击顶部 **Settings** → 左侧 **Environment Variables**
2. 点击 **Add New**
   - Name: `ZHIPU_API_KEY`
   - Value: `e3722412e9524c11bc48c789184d8ea9.FltMZ4fPiwChbIPc`
3. 点击 **Save**
4. 回到项目主页，点击 **Redeploy** 重新部署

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
