import {
  type Banking,
  type Credentials,
  type User,
  type Transaction,
  type Kind,
  signed,
} from "../types";
type Member = { user: User; records: Transaction[]; credential?: CryptoKey };
const members: Member[] = [];
const delay = () => new Promise((r) => setTimeout(r, 240));
function member(firstName: string, lastName: string, email: string) {
  const user = { id: crypto.randomUUID(), firstName, lastName, email };
  const m: Member = { user, records: [] };
  members.push(m);
  return m;
}
const alex = member("Alex", "Morgan", "alex@example.test");
member("Jamie", "Chen", "jamie@example.test");
function record(
  m: Member,
  type: Kind,
  amount: number,
  description: string,
  days = 0,
) {
  m.records.unshift({
    id: crypto.randomUUID(),
    accountId: m.user.id,
    type,
    amount,
    description,
    date: new Date(Date.now() - days * 86400000).toISOString(),
    status: "Completed",
  });
}
for (let i = 12; i >= 0; i--) {
  record(alex, "deposit", 220000, "Payroll deposit", 30 * i + 5);
  record(alex, "transfer", 125000, "Monthly rent", 30 * i + 3);
  record(alex, "withdraw", 18500, "Cash withdrawal", 30 * i + 1);
}
let active: Member | undefined;
function current() {
  if (!active) throw Error("Please sign in again.");
  return active;
}
const balance = (m: Member) => m.records.reduce((n, t) => n + signed(t), 0);
// Ephemeral demo credential comparison. The fictional directory disappears on reload.
const bytes = (s: string) => new TextEncoder().encode(s);
async function credential(password: string) {
  return crypto.subtle.importKey(
    "raw",
    bytes(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
async function matches(m: Member, c: Credentials) {
  if (!m.credential) return c.password === "FormaDemo!24";
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const signature = await crypto.subtle.sign(
    "HMAC",
    await credential(c.password),
    challenge,
  );
  return crypto.subtle.verify("HMAC", m.credential, signature, challenge);
}
export const mock: Banking = {
  async me() {
    await delay();
    return { user: current().user };
  },
  async login(c) {
    await delay();
    const m = members.find(
      (x) => x.user.email === c.email.trim().toLowerCase(),
    );
    if (!m || !(await matches(m, c)))
      throw Error("Email or password is incorrect.");
    active = m;
    return { user: m.user };
  },
  async register(c) {
    await delay();
    const email = c.email.trim().toLowerCase();
    const key = await credential(c.password);
    if (members.some((x) => x.user.email === email))
      throw Error("This email is already registered.");
    active = member(c.firstName.trim(), c.lastName.trim(), email);
    active.credential = key;
    return { user: active.user };
  },
  async logout() {
    active = undefined;
  },
  async accounts() {
    await delay();
    const m = current();
    return [{ id: m.user.id, name: "Everyday chequing", balance: balance(m) }];
  },
  async transactions() {
    await delay();
    return [...current().records];
  },
  async pay(op, p) {
    await delay();
    const m = current();
    if (m.user.id !== p.accountId) throw Error("Select your account.");
    if (
      !Number.isSafeInteger(p.amount) ||
      p.amount <= 0 ||
      !Number.isSafeInteger(balance(m) + p.amount)
    )
      throw Error("Enter a valid amount.");
    if (op !== "deposit" && p.amount > balance(m))
      throw Error("Insufficient funds.");
    if (op === "transfer") {
      const to = members.find(
        (x) => x.user.email === p.recipient?.trim().toLowerCase(),
      );
      if (!to || to === m) throw Error("Choose another registered recipient.");
      record(
        to,
        "incoming",
        p.amount,
        p.description || "Transfer from " + m.user.firstName,
      );
    }
    record(
      m,
      op,
      p.amount,
      p.description ||
        {
          deposit: "Simulated deposit",
          withdraw: "Cash withdrawal",
          transfer: "Transfer to " + p.recipient,
        }[op],
    );
  },
};
