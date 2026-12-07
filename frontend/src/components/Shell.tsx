import { AppShell } from "@astryxdesign/core/AppShell";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { SideNav, SideNavHeading, SideNavItem } from "@astryxdesign/core/SideNav";
import { Banknote, Crosshair, LayoutGrid, LogOut, Radar, Rocket, Search, Settings, SlidersHorizontal } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router";
import { api, useApi, useSession } from "../lib/api";
import { CommandMenu } from "./CommandMenu";

type Badges = { pending: number; unverified: number };

export function Shell() {
  const { me, can, setMe } = useSession();
  const [cmdOpen, setCmdOpen] = useState(false);
  const location = useLocation();
  // Badge counts; refreshed on every navigation so they follow approvals.
  const badges = useApi<Badges>(`/api/badges?_=${location.key}`);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const logout = async () => {
    await api.post("/auth/logout");
    if (me) setMe({ ...me, user: null, perms: [], csrf: null });
  };

  const nav: { to: string; label: string; icon: ReactNode; badge?: number; show?: boolean }[] = [
    { to: "/", label: "Overview", icon: <LayoutGrid size={18} /> },
    { to: "/bounties", label: "Bounties", icon: <Crosshair size={18} />, badge: badges.data?.pending },
    { to: "/payouts", label: "Payouts", icon: <Banknote size={18} /> },
    { to: "/events", label: "Events", icon: <Radar size={18} /> },
    { to: "/ships", label: "Ships", icon: <Rocket size={18} />, badge: badges.data?.unverified },
    { to: "/tables", label: "Payout rules", icon: <SlidersHorizontal size={18} /> },
    { to: "/settings", label: "Settings", icon: <Settings size={18} />, show: can("manage_roles") },
  ];
  const isHere = (to: string) => (to === "/" ? location.pathname === "/" : location.pathname.startsWith(to));

  return (
    <AppShell height="fill" contentPadding={0}
      sideNav={
        <SideNav
          header={<SideNavHeading heading="Deterrence" superheading="Ravenna Nagash’s" subheading="Bounty office"
            icon={<img src="/serpent.png" alt="" className="h-8 w-auto" />} headingHref="/" />}
          topContent={
            <Button label="Search" variant="secondary" icon={<Search size={15} />} width="100%" onClick={() => setCmdOpen(true)}
              tooltip="Ctrl K" />
          }
          footer={
            <div className="flex items-center gap-3 px-3 py-2">
              <Avatar name={me?.user?.name ?? "?"} src={me?.user?.avatar ?? undefined} size="sm" />
              <div className="min-w-0 flex-1 truncate text-sm text-primary">{me?.user?.name}</div>
              <Button label="Log out" variant="ghost" size="sm" isIconOnly icon={<LogOut size={16} />} onClick={logout} />
            </div>
          }>
          {nav.filter((n) => n.show !== false).map((n) => (
            <SideNavItem key={n.to} label={n.label} href={n.to} icon={n.icon} isSelected={isHere(n.to)}
              endContent={n.badge ? <Badge variant="info" label={String(n.badge)} /> : undefined} />
          ))}
        </SideNav>
      }>
      <main className="mx-auto max-w-[1180px] px-4 pb-16 pt-6 md:px-10 md:pt-10">
        <Outlet />
      </main>
      <CommandMenu open={cmdOpen} onOpenChange={setCmdOpen} />
    </AppShell>
  );
}

/** The Deterrence serpent and wordmark. */
export function Brand({ large = false }: { large?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/serpent.png" alt="" className={large ? "h-14 w-auto" : "h-10 w-auto"} />
      <div className="leading-tight">
        <div className="text-[12px] text-secondary">Ravenna Nagash’s</div>
        <div className={large ? "text-[26px] font-bold text-primary" : "text-[20px] font-bold text-primary"}>Deterrence</div>
        <div className="text-[12px] text-secondary">Bounty office</div>
      </div>
    </div>
  );
}
