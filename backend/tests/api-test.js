// End-to-end API tests for the banking backend. Needs Node 18+ (built-in fetch), no packages.
//
//   Inside Docker:  docker compose exec backend node tests/api-test.js
//   Through Nginx:  BASE=http://localhost:8080/api node backend/tests/api-test.js
//
// Creates its own random users, so it can run against a live database repeatedly.

const BASE = (process.env.BASE || "http://127.0.0.1:3000").replace(/\/+$/, "");
const PASSWORD = "correct-horse-battery";
const run = Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
    if (condition) {
        passed++;
        console.log(`  PASS  ${name}`);
    } else {
        failed++;
        console.log(`  FAIL  ${name} ${detail}`);
    }
}

class Client {
    constructor(label) {
        this.email = `${label}-${run}@test.example`;
        this.cookie = "";
        this.csrf = "";
    }

    async call(method, path, body, { csrf = true, cookie = true } = {}) {
        const headers = { Accept: "application/json" };
        if (cookie && this.cookie) headers.Cookie = this.cookie;
        if (body !== undefined) headers["Content-Type"] = "application/json";
        if (method !== "GET" && csrf && this.csrf) headers["X-CSRF-Token"] = this.csrf;
        const res = await fetch(BASE + path, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        const text = await res.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = text; }
        return { status: res.status, data, headers: res.headers };
    }

    async register(firstName) {
        const res = await this.call("POST", "/auth/register", {
            email: this.email, password: PASSWORD, firstName, lastName: "Tester"
        }, { cookie: false });
        const setCookie = (res.headers.getSetCookie ? res.headers.getSetCookie() : [])[0] || "";
        this.cookie = setCookie.split(";")[0];
        this.csrf = res.data && res.data.csrfToken;
        return res;
    }

    async accounts() { return (await this.call("GET", "/accounts")).data; }
    async balance(index = 0) { return (await this.accounts())[index].balance; }
    async history() { return (await this.call("GET", "/transactions")).data; }
}

// Sum of signed transaction amounts per account must equal that account's balance
async function ledgerMatches(client) {
    const accounts = await client.accounts();
    const history = await client.history();
    return accounts.every((account) => {
        const total = history
            .filter((tx) => tx.accountId === account.id)
            .reduce((sum, tx) => sum + (["deposit", "incoming"].includes(tx.type) ? tx.amount : -tx.amount), 0);
        return total === account.balance;
    });
}

