import { Command } from "cmdk";
import { Banknote, Crosshair, LayoutGrid, Radar, Rocket, Settings, SlidersHorizontal, User } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { api, useSession } from "../lib/api";

type Results = {
  kills: { code: string; victim: string; faction: string; class: string }[];
  pilots: { name: string; count: number }[];
  ships: { id: number; name: string; verified: boolean }[];
  events: { id: number; name: string; kind: string }[];
};
const EMPTY: Results = { kills: [], pilots: [], ships: [], events: [] };

export function CommandMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const can = useSession((s) => s.can);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Results>(EMPTY);

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  useEffect(() => {
    if (q.trim().length < 2) return setRes(EMPTY);
    const t = setTimeout(() => {
      api.get<Results>(`/api/search?q=${encodeURIComponent(q)}`).then(setRes).catch(() => setRes(EMPTY));
    }, 140);
    return () => clearTimeout(t);
  }, [q]);

  const go = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };

  const item = "flex cursor-default items-center gap-3 px-4 py-2.5 text-secondary [&_svg]:text-secondary";

  return (
    <Command.Dialog open={open} onOpenChange={onOpenChange} label="Command menu" shouldFilter={false}>
      <div className="overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
        <div>
          <Command.Input value={q} onValueChange={setQ} placeholder="Kill code, victim, pilot, ship or page…"
            className="w-full border-b border-border bg-transparent px-4 py-4 text-[18px] font-medium text-primary outline-none placeholder:text-secondary" />
          <Command.List className="thin-scroll max-h-[55vh] overflow-y-auto py-2">
            <Command.Empty className="px-4 py-6 text-center text-secondary">Nothing matches “{q}”.</Command.Empty>

            {res.kills.length > 0 && (
              <Command.Group heading="Kills">
                {res.kills.map((k) => (
                  <Command.Item key={k.code} value={`kill-${k.code}`} className={item} onSelect={() => go(`/bounties?kill=${k.code}`)}>
                    <Crosshair size={16} /><span className="font-mono text-[13px] text-accent">{k.code}</span>
                    <span className="text-primary">{k.victim}</span><span className="ml-auto text-[13px]">{k.faction}, {k.class}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            {res.pilots.length > 0 && (
              <Command.Group heading="Pilots">
                {res.pilots.map((p) => (
                  <Command.Item key={p.name} value={`pilot-${p.name}`} className={item} onSelect={() => go(`/bounties?pilot=${encodeURIComponent(p.name)}`)}>
                    <User size={16} /><span className="text-primary">{p.name}</span><span className="ml-auto text-[13px]">{p.count} shares</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            {res.ships.length > 0 && (
              <Command.Group heading="Ships">
                {res.ships.map((s) => (
                  <Command.Item key={s.id} value={`ship-${s.id}`} className={item} onSelect={() => go(`/ships?show=all&ship=${s.id}`)}>
                    <Rocket size={16} /><span className="text-primary">{s.name}</span>
                    <span className="ml-auto text-[13px]">{s.verified ? "verified" : "not verified"}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            {res.events.length > 0 && (
              <Command.Group heading="Events">
                {res.events.map((e) => (
                  <Command.Item key={e.id} value={`event-${e.id}`} className={item} onSelect={() => go(`/events/${e.id}`)}>
                    <Radar size={16} /><span className="text-primary">{e.name}</span>
                    <span className="ml-auto text-[13px]">{e.kind === "bounty" ? "exceptional bounty" : "delivery"}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {q.trim().length < 2 && (
              <Command.Group heading="Go to">
                <Command.Item className={item} onSelect={() => go("/")}><LayoutGrid size={16} />Overview</Command.Item>
                <Command.Item className={item} onSelect={() => go("/bounties?status=pending")}><Crosshair size={16} />Bounties waiting for approval</Command.Item>
                <Command.Item className={item} onSelect={() => go("/payouts")}><Banknote size={16} />This month's payouts</Command.Item>
                <Command.Item className={item} onSelect={() => go("/events")}><Radar size={16} />Events</Command.Item>
                <Command.Item className={item} onSelect={() => go("/ships")}><Rocket size={16} />Ships to verify</Command.Item>
                <Command.Item className={item} onSelect={() => go("/tables")}><SlidersHorizontal size={16} />Payout rules and calculator</Command.Item>
                {can("manage_roles") && <Command.Item className={item} onSelect={() => go("/settings")}><Settings size={16} />Settings</Command.Item>}
              </Command.Group>
            )}
          </Command.List>
        </div>
      </div>
    </Command.Dialog>
  );
}
