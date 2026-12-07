import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { EventForm } from "../components/EventForm";
import { Button, Empty, ErrorNote, Loading, PageHeader, Panel, Tag } from "../components/ui";
import { useApi, useSession } from "../lib/api";
import { day, int, relative, when } from "../lib/format";
import type { EventT } from "../lib/types";

export default function Events() {
  const { data, error } = useApi<{ rows: EventT[] }>("/api/events");
  const can = useSession((s) => s.can)("manage_events");
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  if (error) return <ErrorNote message={error.message} />;
  if (!data) return <Loading />;
  const groups = [
    { key: "running", title: "Running now", rows: data.rows.filter((e) => e.state === "running") },
    { key: "upcoming", title: "Coming up", rows: data.rows.filter((e) => e.state === "upcoming").reverse() },
    { key: "ended", title: "Ended", rows: data.rows.filter((e) => e.state === "ended") },
  ];

  return (
    <>
      <PageHeader title="Events" sub="Exceptional bounties boost payouts while they run. Delivery events collect /delivery logs.">
        {can && <Button intent="primary" onClick={() => setCreating(true)}><Plus size={16} />New event</Button>}
      </PageHeader>

      {data.rows.length === 0 ? (
        <Empty title="No events yet">{can ? "Create one to boost bounties for a week or to count deliveries for an operation." : "Officers create events here."}</Empty>
      ) : groups.filter((g) => g.rows.length).map((g) => (
        <section key={g.key} className="mb-8">
          <h2 className="mb-3 text-lg">{g.title}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {g.rows.map((e) => (
              <Link key={e.id} to={`/events/${e.id}`} className="group block">
                <Panel accent={e.state === "running" ? "scan" : undefined} inner="p-5 transition-colors group-hover:bg-accent-bg/[0.03]">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-heading text-[22px] font-bold text-primary group-hover:text-accent">{e.name}</div>
                      <div className="text-[13px] text-secondary">{e.kind === "bounty" ? "Exceptional bounty" : "Delivery event"}</div>
                    </div>
                    <div className="ml-auto shrink-0">
                      {e.kind === "bounty"
                        ? <span className="num text-2xl text-accent">{e.mode === "multiplier" ? `×${e.value}` : `${int(e.value)} cr`}</span>
                        : <span className="text-[13px] text-secondary">{e.commodities.length ? e.commodities.join(", ") : "any cargo"}</span>}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-secondary">
                    {e.state === "running" && <Tag tone="scan">ends {relative(e.ends_at)}</Tag>}
                    {e.state === "upcoming" && <Tag>starts {relative(e.starts_at)}</Tag>}
                    <span>{when(e.starts_at)} to {e.state === "ended" ? day(e.ends_at) : when(e.ends_at)}</span>
                  </div>
                </Panel>
              </Link>
            ))}
          </div>
        </section>
      ))}

      {creating && <EventForm event={null} open onClose={() => setCreating(false)} onSaved={(e) => navigate(`/events/${e.id}`)} />}
    </>
  );
}
