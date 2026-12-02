export type User = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};
export type Account = { id: string; name: string; balance: number };
export type Kind = "deposit" | "withdraw" | "incoming" | "transfer";
export type Transaction = {
  id: string;
  accountId: string;
  type: Kind;
  amount: number;
  date: string;
  description: string;
  status?: string;
};
export type Credentials = { email: string; password: string };
export type Registration = Credentials & Pick<User, "firstName" | "lastName">;
export type AuthResponse = { user: User; csrfToken?: string };
export type DepositRequest = {
  accountId: string;
  amount: number;
  description: string;
};
export type WithdrawalRequest = DepositRequest;
export type TransferRequest = DepositRequest & { recipient: string };
export type Payment = DepositRequest & { recipient?: string };
export type Operation = Exclude<Kind, "incoming">;
export type ApiResponse<T> = Promise<T>;
export type ApiError = { message: string };
export interface Banking {
  me(): ApiResponse<AuthResponse>;
  login(input: Credentials): ApiResponse<AuthResponse>;
  register(input: Registration): ApiResponse<AuthResponse>;
  logout(): Promise<void>;
  accounts(): Promise<Account[]>;
  transactions(): Promise<Transaction[]>;
  pay(op: Operation, input: Payment): Promise<void>;
}
export const labels = {
  deposit: "Deposit",
  withdraw: "Withdrawal",
  incoming: "Incoming transfer",
  transfer: "Outgoing transfer",
};
export const signed = (tx: Transaction) =>
  ["deposit", "incoming"].includes(tx.type) ? tx.amount : -tx.amount;
export const money = (n: number) =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(
    n / 100,
  );
export function cents(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return 0;
  const [major, minor = ""] = value.split(".");
  const n = Number(major) * 100 + Number(minor.padEnd(2, "0"));
  return Number.isSafeInteger(n) ? n : 0;
}
