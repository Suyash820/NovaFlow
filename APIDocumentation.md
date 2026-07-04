# API Documentation

All REST API requests require a Bearer token authorization header unless specified otherwise.

---

## Authentication Endpoints

### 1. Register User
- **URL**: `/api/v1/auth/register`
- **Method**: `POST`
- **Authentication**: None
- **Request Body**:
  ```json
  {
    "email": "user@example.com",
    "password": "SecurePassword123",
    "firstName": "John",
    "lastName": "Doe"
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "status": "success",
    "data": {
      "user": { "id": "uuid", "email": "user@example.com" }
    }
  }
  ```

### 2. Login User
- **URL**: `/api/v1/auth/login`
- **Method**: `POST`
- **Authentication**: None
- **Request Body**:
  ```json
  {
    "email": "user@example.com",
    "password": "SecurePassword123"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "status": "success",
    "data": {
      "accessToken": "jwt-token-string",
      "refreshToken": "jwt-refresh-token"
    }
  }
  ```

---

## Queue Management

### 1. Create Queue
- **URL**: `/api/v1/projects/:projectId/queues`
- **Method**: `POST`
- **Request Body**:
  ```json
  {
    "name": "billing-queue",
    "concurrencyLimit": 10,
    "rateLimit": 50
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "status": "success",
    "data": { "id": "uuid", "name": "billing-queue" }
  }
  ```

### 2. Pause / Resume Queue
- **URL**: `/api/v1/projects/:projectId/queues/:queueId/pause` (or `/resume`)
- **Method**: `POST`
- **Response (200 OK)**:
  ```json
  {
    "status": "success",
    "message": "Queue suspended successfully"
  }
  ```

---

## Job Ingestion

### 1. Submit Single Job
- **URL**: `/api/v1/jobs`
- **Method**: `POST`
- **Request Body**:
  ```json
  {
    "name": "SyncBilling",
    "queueId": "uuid",
    "payload": { "userId": "usr_90" },
    "priority": 5,
    "maxRetries": 3,
    "type": "IMMEDIATE"
  }
  ```

### 2. Batch Ingest Jobs
- **URL**: `/api/v1/jobs/batch`
- **Method**: `POST`
- **Request Body**:
  ```json
  {
    "jobs": [
      { "name": "TaskA", "queueId": "uuid", "payload": {} },
      { "name": "TaskB", "queueId": "uuid", "payload": {} }
    ]
  }
  ```

### 3. Claim Jobs
- **URL**: `/api/v1/workers/:workerId/claim`
- **Method**: `POST`
- **Request Body**:
  ```json
  {
    "queueId": "uuid",
    "maxJobs": 5,
    "visibilityTimeoutMs": 30000
  }
  ```
