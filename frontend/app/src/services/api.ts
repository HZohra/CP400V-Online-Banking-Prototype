import type { AuthResponse, Banking } from "../types";
export const demo = import.meta.env.VITE_USE_MOCK_API === "true";
const base = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");
let csrf = "";
async function request<T>(
  path: string,
  body?: unknown,
  financial = false,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      credentials: "include",
      signal: AbortSignal.timeout(10000),
      headers: {
        Accept: "application/json",
        ...(body === undefined
          ? {}
          : { "Content-Type": "application/json", "X-CSRF-Token": csrf }),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw Error(
      financial
        ? "Outcome unknown. Check transaction history before trying again."
        : "Connection failed or timed out. Check your connection and try again.",
    );
  }
  if (response.status === 401) {
    if (path !== "/auth/login") {
      csrf = "";
      window.dispatchEvent(new Event("session-ended"));
    }
    throw Error(
      path === "/auth/login"
        ? "Email or password is incorrect."
        : "Your session has expired. Please sign in.",
    );
  }
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: "Check the submitted details.",
      403: "Access denied.",
      404: financial
        ? "Recipient or account unavailable."
        : "Banking service unavailable.",
      409: "The request conflicts with the current account state.",
      422: "Check the amount, available funds and recipient.",
    };
    throw Error(
      messages[response.status] ||
        (financial
          ? "Unable to confirm the result. Check transaction history."
          : "Banking service unavailable. Try again later."),
    );
  }
  if (response.status === 204) return undefined as T;
  try {
    return await response.json();
  } catch {
    throw Error(
      financial
        ? "Outcome unknown. Check transaction history."
        : "Unexpected banking service response.",
    );
  }
}
async function auth(path: string, body?: unknown) {
  const r = await request<AuthResponse>(path, body);
  csrf = r.csrfToken || "";
  return r;
}
const real: Banking = {
  me: () => auth("/auth/me"),
  login: (c) => auth("/auth/login", c),
  register: (c) => auth("/auth/register", c),
  logout: async () => {
    try {
      await request("/auth/logout", {});
    } finally {
      csrf = "";
    }
  },
  accounts: () => request("/accounts"),
  transactions: () => request("/transactions"),
  pay: (op, p) => request("/transactions/" + op, p, true),
};
export const api: Banking = demo ? (await import("./mock")).mock : real;
