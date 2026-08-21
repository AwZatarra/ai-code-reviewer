# 🤖 AI Code Reviewer

Backend that works as an **intelligent Pull Request reviewer**.

It automatically analyzes changes on GitHub, builds PR context, and uses **LLMs + AST + historical repository memory** to generate useful observations and reduce noise.  
It also incorporates **human feedback, metrics, hybrid retrieval, and suppression rules** to avoid repetitive or low-value comments.

In short: this project aims to make code review **faster, more consistent, and less dependent on starting manual reviews from scratch**.

---

## 🚀 What it does

The system's main flow already covers the following:

- receives Pull Request webhooks from GitHub
- downloads metadata, diff, and modified files
- analyzes **TypeScript / JavaScript** files using AST
- builds technical context for the PR
- runs intelligent reviews with **OpenAI**
- generates structured findings by type, severity, and confidence
- stores results in **PostgreSQL**
- publishes automatic comments on the PR
- records **human feedback** for each finding
- calculates reviewer quality metrics
- uses **heuristic + vector retrieval with pgvector**
- applies **suppression rules** to avoid repeating low-value findings
- compares reviewer variants to evaluate which one introduces less noise

---

## ✨ Technical differentiators

- combines **LLM + deterministic analysis**
- uses **AST** to enrich context, not just a plain diff
- incorporates **real human feedback**
- has **historical memory per repository**
- uses **embeddings + pgvector** for semantic retrieval
- applies **deterministic post-filtering** before publishing comments
- allows evaluating variants such as:
  - baseline
  - heuristic
  - hybrid
  - hybrid with suppression

It is not just linting on steroids.  
It is a serious foundation for a **“virtual senior engineer”** focused on code review.

---

## 🛠️ Technologies

- **Node.js**
- **TypeScript**
- **Fastify**
- **PostgreSQL**
- **Prisma**
- **OpenAI API**
- **pgvector**
- **GitHub REST API**
- **Babel Parser / Traverse (AST)**
- **Docker**

---

## 📦 How to install it

### 1. Clone the repository

```bash
git clone https://github.com/AwZatarra/ai-code-reviewer.git
cd ai-code-reviewer
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create your `.env` file with values like these:

```env
PORT=3001
HOST=0.0.0.0
NODE_ENV=development

GITHUB_TOKEN=github_pat_xxxxxxxxxxxxxxxxx
GITHUB_WEBHOOK_SECRET=super_secret_webhook_key
GITHUB_API_BASE_URL=https://api.github.com

DATABASE_URL=postgresql://postgres:postgres@localhost:5432/ai_code_reviewer?schema=public

OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxx
OPENAI_MODEL=gpt-4o-mini

AUTO_REVIEW_ENABLED=true
AUTO_PUBLISH_REVIEW_COMMENTS=true
AUTO_PUBLISH_EMPTY_REVIEWS=false

RETRIEVAL_ENABLED=true
RETRIEVAL_MAX_ITEMS=12
RETRIEVAL_ACCEPTED_LIMIT=4
RETRIEVAL_REJECTED_LIMIT=4
RETRIEVAL_PARTIAL_LIMIT=4

EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIMENSIONS=1536
VECTOR_RETRIEVAL_ENABLED=true
VECTOR_RETRIEVAL_LIMIT=5
```

---

## ▶️ How to run it

### 1. Start PostgreSQL

If you are using Docker:

```bash
docker compose up -d
```

### 2. Synchronize the base schema

```bash
npm run prisma:generate
npm run prisma:push
```

### 3. Start the API

```bash
npm run dev
```

The API will be available at:

```text
http://localhost:3001
```

---

## ✅ How to test it quickly

### 1. Health check

```bash
curl http://localhost:3001/api/health
```

### 2. Send a PR webhook

```bash
POST /api/webhooks/github
```

### 3. Retrieve a PR review

```bash
GET /api/reviews/:owner/:repo/:pullNumber
```

### 4. Run a manual review

```bash
POST /api/reviews/:owner/:repo/:pullNumber/run
```

### 5. View feedback and metrics

```bash
GET /api/reviews/:owner/:repo/:pullNumber/feedback
GET /api/metrics/feedback
GET /api/evaluation/:owner/:repo/:pullNumber
GET /api/evaluation/metrics
```

---

## 📌 Current status

Implemented and validated in the project:

- GitHub webhook ingestion
- PR snapshot + diff processing
- AST parsing for TS/JS
- LLM-based review
- persistence of reviews and findings
- automatic comment publishing
- human feedback per finding
- operational metrics
- heuristic retrieval
- vector retrieval with **pgvector**
- hybrid ranking
- suppression rules
- deterministic post-filter
- comparative evaluation between variants

---

## 💡 Project value

AI Code Reviewer demonstrates real experience in:

- backend engineering
- GitHub integration
- LLM workflows applied to code
- hybrid retrieval
- systems with human feedback
- noise reduction in automation
- quality evaluation of an automated reviewer
- end-to-end technical pipeline design

It is not just “AI commenting on code.”  
It is a backend designed to turn code review into a **more useful, more measurable, and more scalable** process.

---

## 👨‍💻 Author

**Pool Rivera Molina**

- GitHub: [poolriveramolina](https://github.com/AwZatarra)
- LinkedIn: [Pool Rivera Molina](https://www.linkedin.com/in/pool-rivera-molina/)

---

## ⚡ Ultra-short quickstart

```bash
# 1. install dependencies
npm install

# 2. start postgres
# (for example with docker compose)
docker compose up -d

# 3. synchronize schema
npm run prisma:generate
npm run prisma:push

# 4. start backend
npm run dev

# 5. test health
curl http://localhost:3001/api/health
```
