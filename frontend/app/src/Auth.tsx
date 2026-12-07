import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { api, demo } from "./services/api";
import { Brand, Lines, Notice } from "./ui";
import type { User } from "./types";
export default function Auth({
  register,
  onUser,
  message,
}: {
  register: boolean;
  onUser: (u: User) => void;
  message: string;
}) {
  const [visible, show] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(message),
    [password, setPassword] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      v = new FormData(form),
      field = (s: string) => String(v.get(s) || "").trim();
    if (
      register &&
      (v.get("confirm") !== password ||
        !field("firstName") ||
        !field("lastName"))
    ) {
      fail("Check your names and confirm that both passwords match.");
      return;
    }
    wait(true);
    fail("");
    try {
      const c = { email: field("email"), password };
      const r = register
        ? await api.register({
            ...c,
            firstName: field("firstName"),
            lastName: field("lastName"),
          })
        : await api.login(c);
      onUser(r.user);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
      setPassword("");
      if (form.elements.namedItem("confirm"))
        (form.elements.namedItem("confirm") as HTMLInputElement).value = "";
    }
  }
  return (
    <main className="auth">
      <aside>
        <Brand />
        <div className="authArt">
          <Lines />
        </div>
        <div className="authTitle">
          Everyday
          <br />
          <em>banking.</em>
        </div>
      </aside>
      <section>
        <div className="authForm">
          {demo && <small className="demo">Demo mode — simulated funds</small>}
          <h1>{register ? "Create an account" : "Welcome back"}</h1>
          <p>
            {register
              ? "Set up your Forma Banking profile."
              : "Sign in to your Forma Banking account."}
          </p>
          <form onSubmit={submit}>
            {register && (
              <div className="pair">
                {["First", "Last"].map((n) => (
                  <label key={n}>
                    {n} name
                    <input
                      required
                      name={n.toLowerCase() + "Name"}
                      autoComplete={
                        n === "First" ? "given-name" : "family-name"
                      }
                    />
                  </label>
                ))}
              </div>
            )}
            <label>
              Email address
              <input
                required
                type="email"
                name="email"
                autoComplete="username"
              />
            </label>
            <label>
              Password
              <span className="password">
                <input
                  required
                  type={visible ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={register ? 12 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </label>
            {register && (
              <>
                <small>
                  {password.length >= 12 ? "✓" : "○"} At least 12 characters
                </small>
                <label>
                  Confirm password
                  <input
                    required
                    name="confirm"
                    type="password"
                    autoComplete="new-password"
                  />
                </label>
              </>
            )}
            <Notice text={error} />
            <button className="primary" disabled={busy}>
              {busy ? "Please wait…" : register ? "Create account" : "Sign in"}{" "}
              <ArrowRight />
            </button>
          </form>
          <p>
            <Link to={register ? "/login" : "/register"}>
              {register ? "Already registered? Sign in" : "Create an account"}
            </Link>
          </p>
          {demo && !register && (
            <small>Demo login · alex@example.test · FormaDemo!24</small>
          )}
        </div>
      </section>
    </main>
  );
}
