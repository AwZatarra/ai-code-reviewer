# 🤖 AI Code Reviewer

Backend que funciona como un **revisor inteligente de Pull Requests**.

Analiza cambios en GitHub automáticamente, construye contexto del PR, usa **LLMs + AST + memoria histórica del repositorio** para generar observaciones útiles y reducir ruido.  
Además, incorpora **feedback humano, métricas, retrieval híbrido y reglas de supresión** para evitar comentarios repetitivos o de poco valor.

En pocas palabras: este proyecto busca que el code review sea **más rápido, más consistente y menos dependiente de revisión manual desde cero**.

---

## 🚀 Qué hace

El flujo principal del sistema ya cubre esto:

- recibe webhooks de Pull Requests desde GitHub
- descarga metadata, diff y archivos modificados
- analiza archivos **TypeScript / JavaScript** con AST
- construye contexto técnico del PR
- ejecuta revisión inteligente con **OpenAI**
- genera hallazgos estructurados por tipo, severidad y confianza
- guarda resultados en **PostgreSQL**
- publica comentarios automáticos en el PR
- registra **feedback humano** sobre cada hallazgo
- calcula métricas de calidad del reviewer
- usa **retrieval heurístico + vectorial con pgvector**
- aplica **suppression rules** para evitar repetir hallazgos de bajo valor
- compara variantes del reviewer para evaluar cuál mete menos ruido

---

## ✨ Diferencial técnico

- mezcla **LLM + análisis determinista**
- usa **AST** para enriquecer contexto, no solo diff plano
- incorpora **feedback humano real**
- tiene **memoria histórica por repositorio**
- usa **embeddings + pgvector** para retrieval semántico
- aplica **post-filtrado determinista** antes de publicar comentarios
- permite evaluar variantes como:
  - baseline
  - heuristic
  - hybrid
  - hybrid with suppression

No es un simple lint con esteroides.  
Es una base seria para un **“senior engineer virtual”** orientado a code review.

---

## 🛠️ Tecnologías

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

## 📦 Cómo instalarlo

### 1. Clonar el repositorio

```bash
git clone https://github.com/AwZatarra/ai-code-reviewer.git
cd ai-code-reviewer
```

### 2. Instalar dependencias

```bash
npm install
```

### 3. Configurar variables de entorno

Crea tu archivo `.env` con valores como estos:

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

## ▶️ Cómo arrancarlo

### 1. Levantar PostgreSQL

Si estás usando Docker:

```bash
docker compose up -d
```

### 2. Sincronizar esquema base

```bash
npm run prisma:generate
npm run prisma:push
```

### 3. Levantar la API

```bash
npm run dev
```

La API queda disponible en:

```text
http://localhost:3001
```

---

## ✅ Cómo probarlo rápido

### 1. Health check

```bash
curl http://localhost:3001/api/health
```

### 2. Enviar webhook de PR

```bash
POST /api/webhooks/github
```

### 3. Consultar review de un PR

```bash
GET /api/reviews/:owner/:repo/:pullNumber
```

### 4. Ejecutar review manual

```bash
POST /api/reviews/:owner/:repo/:pullNumber/run
```

### 5. Ver feedback y métricas

```bash
GET /api/reviews/:owner/:repo/:pullNumber/feedback
GET /api/metrics/feedback
GET /api/evaluation/:owner/:repo/:pullNumber
GET /api/evaluation/metrics
```

---

## 📌 Estado actual

Implementado y validado en el proyecto:

- webhook ingestion GitHub
- PR snapshot + diff processing
- AST parsing para TS/JS
- review con LLM
- persistencia de reviews y findings
- publish automático de comentarios
- feedback humano por finding
- métricas operativas
- retrieval heurístico
- retrieval vectorial con **pgvector**
- ranking híbrido
- suppression rules
- post-filter determinista
- evaluación comparativa entre variantes

---

## 💡 Valor del proyecto

AI Code Reviewer demuestra experiencia real en:

- backend engineering
- integración con GitHub
- LLM workflows aplicados a código
- retrieval híbrido
- sistemas con feedback humano
- reducción de ruido en automatizaciones
- evaluación de calidad de un reviewer automático
- diseño de pipelines técnicos end-to-end

No es solo “IA comentando código”.  
Es un backend pensado para convertir el code review en un proceso **más útil, más medible y más escalable**.

---

## 👨‍💻 Autor

**Pool Rivera Molina**

- GitHub: [poolriveramolina](https://github.com/AwZatarra)
- LinkedIn: [Pool Rivera Molina](https://www.linkedin.com/in/pool-rivera-molina/)

---

## ⚡ Quickstart ultra corto

```bash
# 1. instalar dependencias
npm install

# 2. levantar postgres
# (por ejemplo con docker compose)
docker compose up -d

# 3. sincronizar esquema
npm run prisma:generate
npm run prisma:push

# 4. levantar backend
npm run dev

# 5. probar health
curl http://localhost:3001/api/health
```
