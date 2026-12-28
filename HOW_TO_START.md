# 🚀 Quickstart & Setup Guide: AI Agent Platform (Devin Clone)

Welcome to the **Devin AI Platform**! This autonomous software engineering system generates production-ready code, verifies work in a local sandbox, displays real-time web previews, and allows 1-click pushes to GitHub repositories.

---

## ⚡ TL;DR (Quick Start)

If Docker is already running and dependencies are installed:

```bash
# 1. Start PostgreSQL Database
docker-compose up -d

# 2. Push Prisma Schema (first time only)
cd apps/api && npx prisma contract emit && npx prisma db init && cd ../..

# 3. Start Frontend & Backend concurrently
npm run dev
```

- 🌐 **Web UI**: [http://localhost:5180](http://localhost:5180)
- 🔌 **Backend API**: [http://localhost:3000](http://localhost:3000)
- 📖 **Swagger API Docs**: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)
- 🗄️ **Database**: `localhost:5432` (`root` / `password` / `ai_agent_platform`)

---

## 🤖 Recommended Free AI APIs for Elite Coding Output

If the output you received previously wasn't high quality, it was because the model was set to an invalid identifier (`gemini-3.5-flash-lite`). We have updated the backend to use **`gemini-2.0-flash`** by default.

Here are the best **free** API options that excel at autonomous coding:

| Provider | Model | Free Tier Limits | Why It's Recommended |
|---|---|---|---|
| **Google AI Studio** *(Default)* | `gemini-3.8-flash` | **15 RPM / 1M TPM / 1,500 RPD free** | 🏆 **Top Recommendation.** Google's newest and fastest production model. Exceptional coding benchmark scores, low latency, and free tier. |
| **Google AI Studio** | `gemini-3.5-flash` | **15 RPM / 1M TPM / 1,500 RPD free** | Automatic fallback model if gemini-3.8-flash hits rate limits. |
| **Groq Cloud** | `qwen-2.5-coder-32b` or `llama-3.3-70b-versatile` | **Free tier (generous rate limits)** | Blazing fast token generation (~250 tokens/sec), purpose-built coding model. |
| **OpenRouter** | `google/gemini-2.0-flash-exp:free` | **Free tier available** | Easy unified API key with zero cost on `:free` tagged models. |
| **GitHub Models** | `gpt-4o` or `claude-3.5-sonnet` | **Free for developers via GitHub token** | Accessible directly with your existing GitHub personal developer account. |

### How to Configure Your Free Model:
Edit `apps/api/.env`:
```env
# Google AI Studio API Key (Get free key at https://aistudio.google.com/)
GEMINI_API_KEY="your-google-ai-studio-api-key"

# Configurable Model (Defaults to gemini-3.8-flash)
AI_MODEL="gemini-3.8-flash"

# Max autonomous agent steps before stopping (Default: 15)
AGENT_MAX_STEPS=15
```

---

## 📋 Prerequisites

1. **Node.js**: `v18.0.0` or higher (`node -v`)
2. **npm**: `v9+` or `v10+` (`npm -v`)
3. **Docker & Docker Compose**: Ensure Docker Desktop / daemon is active (`docker ps`)
4. **Google Gemini API Key**: [Get a free key here](https://aistudio.google.com/)

---

## 🛠️ Step-by-Step Launch Instructions

### Step 1: Install Dependencies
Run this in the root of the project to install all workspace packages:
```bash
npm install
```

---

### Step 2: Start PostgreSQL
Spin up the PostgreSQL 15 container in detached mode:
```bash
docker-compose up -d
```
> Verify that the container is running:
> ```bash
> docker ps
> ```

---

### Step 3: Configure Environment Variables
Copy the example environment file:
```bash
cp apps/api/.env.example apps/api/.env
```

Ensure `apps/api/.env` has your valid API key:
```env
DATABASE_URL="postgresql://root:password@localhost:5432/ai_agent_platform"
PORT=3000
FRONTEND_URL="http://localhost:5180"
JWT_SECRET="replace-with-a-private-random-secret"
ENABLE_DEV_LOGIN=true
GEMINI_API_KEY="your-gemini-api-key"
AI_MODEL="gemini-3.8-flash"
AGENT_MAX_STEPS=15
```
`ENABLE_DEV_LOGIN` is for local development only; disable it in production. GitHub sign-in additionally requires valid `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` OAuth credentials, with the callback URL set to `http://localhost:3000/auth/github/callback`.

---

### Step 4: Initialize the Database (Prisma 8 ORM)
Sync the Prisma contract schema with the live PostgreSQL instance:
```bash
cd apps/api
npx prisma contract emit
npx prisma db init
cd ../..
```

---

### Step 5: Launch the Application
Run the root start command:
```bash
npm run dev
```

Both frontend and backend will boot up concurrently:
- Open your browser to [http://localhost:5180](http://localhost:5180).

---

## 🧪 Automated Testing & Verification

To verify that all features work properly (including project creation, agent stops, and git integration), use our built-in test suite:

### Option 1: Live API Test Suite (15 Testcases)
Start your backend server (`npm run dev` or `cd apps/api && npm run start:dev`), then in another terminal run:
```bash
./test-api.sh
```
This automatically tests:
1. `POST /auth/dev-login` — JWT Authentication
2. `GET /auth/me` — User verification
3. `POST /orgs` — Organization creation
4. `GET /orgs` — Organization listing
5. `POST /orgs/:id/projects` — **Project creation with custom tech stack & repository**
6. `POST /orgs/:id/projects` — **Duplicate project name conflict detection (409 Conflict)**
7. `GET /orgs/:id/projects` — Project listing
8. `POST /projects/:id/env-vars` — Environment secret storage
9. `GET /projects/:id/env-vars` — Environment secret retrieval
10. `POST /projects/:id/sessions` — Sandbox session initialization
11. `GET /sessions/:id/git/status` — Git repository status inspection
12. `POST /sessions/:id/stop` — Session stop controller
13. `POST /sessions/:id/prompt/stop` — Agent task abort controller
14. `DELETE /projects/:id` — Project deletion
15. `DELETE /orgs/:id` — Organization deletion

### Option 2: Unit Tests (Vitest)
```bash
cd apps/api
npm run test
```
Runs unit tests for `ProjectsService`, `GitService`, and `AppController`.

---

## 🚀 Key Features & How to Use

### 1. 🐙 GitHub Push Option (Direct Git Integration)
You can now push all code changes generated by Devin directly to any GitHub repository!
1. Go to the **Devin Workspace** tab.
2. In the top right of the workspace panel, click **"Push to GitHub"** (or use the button in the **Code Changes** diff header).
3. The interactive Git Push Modal appears:
   - **Repository URL**: Pre-filled from your project settings, or enter `https://github.com/username/repo.git`.
   - **Target Branch**: Enter your branch (defaults to `main`).
   - **Personal Access Token (PAT)**: Paste your GitHub token (with `repo` scope from `github.com/settings/tokens`).
   - **Commit Message**: Customize your commit message.
4. Click **"Commit & Push"** — the backend initializes git, stages files, creates the commit, and pushes to remote with full feedback!

### 2. 👥 User Roles & Repository Visibility
The UI now prominently displays your active role and repo access:
- **Header Badge**: Shows your role (`OWNER`, `MANAGER`, `DEVELOPER`, `VIEWER`) and accessible repository count (e.g. `3 Repos`).
- **Sidebar**: Displays your active role in the organization and badges on navigation items.
- **Auth & Profile Page**: Complete multi-tenant breakdown showing your active organizations, repositories, and account switcher to test different roles.

### 3. 🖥️ Real-Time Live Preview
Whenever you ask Devin to build a web application, dashboard, or game:
- Devin automatically creates `index.html` with responsive styles and interactive JavaScript.
- Switch to the **Live Preview** tab to view, click, and interact with the running web app immediately.
- Test responsive viewports using the **Desktop**, **Tablet**, and **Mobile** toggles.

### 4. 🔍 Inspect Diffs & Terminal Traces
- **Code Changes Tab**: Unified colored diff viewer showing every file modified, added, or deleted.
- **Terminal Tab**: macOS-style console showing commands run by the agent along with exit codes, stdout, and stderr.
- **Workspace Files Tab**: Tree of all generated files in the session.

---

## 🛑 Troubleshooting

### 1. `Port 5432 is already allocated`
A local PostgreSQL instance is running on your machine.
- Stop local postgres: `brew services stop postgresql` (macOS)
- Or change port in `docker-compose.yml` to `"5433:5432"` and update `DATABASE_URL` in `apps/api/.env`.

### 2. `Agent stops early or produces low quality output`
- Check `AI_MODEL` in `apps/api/.env`. Set it to `gemini-2.0-flash`.
- Increase `AGENT_MAX_STEPS=15` or `20` if building large multi-file applications.

### 3. `GitHub Push Authentication Failed`
- GitHub requires a Personal Access Token (PAT) for git operations over HTTPS.
- Go to [GitHub Settings -> Tokens (Classic)](https://github.com/settings/tokens).
- Generate a new token with the `repo` scope checked, and paste it into the token field in the push modal.
