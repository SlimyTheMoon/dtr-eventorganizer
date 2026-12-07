import { clsx } from "clsx";
import { AlertTriangle, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Virtuoso } from "react-virtuoso";
import { toast } from "sonner";
import { Button, Credits, Dialog, Empty, ErrorNote, Field, Loading, MonthSwitcher, PageHeader, Panel, Segmented, ShareBar, Tag, Thumbs } from "../components/ui";
import { api, useApi, useSession } from "../lib/api";
import { cr, currentMonth, int, k, when } from "../lib/format";
import type { Bounty } from "../lib/types";

type Resp = { month: string | null; counts: Record<"pending" | "approved" | "rejected", number>; rows: Bounty[] };
type Status = "pending" | "approved" | "rejected" | "all";

export default function Bounties() {
  const [params, setParams] = useSearchParams();
  const kill = params.get("kill");
  const pilot = params.get("pilot");
  const month = params.get("month") ?? currentMonth();
  const status = (params.get("status") as Status) ?? (kill || pilot ? "all" : "pending");
  const q = kill ? `kill=${kill}` : pilot ? `pilot=${encodeURIComponent(pilot)}` : `month=${month}`;
  const { data, setData, error } = useApi<Resp>(`/api/bounties?${q}`);
  const [openId, setOpenId] = useState<number | null>(null);

  const rows = useMemo(() => (data?.rows ?? []).filter((b) => status === "all" || b.status === status), [data, status]);
  const open = data?.rows.find((b) => b.id === openId) ?? null;

  const setStatus = (s: Status) => {
    const next = new URLSearchParams(params);
    next.set("status", s);
    setParams(next, { replace: true });
  };
  const clearFilter = () => setParams(new URLSearchParams({ month: currentMonth() }));

  const onChanged = (b: Bounty) => {
    if (!data) return;
    const before = data.rows.find((x) => x.id === b.id);
    const counts = { ...data.counts };
    if (before && before.status !== b.status) {
      counts[before.status] -= 1;
      counts[b.status] += 1;
    }
    setData({ ...data, counts, rows: data.rows.map((x) => (x.id === b.id ? b : x)) });
  };

  const total = data ? data.counts.pending + data.counts.approved + data.counts.rejected : 0;

  return (
    <>
      <PageHeader title="Bounties" sub={kill ? `Every share of ${kill}.` : pilot ? `All bounties logged by ${pilot}.` : "Check the proof, then approve or reject."}>
        {kill || pilot
          ? <Button intent="ghost" onClick={clearFilter}><X size={16} />Show {kill ? "the whole month" : "all pilots"}</Button>
          : <MonthSwitcher month={month} />}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented<Status> value={status} onChange={setStatus} options={[
          { value: "pending", label: `Waiting ${data?.counts.pending ?? "–"}` },
          { value: "approved", label: `Approved ${data?.counts.approved ?? "–"}` },
          { value: "rejected", label: `Rejected ${data?.counts.rejected ?? "–"}` },
          { value: "all", label: `All ${total}` },
        ]} />
      </div>

      {error ? <ErrorNote message={error.message} /> : !data ? <Loading /> : rows.length === 0 ? (
        <Empty title={status === "pending" ? "Nothing waiting for approval" : "No bounties here"}>
          {status === "pending" ? "New kills appear here as soon as pilots log them with /bounty in Discord." : "Try another month or filter."}
        </Empty>
      ) : (
        <Panel inner="p-0">
          <div className="eyebrow hidden grid-cols-[96px_minmax(0,1.3fr)_minmax(0,1.4fr)_120px_150px] gap-4 border-b border-border px-5 py-3 text-secondary lg:grid">
            <span>Kill</span><span>Target</span><span>Pilot and share</span><span className="text-right">Payout</span><span>Status</span>
          </div>
          <Virtuoso useWindowScroll data={rows} computeItemKey={(_, b) => b.id}
            itemContent={(_, b) => <Row b={b} onOpen={() => setOpenId(b.id)} />} />
        </Panel>
      )}

      {open && <Review b={open} open={!!open} onOpenChange={(o) => !o && setOpenId(null)} onChanged={onChanged} />}
    </>
  );
}

