# System Flows & Sequence Diagrams

This document contains Mermaid sequence diagrams detailing the core runtime operations of NovaFlow.

---

## 1. Authentication & JWT Handshake
```mermaid
sequenceDiagram
    actor Client
    participant API as API Server
    participant DB as PostgreSQL
    Client->>API: POST /auth/login (email, password)
    API->>DB: Query user records
    DB-->>API: User verified
    API->>API: Generate Access Token (JWT) & Refresh Token
    API-->>Client: Returns tokens (cookie & JSON response)
```

---

## 2. Job Ingestion & Validation
```mermaid
sequenceDiagram
    actor Client
    participant API as API Server
    participant DB as PostgreSQL
    Client->>API: POST /jobs (name, payload, priority)
    Note over API: Schema & DAG cycles check
    API->>DB: INSERT INTO "Job" (status: QUEUED)
    DB-->>API: Confirmed
    API-->>Client: Return 201 Created
```

---

## 3. Atomic Job Claiming (FOR UPDATE SKIP LOCKED)
```mermaid
sequenceDiagram
    participant Worker
    participant API as API Server
    participant DB as PostgreSQL
    Worker->>API: POST /claim (queueId, maxJobs)
    API->>DB: SELECT FOR UPDATE SKIP LOCKED
    Note over DB: Lock priority-first FIFO rows
    DB-->>API: Claimed rows
    API-->>Worker: Claimed jobs payload
```

---

## 4. Heartbeats & Visibility Leases
```mermaid
sequenceDiagram
    participant Worker
    participant API as API Server
    participant DB as PostgreSQL
    loop Every 10s
        Worker->>API: PUT /claim/heartbeat (jobId)
        API->>DB: UPDATE "Job" SET heartbeatTimeoutAt = NOW() + 30s
        DB-->>API: Success
    end
```

---

## 5. Recovery & Orphan Sweeping (Failover)
```mermaid
sequenceDiagram
    participant Leader as Elected Leader Node
    participant DB as PostgreSQL
    loop Every 10s
        Leader->>DB: Query expired heartbeatTimeoutAt
        Note over DB: Finds jobs where worker failed to heartbeat
        Leader->>DB: UPDATE "Job" status back to QUEUED
    end
```
