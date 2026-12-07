import NumberFlow from "@number-flow/react";
import { ArrowLeft, Pencil } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link, useParams } from "react-router";
import { EventForm } from "../components/EventForm";
import { Button, Credits, Empty, ErrorNote, Loading, PageHeader, Panel, Tag, Thumbs } from "../components/ui";
import { useApi, useSession } from "../lib/api";
import { int, relative, when } from "../lib/format";
import type { Attachment, EventT } from "../lib/types";

type Detail = {
  event: EventT;
  delivery?: {
    total: number;
    by_pilot: { name: string; amount: number; runs: number }[];
    by_commodity: { name: string; amount: number }[];
    recent: { id: number; user_name: string; ship_name: string; commodity: string; amount: number; proof_text: string; created_at: string; attachments: Attachment[] }[];
  };
  bounty?: { status: string; count: number; total: number }[];
};

export default function EventDetail() {
  const { id } = useParams();
  const { data, error, setData } = useApi<Detail>(`/api/events/${id}`);
  const can = useSession((s) => s.can)("manage_events");
  const [editing, setEditing] = useState(false);

  if (error) return <ErrorNote message={error.message} />;
  if (!data) return <Loading />;
  const e = data.event;
  const stateTag = e.state === "running" ? <Tag tone="scan">running, ends {relative(e.ends_at)}</Tag>
    : e.state === "upcoming" ? <Tag>starts {relative(e.starts_at)}</Tag> : <Tag>ended</Tag>;

  return (
    <>
      <Link to="/events" className="mb-3 inline-flex items-center gap-1.5 text-[14px] text-secondary hover:text-accent"><ArrowLeft size={15} />Events</Link>
      <PageHeader title={e.name} sub={<span className="flex flex-wrap items-center gap-2">{stateTag}<span>{when(e.starts_at)} to {when(e.ends_at)}</span></span>}>
        {can && <Button onClick={() => setEditing(true)}><Pencil size={15} />Edit</Button>}
      </PageHeader>
      {e.note && <p className="mb-6 max-w-2xl whitespace-pre-wrap border-l-2 border-strong pl-4 text-secondary">{e.note}</p>}

      {data.delivery ? <Delivery d={data.delivery} e={e} /> : (
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <Panel accent="credit" inner="p-6">
            <p className="text-secondary">Bounty boost</p>
            <div className="num mt-1 text-[64px] leading-none text-accent">{e.mode === "multiplier" ? `×${e.value}` : `${int(e.value)}`}</div>
            <p className="mt-3 text-[14px] text-secondary">
              {e.mode === "multiplier" ? "on the normal payout of every kill logged while it runs." : "credits per kill instead of the normal values, still scaled by the damage share."}
            </p>
          </Panel>
          <Panel inner="p-6">
            <h2 className="text-lg">Kills during this event</h2>
            {!data.bounty?.length ? <p className="mt-3 text-secondary">None yet.</p> : (
              <dl className="mt-4 grid grid-cols-3 gap-4">
                {data.bounty.map((b) => (
                  <div key={b.status}><dt className="text-[13px] text-secondary">{b.status === "pending" ? "waiting" : b.status}</dt>
                    <dd className="num text-2xl">{b.count}</dd><dd><Credits value={b.total} animated={false} className="text-[15px]" /></dd></div>
                ))}
              </dl>
            )}
          </Panel>
        </div>
      )}

      {editing && <EventForm event={e} open onClose={() => setEditing(false)}
        onSaved={(saved) => { setData({ ...data, event: saved }); setEditing(false); }} />}
    </>
  );
}

function Delivery({ d, e }: { d: NonNullable<Detail["delivery"]>; e: EventT }) {
  const pct = e.target_amount ? Math.min(100, (d.total / e.target_amount) * 100) : null;
  const pilotMax = Math.max(1, ...d.by_pilot.map((p) => p.amount));
  return (
    <>
      <Panel accent="scan" inner="p-6 md:p-8">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
          <div>
            <p className="text-[13px] font-medium text-accent">Delivered so far</p>
            <div className="num text-[clamp(56px,7vw,84px)] leading-[0.9] text-primary"><NumberFlow value={d.total} locales="en-US" /></div>
          </div>
          {e.target_amount && <p className="pb-1.5 text-secondary">of <span className="num text-primary">{int(e.target_amount)}</span> units target</p>}
        </div>
        {pct !== null && (
          <div className="mt-5">
            <div className="relative h-2 overflow-hidden bg-track">
              {/* transform, not width: runs on the compositor */}
              <div className="h-full origin-left bg-accent-bg transition-transform duration-500 ease-[var(--ease-out)]" style={{ transform: `scaleX(${pct / 100})` }} />
            </div>
            <div className="num mt-1.5 text-right text-[13px] text-accent">{pct.toFixed(1)}%</div>
          </div>
        )}
      </Panel>

      {d.by_commodity.length === 0 ? (
        <div className="mt-6"><Empty title="No deliveries yet">Pilots log them in Discord with /delivery while the event runs.</Empty></div>
      ) : (
        <>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Panel inner="p-5">
              <h2 className="text-lg">By commodity</h2>
              <ResponsiveContainer width="100%" height={Math.max(120, d.by_commodity.length * 44)}>
                <BarChart layout="vertical" data={d.by_commodity} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={110} tickLine={false} axisLine={false} tick={{ fill: "var(--color-text-primary)", fontSize: 14, fontFamily: "inherit" }} />
                  <Tooltip cursor={{ fill: "var(--color-tint-hover)" }} contentStyle={{ background: "var(--color-background-popover)", border: "1px solid var(--color-border-emphasized)", borderRadius: 8 }}
                    formatter={(v) => [int(Number(v)), "units"]} labelStyle={{ color: "var(--color-text-primary)" }} />
                  <Bar dataKey="amount" fill="var(--color-accent)" barSize={14} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <Panel inner="p-5">
              <h2 className="text-lg">By pilot</h2>
              <ol className="mt-4 space-y-3">
                {d.by_pilot.map((p) => (
                  <li key={p.name}>
                    <div className="flex items-baseline gap-2"><span className="truncate">{p.name}</span>
                      <span className="text-[12px] text-secondary">{p.runs} {p.runs === 1 ? "run" : "runs"}</span>
                      <span className="num ml-auto">{int(p.amount)}</span></div>
                    <div className="mt-1 h-1  bg-track"><div className="h-full  bg-accent-bg" style={{ width: `${(p.amount / pilotMax) * 100}%` }} /></div>
                  </li>
                ))}
              </ol>
            </Panel>
          </div>

          <h2 className="mb-3 mt-8 text-lg">Latest deliveries</h2>
          <Panel inner="p-0">
            <ul>
              {d.recent.map((r) => (
                <li key={r.id} className="grid gap-x-4 gap-y-1 border-b border-border px-5 py-3 last:border-0 sm:grid-cols-[140px_minmax(0,1fr)_auto]">
                  <span className="text-[13px] text-secondary">{when(r.created_at)}</span>
                  <span className="min-w-0 truncate"><span className="text-primary">{r.ship_name}</span> <span className="text-secondary">delivered {r.commodity}</span></span>
                  <span className="num text-right">{int(r.amount)}</span>
                  {(r.attachments.length > 0 || r.proof_text) && (
                    <div className="sm:col-span-3"><Thumbs items={r.attachments} size={40} />{r.proof_text && <p className="text-[13px] text-secondary">{r.proof_text}</p>}</div>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </>
  );
}
