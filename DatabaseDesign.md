# Database Design Document

NovaFlow utilizes **PostgreSQL** as the primary storage engine to enforce ACID transactions, strong referential constraints, and support atomic row-level locking (`FOR UPDATE SKIP LOCKED`).

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Organization : owns
    Organization ||--o{ Project : hosts
    Project ||--o{ Queue : configures
    Queue ||--o{ Job : groups
    Job ||--o{ RetryHistory : logs
    Job ||--o{ JobLog : audits
    Queue ||--o{ QueueMetric : tracks
```

---

## Data Schema Models

### 1. User & Tenancy Groupings
- **`User`**: Contains authentication credentials and profile information.
- **`Organization`**: Multi-tenant isolation boundaries owned by a user.
- **`Project`**: Logical workspaces grouped inside organizations.

### 2. Queue Configuration & Throttle Metrics
- **`Queue`**: Configures individual execution queues with:
  - `concurrencyLimit` (integer bounds per worker group)
  - `rateLimit` (jobs per second threshold check in Redis)
  - `isPaused` (boolean status flag to suspend claims)
- **`QueueMetric`**: Historical aggregated snapshots for rendering charts.

### 3. Execution Entities
- **`Job`**: Primary task model. Status states: `QUEUED`, `CLAIMED`, `RUNNING`, `COMPLETED`, `FAILED`, `DEAD_LETTER`.
- **`ScheduledJob`**: Tracks execution schedules for delayed or recurring cron triggers.
- **`RetryHistory`**: Records failure traces, timestamps, and target retry policies.
- **`JobLog`**: Complete transactional audit logger trace.

---

## Key Indexes & Constraints
- **Uniqueness Constraints**:
  - `Project` enforces unique name within the same organization (`organizationId_name` composite key).
  - `Job` supports idempotent execution using an ingestion deduplication key.
- **Performance Indexes**:
  - Index on `Job(status, priority, createdAt)` to optimize worker claim queries.
  - Index on `Job(heartbeatTimeoutAt)` to accelerate orphan sweeping runs.
  - Index on `ScheduledJob(nextRunAt)` for scheduler scans.
