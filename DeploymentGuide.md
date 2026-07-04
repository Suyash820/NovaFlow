# Deployment Guide

This document describes how to deploy the NovaFlow monorepo to production environments.

---

## 1. Prerequisites
- Docker & Docker Compose
- Node.js (v18+)
- Production PostgreSQL database (e.g. AWS RDS or GCP Cloud SQL)
- Managed Redis cluster (e.g. AWS ElastiCache)

---

## 2. Production Environment Variables
Set these variables in your hosting environment (do not use raw `.env` files in production):

| Variable | Description | Example |
| :--- | :--- | :--- |
| `NODE_ENV` | Environment context | `production` |
| `PORT` | API server port | `3000` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host:5432/db` |
| `REDIS_URL` | Redis connection endpoint | `redis://host:6379` |
| `JWT_SECRET` | Signing key for Access Tokens | *[Secure Random string]* |
| `JWT_REFRESH_SECRET` | Signing key for Refresh Tokens | *[Secure Random string]* |

---

## 3. Deployment Steps

### Step 1: Migrate the Database
Run migrations against the production database:
```bash
npx prisma migrate deploy --schema=apps/backend/prisma/schema.prisma
```

### Step 2: Build the Modules
Run the production build:
```bash
npm run build
```

### Step 3: Run the Services
Deploy the compiled javascript files as independent services using process managers (like PM2 or Docker containers):

#### 1. API Server Nodes (Scale to N instances)
```bash
node apps/backend/dist/server.js
```

#### 2. Worker Daemon Instances (Scale to N instances)
```bash
node apps/worker/dist/index.js
```

#### 3. Frontend Static Hosting
Vite builds the static assets to `apps/frontend/dist`. Deploy these assets to CDN platforms (like AWS S3 + CloudFront or Netlify).
