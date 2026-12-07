import { clsx } from "clsx";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Credits, ErrorNote, Loading, MonthSwitcher, Notice, PageHeader, Panel, Tag } from "../components/ui";
import { useApi, useSession } from "../lib/api";
import { currentMonth, day, int, k, monthLabel } from "../lib/format";
import type { EventT } from "../lib/types";

type Dash = {
  month: string;
  totals: { approved: number; pending: number; entries: number; kills: number };
  series: { month: string; approved: number; pending: number; count: number }[];
  top: { name: string; count: number; total: number }[];
  factions: { name: string; count: number; total: number }[];
  pending_all: number;
  events: EventT[];
};

export default function Overview() {
  const [params] = useSearchParams();
  const month = params.get("month") ?? currentMonth();
  const { data, error } = useApi<Dash>(`/api/dashboard?month=${month}`);
  const can = useSession((s) => s.can);
  const navigate = useNavigate();

  if (error) return <ErrorNote message={error.message} />;
  if (!data) return <Loading />;
  const t = data.totals;
  const topMax = Math.max(1, ...data.top.map((x) => x.total));
  const facMax = Math.max(1, ...data.factions.map((x) => x.count));

  return (
    <>
      <PageHeader title={monthLabel(month)} sub="Bounties logged with the bot this month.">
        <MonthSwitcher month={month} />
      </PageHeader>

      {data.pending_all > 0 && can("approve_bounties") && (
        <Notice to="/bounties?status=pending">
          {data.pending_all === 1 ? "1 bounty is" : `${data.pending_all} bounties are`} waiting for your approval.
        </Notice>
      )}

      {/* The ledger: what the org owes its hunters this month, against the year behind it. */}
      <Panel accent="credit" inner="grid gap-8 p-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:p-8">
        <div className="flex flex-col justify-between gap-6">
          <div>
            <p className="text-[13px] font-medium text-accent">Owed to hunters, {monthLabel(month)}</p>
            <Credits value={t.approved} className="mt-2 block text-[clamp(36px,4.2vw,60px)] leading-none" />
            <p className="mt-3 text-secondary">
              {t.pending > 0
                ? <>plus <span className="num text-primary">{int(t.pending)} cr</span> still waiting for approval</>
                : "Nothing is waiting for approval."}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-4 border-t border-border pt-5">
            <div><dt className="text-[13px] text-secondary">Ships destroyed</dt><dd className="num text-2xl">{t.kills}</dd></div>
            <div><dt className="text-[13px] text-secondary">Shares logged</dt><dd className="num text-2xl">{t.entries}</dd></div>
          </dl>
        </div>
        <div className="min-h-[220px]">
          <p className="eyebrow mb-2 text-secondary">Last 12 months</p>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={data.series} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="22%">
              <XAxis dataKey="month" tickFormatter={(m: string) => monthLabel(m, "short")} tickLine={false} axisLine={{ stroke: "var(--color-border)" }}
                tick={{ fill: "var(--color-text-secondary)", fontSize: 13, fontFamily: "inherit", fontWeight: 500 }} interval={0} />
              <YAxis hide />
              <Tooltip cursor={{ fill: "var(--color-tint-hover)" }} content={<SeriesTip />} />
              <Bar dataKey="approved" stackId="a" onClick={(d) => navigate(`/?month=${(d as unknown as { month: string }).month}`)} cursor="pointer">
                {data.series.map((s) => <Cell key={s.month} fill={s.month === month ? "var(--color-accent)" : "var(--color-accent-muted)"} />)}
              </Bar>
              <Bar dataKey="pending" stackId="a" radius={[4, 4, 0, 0]} onClick={(d) => navigate(`/?month=${(d as unknown as { month: string }).month}`)} cursor="pointer">
                {data.series.map((s) => <Cell key={s.month} fill={s.month === month ? "var(--color-accent-muted)" : "var(--color-accent-muted)"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel inner="p-5">
          <h2 className="text-lg">Top hunters</h2>
          {data.top.length === 0 ? <p className="mt-3 text-secondary">No kills logged yet. Pilots log them in Discord with /bounty.</p> : (
            <ol className="mt-4 space-y-3">
              {data.top.map((h, i) => (
                <li key={h.name}>
                  <div className="flex items-baseline gap-2">
                    <span className={clsx("num w-5 text-[13px]", i === 0 ? "text-accent" : "text-secondary")}>{i + 1}</span>
                    <Link to={`/bounties?pilot=${encodeURIComponent(h.name)}`} className="truncate text-primary hover:text-accent">{h.name}</Link>
                    <span className="num ml-auto text-primary">{k(h.total)}</span>
                  </div>
                  <div className="ml-7 mt-1 h-1  bg-track"><div className="h-full bg-accent-bg" style={{ width: `${(h.total / topMax) * 100}%` }} /></div>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel inner="p-5">
          <h2 className="text-lg">Factions hunted</h2>
          {data.factions.length === 0 ? <p className="mt-3 text-secondary">No kills this month.</p> : (
            <ul className="mt-4 space-y-2.5">
              {data.factions.map((f) => (
                <li key={f.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3">
                  <span className="truncate text-primary">{f.name}</span>
                  <span className="num text-[13px] text-secondary">{f.count}×</span>
                  <div className="col-span-2 mt-1 h-1  bg-track"><div className="h-full bg-accent-muted" style={{ width: `${(f.count / facMax) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel inner="p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg">Events</h2>
            <Link to="/events" className="text-[13px] text-accent hover:underline">All events</Link>
          </div>
          {data.events.length === 0 ? <p className="mt-3 text-secondary">No events running or planned.</p> : (
            <ul className="mt-4 space-y-3">
              {data.events.map((e) => (
                <li key={e.id}>
                  <Link to={`/events/${e.id}`} className="group block">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-primary group-hover:text-accent">{e.name}</span>
                      <span className="ml-auto">{e.state === "running" ? <Tag tone="scan">running</Tag> : <Tag>upcoming</Tag>}</span>
                    </div>
                    <p className="text-[13px] text-secondary">
                      {e.kind === "bounty" ? (e.mode === "multiplier" ? `×${e.value} on bounties` : `${int(e.value)} cr flat bounties`) : "Delivery event"}, until {day(e.ends_at)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function SeriesTip({ active, payload }: { active?: boolean; payload?: { payload: Dash["series"][number] }[] }) {
  if (!active || !payload?.length) return null;
  const s = payload[0].payload;
  return (
    <div className="border border-strong bg-popover px-3 py-2 text-[13px] shadow-xl">
      <div className="font-heading text-[15px] font-bold uppercase text-primary">{monthLabel(s.month)}</div>
      <div className="num text-accent">{int(s.approved)} cr approved</div>
      {s.pending > 0 && <div className="num text-secondary">{int(s.pending)} cr pending</div>}
      <div className="text-secondary">{s.count} shares</div>
    </div>
  );
}