async function main() {
    console.log(`Testing ${BASE}\n`);
    const a = new Client("alice");
    const b = new Client("bob");

    console.log("Setup");
    const regA = await a.register("Alice");
    const regB = await b.register("Bob");
    check("register returns 201", regA.status === 201 && regB.status === 201, JSON.stringify(regA.data));

    const accountsA = await a.accounts();
    check("new user gets a chequing account automatically",
        Array.isArray(accountsA) && accountsA.length === 1 && accountsA[0].name === "Chequing"
        && accountsA[0].balance === 0 && typeof accountsA[0].id === "string", JSON.stringify(accountsA));
    const idA = accountsA[0].id;
    const idB = (await b.accounts())[0].id;

    console.log("\nAuthentication and CSRF");
    const anon = new Client("anon");
    check("GET /accounts without login -> 401", (await anon.call("GET", "/accounts")).status === 401);
    check("GET /transactions without login -> 401", (await anon.call("GET", "/transactions")).status === 401);
    check("deposit without CSRF token -> 403",
        (await a.call("POST", "/transactions/deposit", { accountId: idA, amount: 100 }, { csrf: false })).status === 403);

    console.log("\nDeposit and withdraw (frontend routes, amounts in cents)");
    check("deposit 2550 cents -> 204",
        (await a.call("POST", "/transactions/deposit", { accountId: idA, amount: 2550, description: "paycheque" })).status === 204);
    check("balance is 2550", (await a.balance()) === 2550);
    check("withdraw 550 cents -> 204",
        (await a.call("POST", "/transactions/withdraw", { accountId: idA, amount: 550 })).status === 204);
    check("balance is 2000", (await a.balance()) === 2000);
    check("withdraw more than balance -> 422",
        (await a.call("POST", "/transactions/withdraw", { accountId: idA, amount: 999999 })).status === 422);
    check("balance unchanged after refused withdrawal", (await a.balance()) === 2000);

    console.log("\nInput validation");
    for (const [label, amount] of [["zero", 0], ["negative", -5], ["fraction", 1.5], ["text", "100"], ["too large", 1000000000]]) {
        check(`amount ${label} -> 400`,
            (await a.call("POST", "/transactions/deposit", { accountId: idA, amount })).status === 400);
    }
    check("missing accountId -> 400",
        (await a.call("POST", "/transactions/deposit", { amount: 100 })).status === 400);
    check("description over 255 chars -> 400",
        (await a.call("POST", "/transactions/deposit", { accountId: idA, amount: 100, description: "x".repeat(256) })).status === 400);

    console.log("\nTransfers by recipient email");
    check("A sends B 750 cents -> 204",
        (await a.call("POST", "/transactions/transfer", { accountId: idA, amount: 750, recipient: b.email, description: "rent" })).status === 204);
    check("A balance 1250 and B balance 750", (await a.balance()) === 1250 && (await b.balance()) === 750);
    const histA = await a.history();
    const histB = await b.history();
    check("A history has a 'transfer' of 750", histA.some((tx) => tx.type === "transfer" && tx.amount === 750 && tx.description === "rent"));
    check("B history has an 'incoming' of 750", histB.some((tx) => tx.type === "incoming" && tx.amount === 750));
    check("A cannot see B's transactions", histA.every((tx) => tx.accountId === idA));
    check("unknown recipient -> 404",
        (await a.call("POST", "/transactions/transfer", { accountId: idA, amount: 100, recipient: `nobody-${run}@test.example` })).status === 404);
    check("transfer to own account -> 400",
        (await a.call("POST", "/transactions/transfer", { accountId: idA, amount: 100, recipient: a.email })).status === 400);
    check("transfer with bad recipient -> 400",
        (await a.call("POST", "/transactions/transfer", { accountId: idA, amount: 100, recipient: "not-an-email" })).status === 400);
    check("transfer more than balance -> 422",
        (await a.call("POST", "/transactions/transfer", { accountId: idA, amount: 999999, recipient: b.email })).status === 422);

    console.log("\nAccess control (one user against another's account)");
    check("A deposits into B's account -> 404",
        (await a.call("POST", "/transactions/deposit", { accountId: idB, amount: 100 })).status === 404);
    check("A withdraws from B's account -> 404",
        (await a.call("POST", "/transactions/withdraw", { accountId: idB, amount: 100 })).status === 404);
    check("A transfers out of B's account -> 404",
        (await a.call("POST", "/transactions/transfer", { accountId: idB, amount: 100, recipient: a.email })).status === 404);
    check("A views B's account -> 404", (await a.call("GET", `/accounts/${idB}`)).status === 404);
    check("A reads B's history -> 404", (await a.call("GET", `/accounts/${idB}/transactions`)).status === 404);
    check("B balance untouched by those attempts", (await b.balance()) === 750);

    console.log("\nPer-account routes (decimal string amounts)");
    const one = await a.call("GET", `/accounts/${idA}`);
    check("GET /accounts/:id shows decimal balance", one.status === 200 && one.data.account.balance === "12.50", JSON.stringify(one.data));
    check("open savings account -> 201",
        (await a.call("POST", "/accounts", { accountType: "savings" })).status === 201);
    check("open savings again -> 409",
        (await a.call("POST", "/accounts", { accountType: "savings" })).status === 409);
    check("invalid account type -> 400",
        (await a.call("POST", "/accounts", { accountType: "gold" })).status === 400);
    const dep = await a.call("POST", `/accounts/${idA}/deposit`, { amount: "10.25" });
    check("deposit '10.25' -> 201 with balanceAfter 22.75", dep.status === 201 && dep.data.transaction.balanceAfter === "22.75", JSON.stringify(dep.data));
    const tr = await a.call("POST", `/accounts/${idA}/transfer`, { toAccountId: Number(idB), amount: "2.75" });
    check("per-account transfer -> 201 with transferId", tr.status === 201 && Boolean(tr.data.transferId), JSON.stringify(tr.data));
    const paged = await a.call("GET", `/accounts/${idA}/transactions?limit=2`);
    check("history paging returns 2 rows", paged.status === 200 && paged.data.transactions.length === 2);
    check("limit=500 -> 400", (await a.call("GET", `/accounts/${idA}/transactions?limit=500`)).status === 400);

    console.log("\nConcurrency");
    const startA = await a.balance();
    const race = await Promise.all(Array.from({ length: 5 }, () =>
        a.call("POST", "/transactions/withdraw", { accountId: idA, amount: Math.floor(startA / 2) - 1 })));
    const won = race.filter((r) => r.status === 204).length;
    check("5 simultaneous withdrawals of just under half the balance: at most 2 succeed", won <= 2 && won >= 1, `succeeded=${won}`);
    check("balance never negative after race", (await a.balance()) >= 0);

    await a.call("POST", "/transactions/deposit", { accountId: idA, amount: 100000 });
    await b.call("POST", "/transactions/deposit", { accountId: idB, amount: 100000 });
    const totalBefore = (await a.balance()) + (await b.balance());
    const stress = await Promise.all(Array.from({ length: 40 }, (_, i) => i % 2 === 0
        ? a.call("POST", "/transactions/transfer", { accountId: idA, amount: 100, recipient: b.email })
        : b.call("POST", "/transactions/transfer", { accountId: idB, amount: 100, recipient: a.email })));
    check("40 simultaneous opposite transfers all succeed (no deadlock)",
        stress.every((r) => r.status === 204), JSON.stringify(stress.map((r) => r.status)));
    check("total money unchanged after stress test", (await a.balance()) + (await b.balance()) === totalBefore);

    console.log("\nLedger");
    check("A: history adds up to balance", await ledgerMatches(a));
    check("B: history adds up to balance", await ledgerMatches(b));

    console.log("\nLogout");
    check("logout -> 204", (await a.call("POST", "/auth/logout", {})).status === 204);
    check("old session rejected after logout", (await a.call("GET", "/accounts")).status === 401);

    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
    console.error("Test run crashed:", error);
    process.exit(2);
});
