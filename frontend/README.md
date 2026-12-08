# Forma Banking

A responsive personal banking frontend for the CP400V prototype. React, TypeScript, React Router, Lucide, Recharts and Vite produce static files for Nginx. Currency is CAD.

## Run locally

Use Node 22.12+ and npm. From the repository root:

    cd frontend
    npm ci
    cp .env.example .env.development.local
    npm run dev

Open the URL printed by Vite. Sign in as **alex@example.test** with **FormaDemo!24**. Send a transfer to **jamie@example.test**, then log in as Jamie with the same fictional password to see the incoming record. Registered fictional profiles start at zero and can receive deposits. Demo profiles, records and credential comparison keys live in tab memory. Logout keeps the directory for subsequent sign-ins. Reload resets the demonstration. Use fictional credentials only.

## Configuration and deployment

VITE_USE_MOCK_API must equal true to enable the simulator. It defaults to false. VITE_API_BASE_URL defaults to /api and should contain the entire base prefix once. Both variables are public build-time configuration. Keep the demo override in .env.development.local to use real mode for production builds. Development proxies /api to the existing reverse proxy on localhost:8080.

    npm run build
    npm run preview

Deploy the **contents of dist/** as the Nginx web root. Hash-based navigation supports direct links and reloads with a static file server. If switching to history URLs, configure the frontend location with try_files $uri $uri/ /index.html. Route /api/ to the backend separately, stripping the prefix as the existing proxy does. The frontend Dockerfile builds the React app with Node and serves the generated assets with Nginx. From the repository root, configure the root .env using .env.example and run docker compose up -d --build. Open http://localhost:8080. For local HTTP set COOKIE_SECURE=false; use secure cookies with HTTPS in deployment. No AWS resources are required by the client.

## Backend API

The banking screens use the backend routes documented in ../docs/API.md. The Compose image uses real backend mode. Register a local account to use it; demo credentials work only in mock mode.

- POST /api/auth/register takes firstName, lastName, email, password. POST /api/auth/login takes email, password. Both establish a session and return {user, csrfToken}. GET /api/auth/me returns the same envelope for an active session.
- POST /api/auth/logout takes {} and invalidates the session. Mutations can return 204 for success. Login and registration return the auth envelope.
- GET /api/accounts returns Account[]. GET /api/transactions returns at most the latest 5,000 transactions. The chart reconstructs combined balances backwards from those records. The UI indicates when history may be truncated.
- POST /api/transactions/deposit and /withdraw (under the same transactions prefix) take {accountId, amount, description}. POST /api/transactions/transfer adds recipient (registered email). Amounts and balances are integer cents. Dates are ISO timestamps. See app/src/types.ts for the exact types.
- Requests include cookies. The backend should set Secure, HttpOnly, appropriately scoped SameSite cookies, validate CSRF tokens and origins, enforce authorization, hash passwords and handle transaction atomicity. The adapter sends the returned csrfToken as X-CSRF-Token on writes. 401 clears the client session. Financial writes are never automatically retried. No backend idempotency contract exists yet.

## Source and scope

app/main.tsx mounts the router. app/src/App.tsx restores sessions, guards routes and loads account data. Auth.tsx handles registration and login. Dashboard.tsx provides account totals, history and quick actions. Banking.tsx contains searchable, filterable, paginated history and two-step money movement. Account details and logout are in App.tsx. ui.tsx and style.css share visual components and responsive styling. services/api.ts owns HTTP requests and error handling. services/mock.ts implements the same Banking interface with fictional data.

FR01–FR12 have client flows covering registration, login, balances, history, transfers, deposits, withdrawals, overview, logout, recording display, funds checks and restricted navigation. Server authorization, durable records and authoritative validation require the backend. Static serving supports replication, same-origin routing and container isolation. The frontend does not establish availability, throughput, latency, recovery, encryption or scaling targets.

## Browser tests

    npx playwright install chromium
    npm test

Alternatively use PLAYWRIGHT_CHANNEL=chrome npm test with installed Chrome. Tests launch isolated Vite servers on ports 5184 and 5185. The mock suite exercises registration, login, account isolation, money movement, duplicate confirmation, recipient credit, insufficient funds, history, logout and mobile navigation. The HTTP adapter suite uses intercepted responses for connection failure and expiry. Neither suite requires PostgreSQL or a live banking backend.

Verification on this branch: TypeScript and the Vite production build passed. All three Chrome browser tests passed, including desktop chart selection, history filtering and pagination. The backend is available on the integrated main branch. Run the Compose stack to test its live authentication and banking routes.

On some Docker Desktop file-sharing configurations, a fresh database initialization can fail with `zz-app-role.sh: /bin/sh: bad interpreter: Permission denied` when the bind-mounted script is treated as executable on a no-exec mount. The database team should address the mount or initialization packaging. PostgreSQL initialization scripts only run on an empty volume, so an interrupted initialization requires careful recovery of the existing volume rather than simply restarting the stack.
