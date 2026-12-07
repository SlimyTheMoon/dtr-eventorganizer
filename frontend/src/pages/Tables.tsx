import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, Credits, ErrorNote, Field, Loading, PageHeader, Panel, SelectField } from "../components/ui";
import { api, useApi, useSession } from "../lib/api";
import { int, k } from "../lib/format";
import type { Bracket, TableRow, Tables as T } from "../lib/types";

const SECTIONS: { key: "factions" | "classes" | "affiliations"; title: string; sub: string }[] = [
  { key: "factions", title: "Enemy ID", sub: "Faction of the ship destroyed." },
  { key: "classes", title: "Ship type", sub: "Class of the ship destroyed." },
  { key: "affiliations", title: "Your ID", sub: "The ID on the hunter's own ship." },
];

export default function Tables() {
  const { data, setData, error } = useApi<T>("/api/tables");
  const can = useSession((s) => s.can)("manage_tables");

  if (error) return <ErrorNote message={error.message} />;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader title="Payout rules" sub="Payout = (Enemy ID + Ship type + Your ID) × damage bracket. Changes apply to new kills; logged kills keep the values they were calculated with." />
      <Calculator t={data} />
      <div className="mt-8 grid items-start gap-6 xl:grid-cols-2">
        {SECTIONS.map((s) => (
          <Panel key={s.key} inner="p-5">
            <h2 className="text-lg">{s.title}</h2>
            <p className="text-[13px] text-secondary">{s.sub}</p>
            <div className="mt-4 space-y-1.5">
              {data[s.key].map((r) => <RowEditor key={r.id} kind={s.key} row={r} can={can} onSaved={setData} />)}
              {can && <RowEditor kind={s.key} row={null} can onSaved={setData} />}
            </div>
          </Panel>
        ))}
        <Panel inner="p-5">
          <h2 className="text-lg">Damage brackets</h2>
          <p className="text-[13px] text-secondary">Share of the target's total health pool. Below the lowest bracket pays nothing. Shares on one kill may add up to more than ×1.</p>
          <div className="mt-4 space-y-1.5">
            {data.brackets.map((b) => <BracketEditor key={b.id} b={b} can={can} onSaved={setData} />)}
            {can && <BracketEditor b={null} can onSaved={setData} />}
          </div>
        </Panel>
      </div>
    </>
  );
}

/** Try the formula with the live tables: the same numbers the bot will use. */
function Calculator({ t }: { t: T }) {
  const active = (rows: TableRow[]) => rows.filter((r) => r.active);
  const [f, setF] = useState<number | null>(active(t.factions)[0]?.id ?? null);
  const [c, setC] = useState<number | null>(active(t.classes)[0]?.id ?? null);
  const [a, setA] = useState<number | null>(active(t.affiliations)[0]?.id ?? null);
  const [dmg, setDmg] = useState(61);
  const fv = t.factions.find((x) => x.id === f), cv = t.classes.find((x) => x.id === c), av = t.affiliations.find((x) => x.id === a);
  const mult = useMemo(() => t.brackets.find((b) => dmg >= b.min_pct && dmg <= b.max_pct)?.mult ?? 0, [t.brackets, dmg]);
  const base = (fv?.value ?? 0) + (cv?.value ?? 0) + (av?.value ?? 0);
  const payout = Math.round(base * mult);

  return (
    <Panel accent="credit" inner="grid gap-6 p-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-center">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Enemy ID"><SelectField value={f} onChange={setF} options={active(t.factions).map((r) => ({ value: r.id, label: r.label }))} /></Field>
        <Field label="Ship type"><SelectField value={c} onChange={setC} options={active(t.classes).map((r) => ({ value: r.id, label: r.label }))} /></Field>
        <Field label="Your ID"><SelectField value={a} onChange={setA} options={active(t.affiliations).map((r) => ({ value: r.id, label: r.label }))} /></Field>
        <div>
          <span className="label">Damage dealt: <span className="num text-accent">{dmg}%</span></span>
          <input type="range" min={0} max={100} value={dmg} onChange={(e) => setDmg(Number(e.target.value))} className="mt-2 w-full accent-[var(--color-accent)]" aria-label="Damage dealt in percent" />
        </div>
      </div>
      <div className="lg:border-l lg:border-border lg:pl-6">
        <p className="eyebrow text-secondary">({k(fv?.value ?? 0)} + {k(cv?.value ?? 0)} + {k(av?.value ?? 0)}) × {mult}</p>
        <Credits value={payout} className="mt-2 block text-[64px] leading-[0.9]" />
        <p className="mt-2 text-[13px] text-secondary">{mult === 0 ? "Below the lowest damage bracket: no payout." : `What /bounty pays for this kill, before events.`}</p>
      </div>
    </Panel>
  );
}

