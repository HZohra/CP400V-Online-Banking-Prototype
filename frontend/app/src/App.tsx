import { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { Routes, Route, NavLink, Navigate, Link } from "react-router-dom";
import { LayoutDashboard, List, LogOut, UserRound, Menu } from "lucide-react";
import { api, demo } from "./services/api";
import { Brand, Notice } from "./ui";
import Auth from "./Auth";
import { actions } from "./actions";
const Dashboard = lazy(() => import("./Dashboard"));
import { PaymentPage, Transactions } from "./Banking";
import {
  money,
  type Account,
  type Transaction,
  type User,
  type Operation,
} from "./types";
export default function App() {
  const [user, set] = useState<User>(),
    [init, ready] = useState(false),
    [message, msg] = useState("");
  useEffect(() => {
    const expire = () => {
      set(undefined);
      msg("Please sign in to continue.");
    };
    window.addEventListener("session-ended", expire);
    api
      .me()
      .then((r) => set(r.user))
      .catch((e) => {
        if (!demo) msg(e.message);
      })
      .finally(() => ready(true));
    return () => window.removeEventListener("session-ended", expire);
  }, []);
  if (!init) return <p role="status">Opening Forma Banking…</p>;
  async function logout() {
    try {
      await api.logout();
      msg("");
    } catch {
      msg("Signed out locally. Server logout could not be confirmed.");
    } finally {
      set(undefined);
    }
  }
  return user ? (
    <Workspace key={user.id} u={user} logout={logout} />
  ) : (
    <Routes>
      {["login", "register"].map((p) => (
        <Route
          key={p}
          path={"/" + p}
          element={
            <Auth
              key={p}
              register={p === "register"}
              onUser={(u) => {
                msg("");
                set(u);
              }}
              message={message}
            />
          }
        />
      ))}
      <Route path="*" element={<Navigate replace to="/login" />} />
    </Routes>
  );
}
function Workspace({ u, logout }: { u: User; logout: () => Promise<void> }) {
  const [accounts, setAccounts] = useState<Account[]>([]),
    [tx, setTx] = useState<Transaction[]>([]),
    [error, fail] = useState(""),
    [loading, load] = useState(true),
    [open, menu] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const [a, t] = await Promise.all([api.accounts(), api.transactions()]);
      setAccounts(a);
      setTx(t.sort((x, y) => Date.parse(y.date) - Date.parse(x.date)));
      fail("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      load(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const links = [
    { path: "overview", label: "Overview", Icon: LayoutDashboard },
    { path: "transactions", label: "Transactions", Icon: List },
    ...actions.map((a) => ({
      ...a,
      label: a.path[0].toUpperCase() + a.path.slice(1),
    })),
    { path: "account", label: "Account", Icon: UserRound },
  ];
  return (
    <div className="shell">
      <aside className={open ? "side open" : "side"}>
        <Brand />
        <button
          className="hamb"
          aria-label="Toggle navigation"
          aria-expanded={open}
          onClick={() => menu(!open)}
        >
          <Menu />
        </button>
        <nav>
          {links.map(({ path, label, Icon }) => (
            <NavLink key={path} to={"/" + path} onClick={() => menu(false)}>
              <Icon />
              {label}
            </NavLink>
          ))}
        </nav>
        <button className="exit" onClick={logout}>
          <LogOut /> Log out
        </button>
      </aside>
      <main className="workspace">
        <header className="top">
          <span>Personal banking</span>
          <details>
            <summary aria-label="Profile menu">
              {u.firstName[0]}
              {u.lastName[0]}
            </summary>
            <div>
              <Link to="/account">Account</Link>
              <button onClick={logout}>Log out</button>
            </div>
          </details>
        </header>
        <div className="content">
          {demo && <small className="demo">Demo mode — simulated funds</small>}
          {loading ? (
            <p role="status">Loading your accounts…</p>
          ) : error ? (
            <>
              <Notice text={error} />
              <button onClick={refresh}>Retry</button>
            </>
          ) : (
            <Routes>
              <Route
                path="/overview"
                element={
                  <Suspense fallback={<p role="status">Loading overview…</p>}>
                    <Dashboard u={u} accounts={accounts} tx={tx} />
                  </Suspense>
                }
              />
              <Route
                path="/transactions"
                element={<Transactions items={tx} />}
              />
              {actions.map((a) => (
                <Route
                  key={a.path}
                  path={"/" + a.path}
                  element={
                    <PaymentPage
                      key={a.path}
                      op={a.path as Operation}
                      accounts={accounts}
                      refresh={refresh}
                    />
                  }
                />
              ))}
              <Route
                path="/account"
                element={
                  <>
                    <h1>Your account</h1>
                    <section className="card narrow">
                      <h2>
                        {u.firstName} {u.lastName}
                      </h2>
                      <p>{u.email}</p>
                      {accounts.map((a) => (
                        <dl key={a.id}>
                          <dt>{a.name}</dt>
                          <dd>{a.id}</dd>
                          <dt>Available balance</dt>
                          <dd>{money(a.balance)} CAD</dd>
                        </dl>
                      ))}
                      <button onClick={logout}>Log out</button>
                    </section>
                  </>
                }
              />
              <Route path="*" element={<Navigate replace to="/overview" />} />
            </Routes>
          )}
        </div>
      </main>
    </div>
  );
}
