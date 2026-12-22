import { useEffect, useState } from "react";
import * as L from "./logic.js";
import { ask, photoToBase64, scanPhoto } from "./ai.js";
import { demoState, emptyState } from "./sampleData.js";
import { exportJson, load, save } from "./storage.js";

const eur = (n) => n.toLocaleString("fi-FI", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const num = (n) => Math.round(n).toLocaleString("fi-FI");
const TABS = [["home", "Home"], ["stock", "Stock"], ["boxes", "Boxes"], ["target", "Target"], ["ask", "Ask"]];

export default function App() {
  const [state, setState] = useState(null);
  const [tab, setTab] = useState("home");
  const [toast, setToast] = useState("");

  useEffect(() => { load().then((s) => setState(s?.version ? s : emptyState())); }, []);

  if (!state) return <div className="loading">Loading…</div>;

  const update = (next, message) => {
    setState(next);
    save(next);
    if (message) { setToast(message); setTimeout(() => setToast(""), 2000); }
  };

  return (
    <div className="app">
      {toast && <div className="toast">{toast}</div>}
      <header>
        <div>
          <h1>{state.product.name}</h1>
          <p className="sub">{L.partsPerPiece(state.product)} parts per piece · {state.settings.piecesPerBox} per box</p>
        </div>
        <button className="icon" aria-label="Settings" onClick={() => setTab(tab === "settings" ? "home" : "settings")}>⚙</button>
      </header>
      <nav>
        {TABS.map(([id, label]) => (
          <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>
      <main>
        {tab === "home" && <Home state={state} update={update} />}
        {tab === "stock" && <Stock state={state} update={update} />}
        {tab === "boxes" && <Boxes state={state} update={update} />}
        {tab === "target" && <Target state={state} />}
        {tab === "ask" && <Ask state={state} />}
        {tab === "settings" && <Settings state={state} update={update} />}
      </main>
    </div>
  );
}

function Home({ state, update }) {
  const [pieces, setPieces] = useState("");
  const { settings, dailyLogs, product, inventory } = state;
  const made = L.monthPieces(dailyLogs);
  const pct = settings.monthlyGoal ? Math.min(100, Math.round((made / settings.monthlyGoal) * 100)) : 0;
  const b = L.bottleneck(product, inventory);

  const last7 = [...Array(7)].map((_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const date = L.today(d);
    return { date, day: d.toLocaleDateString("en", { weekday: "short" }).slice(0, 2), pieces: dailyLogs.find((l) => l.date === date)?.pieces || 0 };
  });
  const max = Math.max(1, ...last7.map((d) => d.pieces));

  const log = () => {
    const n = parseInt(pieces, 10);
    if (!(n > 0)) return;
    update(L.logProduction(state, n), `+${n} pieces logged`);
    setPieces("");
  };

  return (
    <>
      <div className="grid">
        <Stat label="This month" value={num(made)} />
        <Stat label="Earned (est.)" value={eur(made * settings.ratePerPiece)} />
        <Stat label="Needed per day" value={num(L.dailyNeed(settings.monthlyGoal, dailyLogs))} />
        <Stat label="Can still build" value={num(b.pieces)} hint={b.part && `Limited by ${b.part.name}`} warn={b.pieces < 100} />
      </div>
      <section className="card">
        <h2>Monthly goal</h2>
        <div className="bar"><div style={{ width: `${pct}%` }} /></div>
        <p className="hint">{num(made)} of {num(settings.monthlyGoal)} pieces · {pct}% · {L.workingDaysLeft()} working days left</p>
      </section>
      <section className="card">
        <h2>Log today's pieces</h2>
        <div className="row">
          <input type="number" inputMode="numeric" value={pieces} onChange={(e) => setPieces(e.target.value)} placeholder="Pieces made" />
          <button className="primary" onClick={log}>Add</button>
        </div>
      </section>
      <section className="card">
        <h2>Last 7 days</h2>
        <div className="chart">
          {last7.map((d) => (
            <div key={d.date} className="col">
              <span>{d.pieces || ""}</span>
              <div style={{ height: `${(d.pieces / max) * 70}px` }} />
              <small>{d.day}</small>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function Stock({ state, update }) {
  const [adding, setAdding] = useState({});
  const [scan, setScan] = useState(null); // { busy, error, items, note }
  const forecast = Object.fromEntries(L.stockForecast(state.product, state.inventory, state.dailyLogs).map((f) => [f.id, f.daysLeft]));

  const onPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScan({ busy: true });
    try {
      const result = await scanPhoto(await photoToBase64(file), state.product.parts, state.settings);
      const items = result.items.map((it) => ({ ...it, part: L.matchPart(state.product, it.code) }));
      setScan({ items, note: result.note });
      setAdding(Object.fromEntries(items.filter((i) => i.part).map((i) => [i.part.id, String(i.quantity)])));
    } catch (err) {
      setScan({ error: err.message });
    }
  };

  const confirm = () => {
    update(L.addStock(state, adding), "Stock updated");
    setAdding({});
    setScan(null);
  };

  return (
    <>
      <label className="scan">
        📷 Scan a delivery slip or label
        <input type="file" accept="image/*" capture="environment" onChange={onPhoto} hidden />
      </label>
      {scan?.busy && <p className="hint">Reading the photo…</p>}
      {scan?.error && <p className="error">{scan.error}</p>}
      {scan?.items && (
        <section className="card">
          <h2>Found on the photo</h2>
          {scan.items.length === 0 && <p className="hint">No parts found.</p>}
          {scan.items.filter((i) => !i.part).map((i) => (
            <p key={i.code} className="hint">Unknown code {i.code} × {i.quantity}, skipped.</p>
          ))}
          {scan.note && <p className="hint">{scan.note}</p>}
          <p className="hint">Check the numbers below, then confirm.</p>
        </section>
      )}
      <section className="card">
        <h2>Parts in stock</h2>
        {state.product.parts.map((p) => {
          const stock = state.inventory[p.id] || 0;
          const days = forecast[p.id];
          return (
            <div key={p.id} className="part">
              <div>
                <strong>{p.name}</strong>
                <small>{p.code} · {p.qty} per piece{days != null && ` · lasts ~${days} working days`}</small>
              </div>
              <span className={days != null && days < 5 ? "low" : ""}>{num(stock)}</span>
              <input type="number" inputMode="numeric" placeholder="+" value={adding[p.id] || ""}
                onChange={(e) => setAdding({ ...adding, [p.id]: e.target.value })} />
            </div>
          );
        })}
        <button className="primary wide" onClick={confirm}>Add to stock</button>
      </section>
    </>
  );
}

function Boxes({ state, update }) {
  const unboxed = L.unboxedPieces(state);
  const per = state.settings.piecesPerBox;
  const month = state.boxes.filter((b) => b.date.startsWith(L.monthKey()));
  return (
    <>
      <div className="grid">
        <Stat label="Boxes this month" value={num(month.length)} />
        <Stat label="Unboxed pieces" value={num(unboxed)} />
      </div>
      <button className="primary wide" disabled={unboxed < per} onClick={() => update(L.packBoxes(state), "Boxes packed")}>
        Pack {Math.floor(unboxed / per)} full box(es)
      </button>
      <section className="card">
        <h2>Packed</h2>
        {month.length === 0 && <p className="hint">No boxes yet this month.</p>}
        {[...month].reverse().map((b) => (
          <div key={b.boxNum} className="part"><span>Box {b.boxNum}</span><small>{b.date} · {b.pieces} pieces</small></div>
        ))}
      </section>
    </>
  );
}

function Target({ state }) {
  const { settings, product } = state;
  const [target, setTarget] = useState(String(settings.payTarget));
  const plan = L.payPlan({ ratePerPiece: settings.ratePerPiece, target: Number(target) || 0, piecesPerBox: settings.piecesPerBox, product });
  return (
    <section className="card">
      <h2>Pay target for this month</h2>
      <input type="number" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="€ per month" />
      {!plan ? <p className="hint">Set your rate per piece in Settings first.</p> : (
        <div className="grid">
          <Stat label="Pieces" value={num(plan.pieces)} />
          <Stat label="Per working day" value={num(plan.perDay)} />
          <Stat label="Boxes" value={num(plan.boxes)} />
          <Stat label="Components" value={num(plan.components)} />
        </div>
      )}
    </section>
  );
}

const SUGGESTIONS = [
  "Which part runs out first at my pace?",
  "How many pieces a day to earn €1,500 this month?",
  "Am I on track for my monthly goal?",
];

function Ask({ state }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const go = async (question) => {
    if (!question.trim()) return;
    setQ(question); setBusy(true); setError(""); setAnswer("");
    try { setAnswer((await ask(question, state)).answer); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return (
    <section className="card">
      <h2>Ask your tracker</h2>
      <div className="row">
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go(q)} placeholder="Ask about stock, goal or pay" />
        <button className="primary" disabled={busy} onClick={() => go(q)}>Ask</button>
      </div>
      <div className="chips">{SUGGESTIONS.map((s) => <button key={s} onClick={() => go(s)}>{s}</button>)}</div>
      {busy && <p className="hint">Thinking…</p>}
      {error && <p className="error">{error}</p>}
      {answer && <p className="answer">{answer}</p>}
    </section>
  );
}

function Settings({ state, update }) {
  const { settings, product } = state;
  const set = (k, v) => update({ ...state, settings: { ...settings, [k]: v } });
  const setNum = (k) => (e) => set(k, parseFloat(e.target.value) || 0);
  const setPart = (i, k, v) => {
    const parts = product.parts.map((p, j) => (j === i ? { ...p, [k]: k === "qty" ? Math.max(1, parseInt(v, 10) || 1) : v } : p));
    update({ ...state, product: { ...product, parts } });
  };
  const addPart = () => {
    const id = `p${Date.now()}`;
    update({ ...state, product: { ...product, parts: [...product.parts, { id, code: "", name: "New part", qty: 1 }] }, inventory: { ...state.inventory, [id]: 0 } });
  };
  const removePart = (i) => update({ ...state, product: { ...product, parts: product.parts.filter((_, j) => j !== i) } });

  return (
    <>
      <section className="card">
        <h2>Pay and goals</h2>
        <Field label="Rate per piece (€)"><input type="number" step="0.01" value={settings.ratePerPiece || ""} onChange={setNum("ratePerPiece")} /></Field>
        <Field label="Monthly goal (pieces)"><input type="number" value={settings.monthlyGoal || ""} onChange={setNum("monthlyGoal")} /></Field>
        <Field label="Pay target (€ per month)"><input type="number" value={settings.payTarget || ""} onChange={setNum("payTarget")} /></Field>
        <Field label="Pieces per box"><input type="number" value={settings.piecesPerBox || ""} onChange={(e) => set("piecesPerBox", Math.max(1, parseInt(e.target.value, 10) || 1))} /></Field>
      </section>
      <section className="card">
        <h2>Product and parts kit</h2>
        <Field label="Product name"><input value={product.name} onChange={(e) => update({ ...state, product: { ...product, name: e.target.value } })} /></Field>
        {product.parts.map((p, i) => (
          <div key={p.id} className="kit">
            <input value={p.code} placeholder="Code" onChange={(e) => setPart(i, "code", e.target.value)} />
            <input value={p.name} placeholder="Name" onChange={(e) => setPart(i, "name", e.target.value)} />
            <input type="number" value={p.qty} onChange={(e) => setPart(i, "qty", e.target.value)} />
            <button className="icon" aria-label="Remove part" onClick={() => removePart(i)}>✕</button>
          </div>
        ))}
        <button className="ghost wide" onClick={addPart}>Add part</button>
      </section>
      <section className="card">
        <h2>AI features</h2>
        <Field label="App token (if the server has one)"><input value={settings.appToken || ""} onChange={(e) => set("appToken", e.target.value)} /></Field>
        <Field label="Server address (blank = this site)"><input value={settings.apiBase || ""} onChange={(e) => set("apiBase", e.target.value.replace(/\/$/, ""))} placeholder="https://your-app.vercel.app" /></Field>
      </section>
      <section className="card">
        <h2>Data</h2>
        <button className="ghost wide" onClick={() => exportJson(state)}>Download backup</button>
        <button className="ghost wide" onClick={() => update(demoState(), "Demo data loaded")}>Load demo data</button>
        <button className="danger wide" onClick={() => confirm("Delete all data?") && update(emptyState(), "Reset")}>Reset everything</button>
      </section>
    </>
  );
}

function Stat({ label, value, hint, warn }) {
  return (
    <div className={`stat${warn ? " warn" : ""}`}>
      <small>{label}</small>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}
