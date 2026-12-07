import { clsx } from "clsx";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { Button, Empty, ErrorNote, Loading, PageHeader, Panel, Segmented, SelectField, Tag, Thumbs } from "../components/ui";
import { api, useApi, useSession } from "../lib/api";
import { day } from "../lib/format";
import type { Attachment } from "../lib/types";

type Ship = {
  id: number; name: string; owner_name: string; created_at: string; affiliation_id: number | null; affiliation: string | null;
  verified: boolean; verified_by: string | null; verified_at: string | null; id_proofs: Attachment[];
  ids_used: { affiliation: string; count: number }[];
};
type Resp = { rows: Ship[]; unverified: number; affiliations: { id: number; short: string; label: string }[] };

export default function Ships() {
  const [params, setParams] = useSearchParams();
  const show = params.get("show") === "all" ? "all" : "unverified";
  const focus = Number(params.get("ship")) || null;
  const { data, setData, error } = useApi<Resp>(`/api/ships?show=${show}`);
  const can = useSession((s) => s.can)("verify_ships");

  useEffect(() => {
    if (focus && data) document.getElementById(`ship-${focus}`)?.scrollIntoView({ block: "center" });
  }, [focus, data]);

  if (error) return <ErrorNote message={error.message} />;
  if (!data) return <Loading />;

  const replace = (s: Ship) => setData({
    ...data,
    unverified: data.unverified + (s.verified ? -1 : 1),
    rows: show === "unverified" && s.verified ? data.rows.filter((x) => x.id !== s.id) : data.rows.map((x) => (x.id === s.id ? s : x)),
  });

  return (
    <>
      <PageHeader title="Ships" sub="A ship's ID sets the 'Your ID' part of the payout. Check the ID screenshot, then verify.">
        <Segmented value={show} onChange={(v) => setParams(v === "all" ? { show: "all" } : {})}
          options={[{ value: "unverified", label: `To verify ${data.unverified}` }, { value: "all", label: "All ships" }]} />
      </PageHeader>
      {data.rows.length === 0 ? (
        <Empty title={show === "unverified" ? "Every ship is verified" : "No ships yet"}>
          Ships are added automatically the first time a pilot logs a bounty with them.
        </Empty>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {data.rows.map((s) => <ShipCard key={s.id} s={s} can={can} affs={data.affiliations} onChange={replace} focused={s.id === focus} />)}
        </div>
      )}
    </>
  );
}

function ShipCard({ s, can, affs, onChange, focused }: {
  s: Ship; can: boolean; affs: Resp["affiliations"]; onChange: (s: Ship) => void; focused: boolean;
}) {
  const [aff, setAff] = useState<number | null>(s.affiliation_id);
  const [busy, setBusy] = useState(false);
  const mixed = s.ids_used.length > 1;

  const run = async (action: "verify" | "unverify") => {
    setBusy(true);
    try {
      const updated = await api.post<Ship>(`/api/ships/${s.id}/verify`, { affiliation_id: aff, action });
      toast.success(action === "verify" ? `Verified ${s.name}` : `${s.name} is unverified again`,
        { description: action === "verify" ? `ID: ${updated.affiliation}` : undefined });
      onChange(updated);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id={`ship-${s.id}`}>
      <Panel accent={focused || !s.verified ? "scan" : undefined} inner="p-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0">
            <div className="truncate font-heading text-[22px] font-bold text-primary">{s.name}</div>
            <div className="text-[13px] text-secondary">{s.owner_name}, first seen {day(s.created_at)}</div>
          </div>
          <div className="ml-auto shrink-0">
            {s.verified ? <Tag tone="approved"><ShieldCheck size={13} />verified {s.affiliation}</Tag> : <Tag tone="pending">not verified</Tag>}
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <div className="text-[13px] text-secondary">IDs used in bounty logs</div>
            <div className={clsx("mt-1 flex flex-wrap gap-1.5", mixed && "text-warning")}>
              {s.ids_used.length === 0 ? <span className="text-secondary">none yet</span>
                : s.ids_used.map((u) => <Tag key={u.affiliation} tone={mixed ? "flag" : "muted"}>{u.affiliation} × {u.count}</Tag>)}
            </div>
            {mixed && <p className="mt-1.5 text-[13px] text-warning">This ship was logged with different IDs.</p>}
          </div>
          <div>
            <div className="mb-1 text-[13px] text-secondary">ID screenshot</div>
            {s.id_proofs.length ? <Thumbs items={s.id_proofs} size={48} /> : <span className="text-[13px] text-secondary">none sent</span>}
          </div>
        </div>

        {can && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {s.verified ? (
              <>
                <span className="text-[13px] text-secondary">by {s.verified_by}, {day(s.verified_at)}</span>
                <Button size="sm" intent="ghost" className="ml-auto" disabled={busy} onClick={() => run("unverify")}>Unverify</Button>
              </>
            ) : (
              <>
                <span className="text-[13px] text-secondary">ID on the ship</span>
                <SelectField className="w-48" value={aff} onChange={setAff} options={affs.map((a) => ({ value: a.id, label: a.label }))} />
                <Button size="sm" intent="ok" className="ml-auto h-10" disabled={busy || aff === null} onClick={() => run("verify")}>
                  <ShieldCheck size={15} />Verify
                </Button>
              </>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