function Row({ b, onOpen }: { b: Bounty; onOpen: () => void }) {
  return (
    <button onClick={onOpen} data-row
      className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 border-b border-border px-5 py-3.5 text-left transition-colors hover:bg-tint-hover focus-visible:bg-tint-hover lg:grid-cols-[96px_minmax(0,1.3fr)_minmax(0,1.4fr)_120px_150px] lg:items-center">
      <div className="order-1 lg:order-none">
        <div className="font-mono text-[13px] font-medium text-accent">{b.kill.code}</div>
        <div className="text-[12px] text-secondary">{when(b.created_at)}</div>
      </div>
      <div className="order-3 col-span-2 min-w-0 lg:order-none lg:col-span-1">
        <div className="truncate text-primary">{b.kill.victim}</div>
        <div className="truncate text-[13px] text-secondary">{b.kill.faction}, {b.kill.class}</div>
      </div>
      <div className="order-4 col-span-2 min-w-0 lg:order-none lg:col-span-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-primary">{b.ship_name}</span>
          <span className="shrink-0 text-[12px] text-secondary">{b.affiliation}</span>
          <span className="num ml-auto shrink-0 text-[13px] text-accent">{b.damage_pct}%</span>
        </div>
        <div className="mt-1.5"><ShareBar mine={b.damage_pct} total={b.kill.shares_used} /></div>
      </div>
      <div className="order-2 text-right lg:order-none">
        <Credits value={b.final_payout} animated={false} className="text-[17px]" />
        {b.event && <div className="text-[12px] text-accent">{b.event.mode === "multiplier" ? `×${b.event.value} event` : "flat event"}</div>}
      </div>
      <div className="order-5 col-span-2 flex flex-wrap items-center gap-1.5 lg:order-none lg:col-span-1">
        <Tag tone={b.status}>{b.status === "pending" ? "waiting" : b.status}</Tag>
        {b.flags.length > 0 && (
          <span title={b.flags.map((f) => f.text).join("\n")} className="inline-flex items-center gap-1 text-[12px] text-warning">
            <AlertTriangle size={13} />{b.flags.length}
          </span>
        )}
      </div>
    </button>
  );
}

