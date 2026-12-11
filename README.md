# CP400V – Online Banking Prototype

## 1. Project Overview

This project demonstrates a containerized cloud architecture for an online banking application as part of the CP400V Cloud Computing final project.

The proposed application supports simulated banking operations, including user registration, authentication, account balance inquiries, transaction history, deposits, withdrawals, and money transfers.

The current implementation runs the complete application locally with Docker Compose: a React banking interface, a Node.js and Express API with authentication and banking operations, and a PostgreSQL database. It also demonstrates service communication, network isolation, health monitoring, and persistent database storage.

## 2. Technology Stack

| Component           | Technology                                              |
| ------------------- | ------------------------------------------------------- |
| Frontend            | React and TypeScript (built with Vite, served by Nginx) |
| Backend             | Node.js 24 and Express                                  |
| Database            | PostgreSQL 16                                           |
| Reverse Proxy       | Nginx                                                   |
| Containerization    | Docker                                                  |
| Local Orchestration | Docker Compose                                          |
| API Communication   | REST API and JSON                                       |
| Authentication      | JWT and bcrypt                                          |
| Version Control     | Git and GitHub                                          |

## 3. Architecture

The local prototype consists of four containers:

- Nginx reverse proxy
- Frontend web server
- Node.js and Express backend
- PostgreSQL database

Nginx provides a single entry point for the application. Frontend requests are forwarded to the frontend container, while API requests are forwarded to the backend.

The backend communicates with PostgreSQL through a private database network. A Docker named volume provides persistent database storage.

Only the reverse proxy publishes a host port.

## 4. Prerequisites

Before running the application, install:

- Git
- Docker Desktop
- Docker Compose

Ensure Docker Desktop is running.

Verify the installation:

```bash
git --version
docker --version
docker compose version
```

Node.js and npm are optional for development outside Docker.

## 5. Project Setup

### Clone the Repository

```bash
git clone https://github.com/HZohra/CP400V-Online-Banking-Prototype.git
cd CP400V-Online-Banking-Prototype
```

### Configure Environment Variables

Create a local `.env` file using the provided template.

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Linux/macOS:

```bash
cp .env.example .env
```

Open `.env` and replace the placeholder database passwords (`POSTGRES_PASSWORD`, `APP_DB_PASSWORD`) and `JWT_SECRET` (at least 32 characters, for example from `openssl rand -hex 32`) with strong, unique development values.

Database initialization scripts only run on an empty volume. If you created the volume before the `users` table and application role were added, reset it with `docker compose down -v` (this deletes stored data).

The `.env` file is excluded from Git and must not be committed or shared.

### Build and Start the Application

```bash
docker compose config --quiet
docker compose up -d --build
```

### Access the Application

Open the following URL in a browser:

http://localhost:8080

The React banking interface lets you register, log in, view balances and transaction history, deposit, withdraw, and transfer money to another registered user by email. Use fictional details only.

## 6. Service Configuration

| Service    | Container Port | Host Exposure  |
| ---------- | -------------- | -------------- |
| Nginx      | 80             | 127.0.0.1:8080 |
| Frontend   | 80             | Not published  |
| Backend    | 3000           | Not published  |
| PostgreSQL | 5432           | Not published  |

The application uses two Docker networks:

- `frontend_network`: connects Nginx, frontend, and backend.
- `database_network`: an internal network connecting the backend and PostgreSQL.

Database records are stored in the `postgres_data` persistent volume.

## 7. Verification and Testing

### Container Health

```bash
docker compose ps
```

All four services should report a healthy status after initialization.

### Nginx Configuration

```bash
docker compose exec nginx nginx -t
```

### Backend and Database Communication

Windows PowerShell:

```powershell
Invoke-RestMethod http://localhost:8080/api/health
Invoke-RestMethod http://localhost:8080/api/health/database
```

Expected responses:

```json
{ "status": "healthy", "service": "backend" }
```

```json
{ "status": "healthy", "database": "connected" }
```

### Database Connectivity

```bash
docker compose exec database psql -U banking_user -d banking_db -c "SELECT current_database(), current_user;"
```

### Backend Security Verification

```bash
docker compose exec backend whoami
docker compose exec backend id
```

The backend should run as the non-root `node` user.

### Persistent Storage

Persistent storage was verified by inserting a sample database record, removing and recreating the PostgreSQL container, and retrieving the original record.

Testing screenshots are available in `docs/screenshots/`.

### Banking API Tests

Run the automated banking test script (49 checks covering authentication, CSRF, deposits, withdrawals, input validation, transfers, access to other users' accounts, concurrency, and ledger totals):

```bash
docker compose exec backend node tests/api-test.js
```

The output should end with `49 passed, 0 failed`.

### Authentication Security Tests

From a Bash shell (Linux/macOS, or Git Bash on Windows), with the stack running:

```bash
bash security-tests/auth-test.sh
```

Every line should start with `PASS`.

### Database Outage Behaviour

```bash
docker compose stop database
curl -i http://localhost:8080/api/health/database
docker compose start database
```

While the database is stopped, the database health check returns `503`; the backend stays up and reconnects automatically after the database restarts.

### Authentication Endpoints

Sessions use a JWT in an HttpOnly, SameSite=Strict cookie. Writes also require the `X-CSRF-Token` header.

| Method | Path               | Auth         | Purpose                      |
| ------ | ------------------ | ------------ | ---------------------------- |
| POST   | /api/auth/register | None         | Create a user                |
| POST   | /api/auth/login    | None         | Starts a 15 minute session   |
| GET    | /api/auth/me       | Session      | Current user                 |
| POST   | /api/auth/logout   | Session+CSRF | Revokes the user's sessions  |

### Banking Endpoints

All banking routes require a session; writes also require the `X-CSRF-Token` header. The full reference is in `docs/API.md`.

| Method | Path                       | Purpose                                   |
| ------ | -------------------------- | ----------------------------------------- |
| GET    | /api/accounts              | List the user's accounts and balances     |
| POST   | /api/accounts              | Open a savings account                    |
| GET    | /api/transactions          | Full transaction history                  |
| POST   | /api/transactions/deposit  | Deposit funds                             |
| POST   | /api/transactions/withdraw | Withdraw funds if the balance allows      |
| POST   | /api/transactions/transfer | Transfer funds to another user by email   |

## 8. Managing Containers

View service logs:

```bash
docker compose logs
```

Stop the application:

```bash
docker compose stop
```

Restart the application:

```bash
docker compose start
```

Remove containers while retaining persistent data:

```bash
docker compose down
```

Warning: `docker compose down -v` deletes the database volume and its stored data.

## 9. Team Development

| Branch                  | Responsibility                        |
| ----------------------- | ------------------------------------- |
| main                    | Integrated application                |
| docker-infrastructure   | Docker and cloud infrastructure       |
| frontend                | Architecture and frontend development |
| backend-database        | Backend and database development      |
| cloud-scalability       | Cloud investigation and scalability   |
| security-authentication | Security and authentication           |

Team members should work on their assigned branches and submit pull requests to `main`.

## 10. Current Prototype Limitations

The current prototype runs on a single local Docker host. It does not implement multi-node orchestration, automatic scaling, database replication, production-grade disaster recovery, or high availability.

The proposed cloud architecture will address production-level scalability, availability, security, and fault tolerance.