function RowEditor({ kind, row, can, onSaved }: { kind: string; row: TableRow | null; can: boolean; onSaved: (t: T) => void }) {
  const [label, setLabel] = useState(row?.label ?? "");
  const [short, setShort] = useState(row?.short ?? "");
  const [value, setValue] = useState(row ? String(row.value) : "");
  const [active, setActive] = useState(row?.active ?? true);
  const [busy, setBusy] = useState(false);
  const dirty = !row ? !!(label || short || value) : label !== row.label || short !== row.short || value !== String(row.value) || active !== row.active;

  if (!can && row) {
    return (
      <div className="flex items-baseline gap-3 border-b border-border py-1.5 last:border-0">
        <span className={row.active ? "text-primary" : "text-secondary line-through"}>{row.label}</span>
        <span className="num ml-auto text-primary">{int(row.value)}</span>
      </div>
    );
  }
  const save = async () => {
    setBusy(true);
    try {
      const t = await api.post<T>(`/api/tables/${kind}`, { id: row?.id ?? null, label, short, value: Number(value.replace(/[^\d]/g, "")) || 0, sort: row?.sort ?? 99, active });
      onSaved(t);
      toast.success(row ? `Saved ${short}` : `Added ${short}`);
      if (!row) { setLabel(""); setShort(""); setValue(""); }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_96px_auto] items-center gap-1.5">
      <input className="field h-9 py-1 text-[14px]" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={row ? "" : "New entry"} aria-label="Name" disabled={row ? !active : false} />
      <input className="field h-9 py-1 text-[14px]" value={short} onChange={(e) => setShort(e.target.value)} placeholder="Short" aria-label="Short name in claims" />
      <input className="field num h-9 py-1 text-right text-[14px] text-primary" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0" aria-label="Credits" />
      <div className="flex items-center gap-1">
        {row && <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" title="Offered in /bounty" aria-label="Active" />}
        <Button size="sm" intent={row ? "outline" : "primary"} disabled={!dirty || busy} onClick={save} className="w-16">{row ? "Save" : <Plus size={15} />}</Button>
      </div>
    </div>
  );
}

function BracketEditor({ b, can, onSaved }: { b: Bracket | null; can: boolean; onSaved: (t: T) => void }) {
  const [min, setMin] = useState(b ? String(b.min_pct) : "");
  const [max, setMax] = useState(b ? String(b.max_pct) : "");
  const [mult, setMult] = useState(b ? String(b.mult) : "");
  const [busy, setBusy] = useState(false);
  if (!can && b) {
    return <div className="flex border-b border-border py-1.5 last:border-0"><span>{b.min_pct}% to {b.max_pct}%</span><span className="num ml-auto text-accent">×{b.mult}</span></div>;
  }
  const dirty = !b ? !!(min && max && mult) : min !== String(b.min_pct) || max !== String(b.max_pct) || mult !== String(b.mult);
  const save = async () => {
    setBusy(true);
    try {
      onSaved(await api.post<T>("/api/brackets", { id: b?.id ?? null, min_pct: Number(min), max_pct: Number(max), mult: Number(mult) }));
      toast.success("Bracket saved");
      if (!b) { setMin(""); setMax(""); setMult(""); }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto] items-center gap-1.5 text-[14px]">
      <input className="field num h-9 py-1 text-right" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} placeholder="from" aria-label="From percent" />
      <span className="text-secondary">% to</span>
      <input className="field num h-9 py-1 text-right" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} placeholder="to" aria-label="To percent" />
      <span className="text-secondary">% ×</span>
      <input className="field num h-9 py-1 text-right text-accent" inputMode="decimal" value={mult} onChange={(e) => setMult(e.target.value)} placeholder="0.5" aria-label="Multiplier" />
      <Button size="sm" intent={b ? "outline" : "primary"} disabled={!dirty || busy} onClick={save} className="w-16">{b ? "Save" : <Plus size={15} />}</Button>
    </div>
  );
}