function Review({ b, open, onOpenChange, onChanged }: {
  b: Bounty; open: boolean; onOpenChange: (o: boolean) => void; onChanged: (b: Bounty) => void;
}) {
  const can = useSession((s) => s.can)("approve_bounties");
  const [override, setOverride] = useState<string>("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const overrideValue = override.trim() === "" ? null : Number(override.replace(/[^\d]/g, ""));

  const act = async (action: "approve" | "reject" | "reopen") => {
    setBusy(true);
    try {
      const updated = await api.post<Bounty>(`/api/bounties/${b.id}/review`, { action, override: action === "approve" ? overrideValue : null, note });
      onChanged(updated);
      const verb = action === "approve" ? "Approved" : action === "reject" ? "Rejected" : "Reopened";
      toast.success(`${verb} ${b.kill.code}`, { description: action === "approve" ? `${cr(updated.final_payout)} to ${updated.payee}` : `${b.ship_name}, ${b.damage_pct}%` });
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const v = b.values;
  const flat = b.event?.mode === "flat";

  return (
    <Dialog open={open} onOpenChange={onOpenChange} wide
      title={<span className="flex items-baseline gap-3"><span className="font-mono text-[15px] font-medium text-accent">{b.kill.code}</span>{b.kill.victim}</span>}
      description={`${b.kill.faction_label}, ${b.kill.class}. Logged ${when(b.created_at)} by ${b.user_name}.`}>

      {/* The payout as an equation, in the same terms as the calculator. */}
      <div className="rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-3">
          {flat ? <Term value={k(b.event!.value)} label={`flat, ${b.event!.name}`} /> : (
            <>
              <span className="pb-1 text-2xl text-secondary">(</span>
              <Term value={k(v.enemy)} label={b.kill.faction} />
              <Op>+</Op>
              <Term value={k(v.class)} label={b.kill.class} />
              <Op>+</Op>
              <Term value={k(v.affiliation)} label={`${b.affiliation} ID`} />
              <span className="pb-1 text-2xl text-secondary">)</span>
            </>
          )}
          <Op>×</Op>
          <Term value={String(v.mult)} label={`${b.damage_pct}% damage`} />
          {b.event?.mode === "multiplier" && (<><Op>×</Op><Term value={String(b.event.value)} label={b.event.name} tone="scan" /></>)}
          <Op>=</Op>
          <div>
            <Credits value={b.payout} animated={false} className="text-[34px] leading-none" />
            <div className="mt-1 text-[12px] text-secondary">to {b.payee}</div>
          </div>
        </div>
        {b.final_payout !== b.payout && (
          <p className="mt-3 border-t border-border pt-3 text-[13px] text-secondary">
            Overridden to <span className="num text-primary">{int(b.final_payout)} cr</span> by {b.reviewed_by}: {b.review_note}
          </p>
        )}
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <div>
          <h3 className="eyebrow mb-2 text-secondary">Pilot</h3>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[14px]">
            <dt className="text-secondary">Ship</dt><dd className="truncate">{b.ship_name}</dd>
            <dt className="text-secondary">Discord</dt><dd className="truncate">{b.user_name}</dd>
            <dt className="text-secondary">ID used</dt><dd>{b.affiliation}</dd>
            <dt className="text-secondary">Kill shares</dt><dd>{b.kill.shares_used}% from {b.kill.pilots} {b.kill.pilots === 1 ? "pilot" : "pilots"}</dd>
          </dl>
        </div>
        <div>
          <h3 className="eyebrow mb-2 text-secondary">Check before approving</h3>
          {b.flags.length === 0 ? <p className="text-[14px] text-secondary">Nothing unusual.</p> : (
            <ul className="space-y-1.5">
              {b.flags.map((f) => (
                <li key={f.key} className="flex gap-2 text-[14px] text-warning"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{f.text}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-5">
        <h3 className="eyebrow mb-2 text-secondary">Proof</h3>
        {b.attachments.length === 0 && !b.proof_text && <p className="text-[14px] text-secondary">No proof attached.</p>}
        <Thumbs items={b.attachments} size={84} />
        {b.proof_text && <p className="mt-2 whitespace-pre-wrap break-words border border-border bg-body px-3 py-2 text-[13px] text-secondary">{b.proof_text}</p>}
      </div>

      {b.status !== "pending" && (
        <p className="mt-5 text-[14px] text-secondary">
          <Tag tone={b.status}>{b.status}</Tag> by {b.reviewed_by} on {when(b.reviewed_at)}{b.review_note && b.final_payout === b.payout ? `: ${b.review_note}` : "."}
        </p>
      )}

      {can && (
        <div className={clsx("mt-6 border-t border-border pt-5")}>
          {b.status === "pending" ? (
            <>
              <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
                <Field label="Different amount (optional)">
                  <input className="field num" inputMode="numeric" placeholder={int(b.payout)} value={override} onChange={(e) => setOverride(e.target.value)} />
                </Field>
                <Field label={overrideValue !== null ? "Reason for the different amount" : "Note (optional)"}>
                  <input className="field" value={note} onChange={(e) => setNote(e.target.value)}
                    placeholder={overrideValue !== null ? "Required with a different amount" : "Shown in the log"} />
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Button intent="danger" disabled={busy} onClick={() => act("reject")}>Reject</Button>
                <Button intent="ok" disabled={busy || (overrideValue !== null && !note.trim())} onClick={() => act("approve")}>
                  Approve {overrideValue !== null ? cr(overrideValue) : cr(b.payout)}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex justify-end">
              <Button disabled={busy} onClick={() => act("reopen")}>Move back to waiting</Button>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

function Term({ value, label, tone }: { value: string; label: string; tone?: "scan" }) {
  return (
    <div className="min-w-0">
      <div className={clsx("num text-[26px] leading-none", tone === "scan" ? "text-accent" : "text-primary")}>{value}</div>
      <div className="mt-1 max-w-[9rem] truncate text-[12px] text-secondary">{label}</div>
    </div>
  );
}

function Op({ children }: { children: string }) {
  return <span className="num pb-5 text-xl text-secondary">{children}</span>;
}
