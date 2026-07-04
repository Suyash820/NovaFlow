# System Architecture Document

## High-Level Architecture

NovaFlow is composed of decoupled layers communicating via a shared database (PostgreSQL), an in-memory coordination hub (Redis), and real-time event interfaces (Socket.IO).

```mermaid
graph TD
    Client[Web UI / REST API Client] -->|HTTP / WS| API[Backend API Server]
    API -->|Prisma ORM| PG[(PostgreSQL Database)]
    API -->|ioredis| RD[(Redis Lock/Throttle Cache)]
    
    Worker[Worker Daemon Instances] -->|Claim Poll HTTP| API
    
    subgraph Background Services
        Scheduler[Delayed Scheduler Service]
        Recovery[Recovery Engine]
        Metrics[Metrics Engine]
    end
    
    Scheduler -->|Prisma / SQL| PG
    Recovery -->|Orphan sweep| PG
    Metrics -->|Aggregates| PG
```

---

## High-Availability (HA) Design & Leader Election

Background services (Scheduler, Recovery Engine, Metrics Engine) run continuously but must avoid duplicate runs across scaling replicas (split-brain). We execute distributed coordination via owner-safe locking in Redis:

- **Instance Identity**: Every orchestrator node generates a unique token `instanceId` containing its hostname and PID.
- **Acquire Lock**: Attempt to write `novaflow:leader` with the local `instanceId` and a 15-second TTL.
- **Leader Keep-Alive**: The active leader runs a 5-second interval heartbeat loop executing a Lua script to renew its lease.
- **Failover Transition**: If the leader crashes, the lease expires. Standby nodes polling Redis notice the vacancy and one takes over.
- **Redis Outage Policy**: If Redis goes down, all active sweeps suspend immediately and revert to standby to prevent database locks.

---

## Distributed Processing Flow

### 1. Ingestion Pipeline
- Jobs are submitted to the `/jobs` endpoint.
- If dependencies are defined, the engine runs a depth-first search (DFS) ancestor validation check to verify no cyclic dependencies are introduced.

### 2. Atomic Claiming Loop
```mermaid
sequenceDiagram
    participant W as Worker Daemon
    participant API as Backend API
    participant PG as PostgreSQL
    W->>API: HTTP POST /claim (queueId, concurrencyLimit)
    API->>PG: SELECT FOR UPDATE SKIP LOCKED
    Note over PG: Locks priority-first FIFO rows
    PG-->>API: Returns claimed rows
    API-->>W: Returns payload keys
```
- Workers execute a polling loop requesting work.
- The claim SQL query uses `FOR UPDATE SKIP LOCKED` ordered by `priority DESC, createdAt ASC` to guarantee priority ordering with FIFO failover without transaction locks.

### 3. Visibility Leases
- Claimed jobs are assigned a `heartbeatTimeoutAt` timestamp.
- The executing worker periodically sends heartbeats to renew the lease.
- If a worker crashes, the `RecoveryEngine` identifies expired leases and transfers them back to the active queue or redirects them to the Dead Letter Queue.
