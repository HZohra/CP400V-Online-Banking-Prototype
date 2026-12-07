# Online Banking Prototype: API Documentation

Base URL (through Nginx): `http://localhost:8080/api`

All requests and responses use JSON (`Content-Type: application/json`). Money is CAD.

## 1. Conventions

### Authentication
Login and registration set an HTTP-only session cookie (`session`, valid 15 minutes). The browser sends it automatically. Every endpoint below except `register` and `login` requires it.

### CSRF protection
`register`, `login` and `GET /auth/me` return a `csrfToken`. Every request that changes data (`POST`) must send it in the header:

```
x-csrf-token: <csrfToken>
```

A missing or wrong token returns `403`. `GET` requests do not need it.

### Money
Amounts are sent and returned as **strings** with two decimals (for example `"100.50"`), never as floats. Rules for a request `amount`:
- greater than 0
- at most 2 decimal places
- at most `9999999.99`
- a number (`100.5`) or string (`"100.50"`) is accepted. Exponent forms such as `"1e3"` are rejected.

### Ownership
A user can only use their own accounts. Asking for another user's account returns `404 Account not found`, the same as for an account that does not exist, so account ids cannot be guessed.

### Error format
```json
{ "error": "Human-readable message" }
```

| Status | Meaning |
| ------ | ------- |
| 400 | Invalid input (bad amount, bad id, wrong account type) |
| 401 | Not logged in, or the session expired or was revoked |
| 403 | Missing or invalid CSRF token |
| 404 | Account not found (or not yours) |
| 409 | Conflict (account type already exists, email already registered) |
| 422 | Insufficient funds |
| 429 | Too many login or registration attempts |
| 500 | Unexpected server error |

## 2. Authentication endpoints

### POST /auth/register
Create a user and start a session.

Body:
```json
{ "email": "a@example.com", "password": "at-least-12-characters", "firstName": "Ada", "lastName": "Lovelace" }
```
Password: 12 or more characters, at most 72 bytes. Response `201`:
```json
{ "user": { "id": "1", "firstName": "Ada", "lastName": "Lovelace", "email": "a@example.com" }, "csrfToken": "..." }
```
Errors: `400`, `409`, `429`.

### POST /auth/login
Body: `{ "email": "...", "password": "..." }`. Response `200`: same shape as register. Errors: `400`, `401`, `429`.

### GET /auth/me
Returns the current user and a fresh `csrfToken`. Use it to restore the session when the page loads. Errors: `401`.

### POST /auth/logout
Requires CSRF. Ends the session and revokes every token issued to the user. Response `204` (no body).

## 3. Account endpoints

An account object:
```json
{ "id": 1, "accountType": "chequing", "balance": "70.50", "currency": "CAD", "createdAt": "2026-12-06T19:00:00.000Z" }
```
`id` is a number. Registering creates a **chequing account automatically** (balance `0.00`). A user can open a savings account with `POST /accounts`.

### GET /accounts
List the logged-in user's accounts (the dashboard). This is the one endpoint shaped for the web frontend: a plain array, string ids, and the balance in **whole cents** (see section 5). Response `200`:
```json
[ { "id": "1", "name": "Chequing", "balance": 7050, "accountType": "chequing", "currency": "CAD" } ]
```

### POST /accounts
Open an additional account. Requires CSRF.

Body: `{ "accountType": "savings" }` where `accountType` is `chequing` or `savings`. A user can hold one of each, so `chequing` returns `409` for a registered user. The new balance is `0.00`.

Response `201`: `{ "account": { ... } }`. Errors: `400`, `409`.

### GET /accounts/:accountId
View one account and its balance. Response `200`: `{ "account": { ... } }`. Errors: `400` (id is not a valid integer), `404`.

## 4. Transaction endpoints

A transaction object:
```json
{
  "id": "2", "type": "withdrawal", "amount": "30.00", "balanceAfter": "70.50",
  "relatedAccountId": null, "description": null, "createdAt": "..."
}
```
`type` is one of `deposit`, `withdrawal`, `transfer_in`, `transfer_out`. `relatedAccountId` is the other account in a transfer, otherwise `null`. The transaction `id` is a string.

