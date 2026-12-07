import { Check, Copy, Download } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { Button, Credits, Dialog, Empty, ErrorNote, Field, Loading, MonthSwitcher, Notice, PageHeader, Panel } from "../components/ui";
import { api, useApi, useSession } from "../lib/api";
import { cr, currentMonth, int, monthLabel, when } from "../lib/format";

type Row = { payee: string; count: number; due: number; paid: number; remaining: number; gc: string[] };
type Resp = {
  month: string; limit: number; rows: Row[]; pending: { count: number; total: number };
  history: { id: number; payee: string; amount: number; paid_by: string; paid_at: string; note: string }[];
};

export default function Payouts() {
  const [params] = useSearchParams();
  const month = params.get("month") ?? currentMonth();
  const { data, error, reload } = useApi<Resp>(`/api/payouts?month=${month}`);
  const canPay = useSession((s) => s.can)("mark_paid");
  const [confirm, setConfirm] = useState<Row | null>(null);
  const reduce = useReducedMotion();

  if (error) return <ErrorNote message={error.message} />;
  if (!data) return <Loading />;
  const open = data.rows.filter((r) => r.remaining > 0);
  const done = data.rows.filter((r) => r.remaining === 0);
  const totalOpen = open.reduce((a, r) => a + r.remaining, 0);

  return (
    <>
      <PageHeader title="Payouts" sub={`Approved bounties for ${monthLabel(month)}, per character the credits go to.`}>
        <Button intent="ghost" href={`/api/payouts.csv?month=${month}`}><Download size={16} />CSV</Button>
        <MonthSwitcher month={month} />
      </PageHeader>

      {data.pending.count > 0 && (
        <Notice to={`/bounties?status=pending&month=${month}`}>
          {data.pending.count} {data.pending.count === 1 ? "bounty" : "bounties"} ({int(data.pending.total)} cr) still waiting for approval aren't included yet.
        </Notice>
      )}

      <div className="mb-6 flex flex-wrap items-end gap-x-10 gap-y-3">
        <div>
          <p className="text-[13px] font-medium text-accent">Still to send</p>
          <Credits value={totalOpen} className="mt-2 block text-[clamp(36px,4.5vw,56px)] leading-none" />
        </div>
        <p className="max-w-md pb-1 text-[14px] text-secondary">
          Copy each /gc line into the game chat, then mark the payee as paid. Transfers over {int(data.limit)} cr are split into several lines.
        </p>
      </div>

      {data.rows.length === 0 ? (
        <Empty title="No approved bounties this month">Approve bounties first; they show up here grouped by who gets the credits.</Empty>
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {open.map((r) => (
              <motion.div key={r.payee} layout={!reduce} exit={{ opacity: 0, height: 0, marginTop: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
                <Panel inner="p-5">
                  <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
                    <div className="min-w-0">
                      <div className="truncate font-heading text-[24px] font-bold text-primary">{r.payee}</div>
                      <div className="text-[13px] text-secondary">
                        {r.count} {r.count === 1 ? "bounty" : "bounties"}{r.paid > 0 && `, ${int(r.paid)} cr already sent`}
                      </div>
                    </div>
                    <Credits value={r.remaining} animated={false} className="ml-auto text-[26px] leading-none" />
                  </div>
                  <div className="mt-4 space-y-2">
                    {r.gc.map((line, i) => <GcLine key={i} line={line} />)}
                  </div>
                  {canPay && (
                    <div className="mt-4 flex justify-end">
                      <Button intent="credit" onClick={() => setConfirm(r)}><Check size={16} />Mark {cr(r.remaining)} as paid</Button>
                    </div>
                  )}
                </Panel>
              </motion.div>
            ))}
          </AnimatePresence>

          {done.length > 0 && (
            <div className="pt-6">
              <h2 className="mb-3 text-lg">Paid in full</h2>
              <Panel inner="p-0">
                <ul>
                  {done.map((r) => (
                    <motion.li key={r.payee} layout={!reduce} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }}
                      className="flex items-center gap-4 border-b border-border px-5 py-3 last:border-0">
                      <Check size={16} className="text-success" />
                      <span className="truncate text-primary">{r.payee}</span>
                      <span className="text-[13px] text-secondary">{r.count} {r.count === 1 ? "bounty" : "bounties"}</span>
                      <span className="num ml-auto text-secondary">{int(r.due)} cr</span>
                    </motion.li>
                  ))}
                </ul>
              </Panel>
            </div>
          )}
        </div>
      )}

      {data.history.length > 0 && (
        <div className="pt-8">
          <h2 className="mb-3 text-lg">Payment log</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead><tr className="eyebrow text-left text-secondary"><th className="py-2 pr-4 font-normal">When</th><th className="pr-4 font-normal">Payee</th><th className="pr-4 text-right font-normal">Amount</th><th className="pr-4 font-normal">Marked by</th><th className="font-normal">Note</th></tr></thead>
              <tbody>
                {data.history.map((h) => (
                  <tr key={h.id} className="border-t border-border">
                    <td className="py-2 pr-4 text-secondary">{when(h.paid_at)}</td><td className="pr-4">{h.payee}</td>
                    <td className="num pr-4 text-right text-primary">{int(h.amount)}</td><td className="pr-4 text-secondary">{h.paid_by}</td><td className="text-secondary">{h.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {confirm && <MarkPaid row={confirm} month={month} onClose={() => setConfirm(null)} onDone={reload} />}
    </>
  );
}

function GcLine({ line }: { line: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line);
      setCopied(true);
      toast.success("Copied", { description: line });
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Copying isn't allowed here. Select the line and copy it by hand.");
    }
  };
  return (
    <div className="flex items-center gap-2 border border-border bg-body pl-3">
      <code className="min-w-0 flex-1 select-all truncate py-2 font-mono text-[13px] text-primary">{line}</code>
      <button onClick={copy} className="press grid h-9 w-10 shrink-0 place-items-center border-l border-border text-secondary hover:text-accent" aria-label="Copy /gc line">
        {copied ? <Check size={16} className="text-success" /> : <Copy size={16} />}
      </button>
    </div>
  );
}

function MarkPaid({ row, month, onClose, onDone }: { row: Row; month: string; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api.post("/api/payouts/mark", { month, payee: row.payee, amount: row.remaining, note });
      toast.success(`Marked ${row.payee} as paid`, { description: cr(row.remaining) });
      onClose();
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={`Mark ${row.payee} as paid`}
      description="Only do this after the credits were sent in game. It's recorded in the payment log.">
      <div className="flex items-baseline justify-between border-b border-border pb-4">
        <span className="text-secondary">Amount</span><Credits value={row.remaining} animated={false} className="text-2xl" />
      </div>
      <div className="mt-4"><Field label="Note (optional)"><input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. sent by Kade in Manhattan" /></Field></div>
      <div className="mt-5 flex justify-end gap-2">
        <Button intent="ghost" onClick={onClose}>Cancel</Button>
        <Button intent="credit" disabled={busy} onClick={save}><Check size={16} />Mark as paid</Button>
      </div>
    </Dialog>
  );
}
