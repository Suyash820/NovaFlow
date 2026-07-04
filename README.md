# NovaFlow — Distributed Job Scheduler

NovaFlow is a production-grade, highly available, and fault-tolerant distributed job scheduling platform built as a multi-tenant monorepo. It features atomic priority claiming, transactional state transitions, delayed/cron schedule tasks, custom retry engines, and real-time operations dashboards.

---

## Technical Stack

- **Monorepo Manager**: NPM Workspaces
- **Core Engine**: Node.js & TypeScript
- **Backend API**: Express & Socket.IO
- **Database**: PostgreSQL (via Prisma ORM)
- **Cache & Throttling**: Redis (via ioredis)
- **Frontend Dashboard**: React, Vite, TailwindCSS, Recharts

---

## Monorepo Layout

```text
novaflow/
├── apps/
│   ├── backend/    # REST API Gateway & WebSockets server
│   ├── worker/     # Distributable Worker Daemon polling engine
│   └── frontend/   # DevOps Operations React Control Center
├── packages/
│   └── shared/     # Unified validation schemas, types, and logging utilities
├── docker/
│   └── docker-compose.yml # PostgreSQL and Redis infrastructure container specs
└── package.json    # Root Workspace configurations
```

---

## Installation & Setup

### Prerequisites
- Node.js (v18+)
- Docker & Docker Desktop

### 1. Configure Environment Variables
Copy `.env.example` to `.env` in the root directory:
```bash
cp .env.example .env
```

Ensure your `.env` contains the required configuration details:
```ini
PORT=3000
DATABASE_URL=postgresql://novaflow_user:novaflow_password@localhost:5432/novaflow_db?schema=public
REDIS_URL=redis://localhost:6379
JWT_SECRET=super-secret-jwt-key
JWT_REFRESH_SECRET=super-secret-refresh-key
```

### 2. Start Supporting Infrastructure
Spin up PostgreSQL and Redis services:
```bash
npm run docker:up
```

### 3. Setup Database Schema
Execute Prisma migrations to generate client structures and initialize database tables:
```bash
npx prisma migrate dev --schema=apps/backend/prisma/schema.prisma
```

### 4. Build the Monorepo
Compile TypeScript modules in all workspaces:
```bash
npm run build
```

### 5. Launch Runtimes
To run components locally:
- **Backend API Server**: `npm run dev -w apps/backend`
- **Worker Daemon Process**: `npm run dev -w apps/worker`
- **Frontend Dashboard**: `npm run dev -w apps/frontend`

---

## Features
- **Atomic Concurrency Claims**: Employs raw SQL `FOR UPDATE SKIP LOCKED` for reliable, race-condition-free claiming.
- **DAG Workflow Dependencies**: Enforces parent-child job structures, preventing cyclic transitions during ingestion.
- **Fail-Safe Rate Limiting**: Token-bucket API and queue throttlers automatically fail-open if Redis encounters outages.
- **Distributed Leader Elections**: Uses owner-based distributed locks with Lua scripts to prevent duplicate cron generators.