### POST /accounts/:accountId/deposit
Requires CSRF. Body: `{ "amount": "100.50", "description": "optional, max 255 chars" }`.
Response `201`: `{ "transaction": { ... } }`. Errors: `400`, `404`.

### POST /accounts/:accountId/withdraw
Requires CSRF. Body: same as deposit. Response `201`: `{ "transaction": { ... } }`.
Errors: `400`, `404`, `422` (balance too low).

### POST /accounts/:accountId/transfer
Requires CSRF. Sends money from `:accountId` (must be yours) to any other existing account.

Body:
```json
{ "toAccountId": 2, "amount": "250.25", "description": "optional" }
```
Response `201`:
```json
{ "transferId": "a3aea70b-2d6c-490b-9e2f-9aa2349d4213", "transaction": { "type": "transfer_out", "...": "..." } }
```
`transaction` is the sender's record. The receiving account gets a matching `transfer_in` record with the same transfer id.
Errors: `400` (invalid `toAccountId`, amount, or same account), `404` (source is not yours, or destination does not exist), `422` (balance too low).

### GET /accounts/:accountId/transactions
History for one account, newest first. Query: `limit` (1 to 100, default 50) and `offset` (0 or more, default 0).

Response `200`: `{ "transactions": [ ... ], "limit": 50, "offset": 0 }`. Errors: `400`, `404`.

## 5. Frontend routes (`/transactions`)

These routes are shaped for the web frontend (`frontend/app/src/services/api.ts`). Money is **whole cents** (integer, for example `2550` is $25.50). They use the same banking code and the same rules as section 4. All require login, and the three `POST` routes require CSRF.

### GET /transactions
Every transaction across all of the user's accounts, newest first (at most 5000). Response `200`:
```json
[ { "id": "7", "accountId": "1", "type": "transfer", "amount": 750, "date": "2026-12-06T19:00:00.000Z", "description": "rent", "status": "completed" } ]
```
`type` is `deposit`, `withdraw`, `incoming` (money received) or `transfer` (money sent).

### POST /transactions/deposit
Body: `{ "accountId": "1", "amount": 2550, "description": "optional" }`. Response `204`. Errors: `400`, `404`.

### POST /transactions/withdraw
Same body. Response `204`. Errors: `400`, `404`, `422` (balance too low).

### POST /transactions/transfer
Body: `{ "accountId": "1", "amount": 750, "recipient": "friend@example.com", "description": "optional" }`.
`accountId` is the account you send from. The money goes to the recipient's **chequing** account. Response `204`.
Errors: `400` (bad amount, bad recipient, or same account), `404` (not your account, or recipient unknown), `422` (balance too low).

## 6. Behaviour guarantees
- A deposit, withdrawal or transfer and its history record(s) are written in one database transaction. Either all of it happens or none of it.
- The balance check and the balance change for a withdrawal or transfer happen together, so simultaneous requests cannot overdraw an account.
- Transfers lock both accounts in id order, so opposite transfers at the same time cannot deadlock.
- The transaction history is append-only. Records cannot be edited or deleted.

## 7. Example (browser JavaScript)

```js
// After login or register, keep the csrfToken from the response.
const res = await fetch("/api/accounts/1/transfer", {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
  body: JSON.stringify({ toAccountId: 2, amount: "25.00" })
});
const data = await res.json(); // check res.status: 201 on success, otherwise data.error
```

## 8. Automated tests

`backend/tests/api-test.js` runs about 50 checks against a live backend: login and CSRF, validation, ownership, transfers, race conditions, deadlocks and ledger totals. It creates its own random users. It needs no packages.

```bash
docker compose exec backend node tests/api-test.js
```

Or from a machine with Node 18+, through Nginx: `BASE=http://localhost:8080/api node backend/tests/api-test.js`. The last line shows `N passed, 0 failed`.
