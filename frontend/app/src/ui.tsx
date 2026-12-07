import { Layers2, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { labels, money, signed, type Transaction } from "./types";
export function Brand() {
  return (
    <div className="brand">
      <Layers2 aria-hidden="true" />
      Forma<span>Banking</span>
    </div>
  );
}
export function Notice({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="notice">
      {text}
    </p>
  ) : null;
}
export function Lines() {
  return (
    <div className="lines" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => (
        <i key={i} style={{ width: 140 + i * 13, height: 235 + i * 10 }} />
      ))}
    </div>
  );
}
export function Rows({ items }: { items: Transaction[] }) {
  return items.length ? (
    <ul className="rows">
      {items.map((t) => (
        <li key={t.id}>
          <span className={"icon " + (signed(t) > 0 ? "in" : "")}>
            {signed(t) > 0 ? <ArrowDownLeft /> : <ArrowUpRight />}
          </span>
          <div>
            <strong>{t.description || labels[t.type]}</strong>
            <small>
              {labels[t.type]} ·{" "}
              {new Date(t.date).toLocaleDateString("en-CA", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </small>
          </div>
          <div className="right">
            <strong>
              {signed(t) > 0 ? "+" : "−"}
              {money(t.amount)}
            </strong>
            <small>{t.status}</small>
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p>No transactions to show.</p>
  );
}
