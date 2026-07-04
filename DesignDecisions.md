# Design Decisions Document

This document explains the rationale behind major architectural and technology choices in NovaFlow.

---

## 1. Database Choice: PostgreSQL over MongoDB
- **ACID Transactions**: Required to wrap state updates (such as updating job status to `FAILED` and appending `RetryHistory` records) to prevent split state anomalies.
- **Atomic Locking**: Employs raw PostgreSQL row-level locks (`SELECT ... FOR UPDATE SKIP LOCKED`) to build a reliable worker claim pipeline. In MongoDB, executing claim queries without dirty read race conditions requires complex distributed locking blocks.
- **Relational Integrity**: Enforces strict cascading deletions (e.g. dropping organization cascade-deletes projects, queues, and active jobs).

---

## 2. In-Memory Hub: Redis
- **Throughput Rate Limiting**: Used for API limits and queue throttling. Redis' single-threaded model allows fast increments of sliding-window requests without database overhead.
- **HA Leader Election**: Redis key-space TTL leases act as a light and reliable cluster locking system (`novaflow:leader`). 

---

## 3. Worker Communication: HTTP Poll with Keep-Alive
- **Pull-Based Worker Model**: Workers poll the server when they have available processing slots. This protects worker node runtimes from resource exhaustion (push models can easily overwhelm workers during throughput surges).
- **Visibility Leases**: Prevents lost updates. If a worker goes offline, its lease expires, and the recovery sweeper re-enqueues the job.
- **Real-Time Websocket Updates**: Real-time events (claims, retries, completions, DLQ escalations) are broadcasted to the React frontend via Socket.IO, keeping operators informed in real-time.
