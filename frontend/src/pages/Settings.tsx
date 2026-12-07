import { Checkbox } from "@base-ui/react/checkbox";
import { Switch } from "@astryxdesign/core/Switch";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, Empty, ErrorNote, Field, Loading, PageHeader, Panel } from "../components/ui";
import { api, useApi, useSession } from "../lib/api";

type Resp = {
  roles: { id: string; name: string; color: number; deleted?: boolean }[];
  granted: Record<string, string[]>;
  permissions: Record<string, string>;
  general: { credit_limit: number; gc_comment: string; announce_channel_id: string; announce_events: boolean };
  error: string | null;
};

const SHORT: Record<string, string> = {
  approve_bounties: "Approve bounties", mark_paid: "Mark paid", verify_ships: "Verify ships",
  manage_events: "Manage events", manage_tables: "Edit payout rules", manage_roles: "Settings",
};

export default function SettingsPage() {
  const can = useSession((s) => s.can)("manage_roles");
  const { data, setData, error } = useApi<Resp>(can ? "/api/settings" : null);
  const [granted, setGranted] = useState<Record<string, string[]>>({});
  const [general, setGeneral] = useState<Resp["general"] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) { setGranted(data.granted); setGeneral(data.general); }
  }, [data]);

  if (!can) return <Empty title="Settings are for officers">Your Discord roles don't include the settings permission.</Empty>;
  if (error) return <ErrorNote message={error.message} />;
  if (!data || !general) return <Loading />;

  const perms = Object.keys(data.permissions);
  const toggle = (role: string, perm: string, on: boolean) =>
    setGranted((g) => ({ ...g, [role]: on ? [...(g[role] ?? []), perm] : (g[role] ?? []).filter((p) => p !== perm) }));
  const rolesDirty = JSON.stringify(normalise(granted)) !== JSON.stringify(normalise(data.granted));

  const saveRoles = async () => {
    setBusy(true);
    try {
      setData(await api.post<Resp>("/api/settings/roles", { granted }));
      toast.success("Permissions saved", { description: "Members get them the next time they make a change or log in." });
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setBusy(false); }
  };
  const saveGeneral = async () => {
    setBusy(true);
    try {
      setData(await api.post<Resp>("/api/settings/general", general));
      toast.success("Settings saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Settings" sub="Everyone on the Discord server can log in and see statistics. Choose what each role may change." />
      {data.error && <div className="mb-4"><ErrorNote message={data.error} /></div>}

      <Panel inner="p-0">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[760px] text-[14px]">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="eyebrow px-5 py-3 font-medium text-secondary">Discord role</th>
                {perms.map((p) => <th key={p} title={data.permissions[p]} className="px-2 py-3 text-center text-[13px] font-medium text-secondary">{SHORT[p] ?? p}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.roles.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0 hover:bg-tint-hover">
                  <td className="px-5 py-2.5">
                    <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: r.color ? `#${r.color.toString(16).padStart(6, "0")}` : "#6f6c69" }} />
                    <span className={r.deleted ? "text-secondary" : "text-primary"}>{r.name}</span>
                  </td>
                  {perms.map((p) => (
                    <td key={p} className="px-2 py-2.5 text-center">
                      <Checkbox.Root checked={(granted[r.id] ?? []).includes(p)} onCheckedChange={(on) => toggle(r.id, p, on)}
                        aria-label={`${r.name}: ${data.permissions[p]}`}
                        className="press inline-grid h-5 w-5 place-items-center border border-strong bg-body align-middle data-[checked]:border-accent data-[checked]:bg-accent-bg">
                        <Checkbox.Indicator className="text-on-accent"><Check size={14} strokeWidth={3} /></Checkbox.Indicator>
                      </Checkbox.Root>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
          <p className="text-[13px] text-secondary">The owner set in .env always has every permission.</p>
          <Button intent="primary" disabled={!rolesDirty || busy} onClick={saveRoles}>Save permissions</Button>
        </div>
      </Panel>

      <h2 className="mb-3 mt-10 text-lg">Payouts and announcements</h2>
      <Panel inner="p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Credit limit per in-game transfer" hint="Larger payouts are split into several /gc lines.">
            <input className="field num" inputMode="numeric" value={String(general.credit_limit)}
              onChange={(e) => setGeneral({ ...general, credit_limit: Number(e.target.value.replace(/[^\d]/g, "")) || 0 })} />
          </Field>
          <Field label="Text after the amount in /gc lines">
            <input className="field" value={general.gc_comment} onChange={(e) => setGeneral({ ...general, gc_comment: e.target.value })} />
          </Field>
          <Field label="Announcement channel ID" hint="Right-click the channel in Discord, then Copy Channel ID.">
            <input className="field num" value={general.announce_channel_id} onChange={(e) => setGeneral({ ...general, announce_channel_id: e.target.value })} placeholder="Empty: the bot never posts" />
          </Field>
          <div className="self-end pb-2"><Switch label="Bot posts once in that channel when an event starts" value={general.announce_events} onChange={(on) => setGeneral({ ...general, announce_events: on })} /></div>
        </div>
        <div className="mt-5 flex justify-end"><Button intent="primary" disabled={busy} onClick={saveGeneral}>Save settings</Button></div>
      </Panel>
    </>
  );
}

function normalise(g: Record<string, string[]>) {
  return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, [...v].sort()]).filter(([, v]) => v.length).sort());
}
