import { useState } from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, Tooltip } from "recharts";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Lines, Rows } from "./ui";
import {
  money,
  signed,
  type User,
  type Account,
  type Transaction,
} from "./types";
import { actions } from "./actions";
const periods = { "1W": 7, "1M": 30, "3M": 90, "1Y": 365, ALL: Infinity };
function HistoryChart({ total, tx }: { total: number; tx: Transaction[] }) {
  const [period, set] = useState<keyof typeof periods>("1M");
  if (!tx.length)
    return <p>Balance history will appear after your first transaction.</p>;
  let balance = total;
  const points = [...tx]
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .map((t) => {
      const value = balance;
      balance -= signed(t);
      return { time: Date.parse(t.date), value };
    })
    .reverse();
  const end = Date.now(),
    start = Math.max(points[0].time, end - periods[period] * 86400000);
  const prior = points.filter((p) => p.time <= start).at(-1)!;
  const data = [
    { time: start, value: prior.value },
    ...points.filter((p) => p.time > start),
    { time: end, value: total },
  ];
  const date = (n: number) =>
    new Date(n).toLocaleDateString("en-CA", { month: "short", day: "numeric" });
  return (
    <>
      <div className="periods">
        {(Object.keys(periods) as (keyof typeof periods)[])
          .filter(
            (p) => p === "ALL" || end - points[0].time >= periods[p] * 86400000,
          )
          .map((p) => (
            <button key={p} aria-pressed={p === period} onClick={() => set(p)}>
              {p}
            </button>
          ))}
      </div>
      {tx.length >= 5000 && <small>Showing balance history for the latest 5,000 transactions.</small>}
      <div
        role="img"
        aria-label={
          "Balance history from " +
          date(start) +
          " to " +
          date(end) +
          ", opening " +
          money(data[0].value) +
          ", ending " +
          money(total)
        }
      >
        <ResponsiveContainer width="100%" height={185}>
          <AreaChart
            data={data}
            margin={{ left: 12, right: 12, top: 20, bottom: 0 }}
          >
            <XAxis
              dataKey="time"
              type="number"
              domain={[start, end]}
              tickFormatter={date}
              tick={{ fontSize: 11 }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              labelFormatter={(n) => date(Number(n))}
              formatter={(n) => [money(Number(n)), "Balance"]}
            />
            <Area
              type="stepAfter"
              dataKey="value"
              stroke="#326b51"
              fill="#e5efe6"
              strokeWidth={2}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
export default function Dashboard({
  u,
  accounts,
  tx,
}: {
  u: User;
  accounts: Account[];
  tx: Transaction[];
}) {
  const total = accounts.reduce((n, a) => n + a.balance, 0);
  return (
    <>
      <h1>Welcome back, {u.firstName}.</h1>
      <p className="sub">Here’s your account overview.</p>
      <div className="dashboard">
        <section className="balance">
          <Lines />
          <div className="eyebrow">Total available balance</div>
          <div className="big">
            {money(total)} <small>CAD</small>
          </div>
          <div className="balanceFoot">
            {accounts.map((a) => (
              <div key={a.id}>
                {a.name} ···· {a.id.slice(-4)}{" "}
                {accounts.length > 1 && money(a.balance)}
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>Quick actions</h2>
          {actions.map(({ path, label, Icon }) => (
            <Link className="action" key={path} to={"/" + path}>
              <Icon />
              {label}
              <ArrowUpRight />
            </Link>
          ))}
        </section>
        <section className="card wide">
          <h2>Balance history</h2>
          <HistoryChart total={total} tx={tx} />
        </section>
        <section className="card wide">
          <header>
            <h2>Recent transactions</h2>
            <Link to="/transactions">View all →</Link>
          </header>
          <Rows items={tx.slice(0, 5)} />
        </section>
      </div>
    </>
  );
}
