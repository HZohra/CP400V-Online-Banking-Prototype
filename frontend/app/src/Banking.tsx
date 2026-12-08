import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, demo } from "./services/api";
import {
  labels,
  money,
  cents,
  type Account,
  type Operation,
  type Transaction,
} from "./types";
import { Rows, Notice } from "./ui";
export function Transactions({ items }: { items: Transaction[] }) {
  const [q, search] = useState(""),
    [kind, filter] = useState(""),
    [since, date] = useState(""),
    [order, sort] = useState("new"),
    [page, set] = useState(1);
  const result = items.filter(
    (t) =>
      (!kind || t.type === kind) &&
      (!since || Date.parse(t.date) >= new Date(since + "T00:00").getTime()) &&
      (t.description + " " + labels[t.type])
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  if (order === "old") result.reverse();
  return (
    <>
      <h1>Transactions</h1>
      <p className="sub">Review your account activity.</p>
      <section className="card">
        <div className="filters" onChange={() => set(1)}>
          <label>
            Search
            <input
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <label>
            Type
            <select aria-label="Type" value={kind} onChange={(e) => filter(e.target.value)}>
              <option value="">All types</option>
              {Object.entries(labels).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            From date
            <input
              type="date"
              value={since}
              onChange={(e) => date(e.target.value)}
            />
          </label>
          <label>
            Sort
            <select value={order} onChange={(e) => sort(e.target.value)}>
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
            </select>
          </label>
        </div>
        {items.length >= 5000 && <small>Showing the latest 5,000 transactions.</small>}
        <Rows items={result.slice((page - 1) * 10, page * 10)} />
        {result.length > 10 && (
          <footer>
            <button disabled={page === 1} onClick={() => set(page - 1)}>
              Previous
            </button>{" "}
            Page {page} of {Math.ceil(result.length / 10)}{" "}
            <button
              disabled={page * 10 >= result.length}
              onClick={() => set(page + 1)}
            >
              Next
            </button>
          </footer>
        )}
      </section>
    </>
  );
}
export function PaymentPage({
  op,
  accounts,
  refresh,
}: {
  op: Operation;
  accounts: Account[];
  refresh: () => Promise<void>;
}) {
  const [id, select] = useState(accounts[0]?.id),
    [amount, setAmount] = useState(""),
    [recipient, setRecipient] = useState(""),
    [description, describe] = useState(""),
    [review, setReview] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [done, finish] = useState(false);
  const lock = useRef(false),
    account = accounts.find((a) => a.id === id),
    value = cents(amount);
  const name = {
    deposit: "Deposit funds",
    withdraw: "Withdraw funds",
    transfer: "Transfer money",
  }[op];
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (lock.current || !account) return;
    fail("");
    if (value <= 0) {
      fail("Enter a positive CAD amount with up to two decimal places.");
      return;
    }
    if (op !== "deposit" && value > account.balance) {
      fail("Insufficient funds in this account.");
      return;
    }
    if (!review) {
      setReview(true);
      return;
    }
    lock.current = true;
    wait(true);
    try {
      await api.pay(op, {
        accountId: id,
        amount: value,
        description,
        ...(op === "transfer" ? { recipient } : {}),
      });
      finish(true);
      await refresh();
    } catch (e) {
      fail((e as Error).message);
      setReview(false);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <>
      <h1>{name}</h1>
      <p className="sub">All transactions use simulated Canadian dollars.</p>
      <section className="card narrow">
        {done ? (
          <>
            <h2 role="status">Transaction confirmed</h2>
            <p>
              {money(value)} CAD · {name}
            </p>
            <Link to="/transactions">View transaction history →</Link>
          </>
        ) : (
          <form onSubmit={submit}>
            <h2>{review ? "Review transaction" : "Transaction details"}</h2>
            {review ? (
              <dl>
                <dt>Account</dt>
                <dd>
                  {account?.name} · {id.slice(-4)}
                </dd>
                {recipient && (
                  <>
                    <dt>Recipient</dt>
                    <dd>{recipient}</dd>
                  </>
                )}
                <dt>Amount</dt>
                <dd>{money(value)} CAD</dd>
                {description && (
                  <>
                    <dt>Description</dt>
                    <dd>{description}</dd>
                  </>
                )}
              </dl>
            ) : (
              <>
                <label>
                  {op === "deposit" ? "Destination" : "Source"} account
                  <select value={id} onChange={(e) => select(e.target.value)}>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} · {a.id.slice(-4)}
                      </option>
                    ))}
                  </select>
                </label>
                <small>
                  Available balance · {money(account?.balance || 0)} CAD
                </small>
                {op === "transfer" && (
                  <label>
                    Recipient email
                    <input
                      required
                      type="email"
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                    />
                    {demo && <small>Demo recipient · jamie@example.test</small>}
                  </label>
                )}
                <label>
                  Amount (CAD)
                  <input
                    required
                    inputMode="decimal"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => { setAmount(e.target.value); fail(""); }}
                  />
                </label>
                <label>
                  Description (optional)
                  <input
                    maxLength={120}
                    value={description}
                    onChange={(e) => describe(e.target.value)}
                  />
                </label>
              </>
            )}
            <Notice text={error} />
            <button className="primary" disabled={busy || !account}>
              {busy
                ? "Processing…"
                : review
                  ? "Confirm transaction"
                  : "Review transaction"}
            </button>
            {review && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setReview(false)}
              >
                Edit details
              </button>
            )}
          </form>
        )}
      </section>
    </>
  );
}
