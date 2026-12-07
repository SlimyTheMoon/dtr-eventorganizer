import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button as AButton } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Dialog as ADialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import NumberFlow from "@number-flow/react";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Children, isValidElement, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { currentMonth, monthLabel, shiftMonth } from "../lib/format";
import type { Attachment } from "../lib/types";

/* ---------- panel ---------- */

/** A bordered Astryx Card. `accent` marks the key panel (credit / scan) or a problem (hostile). */
export function Panel({ children, className, inner, accent, style }: {
  children: ReactNode; className?: string; inner?: string; accent?: "scan" | "credit" | "hostile"; style?: CSSProperties;
}) {
  const accentStyle: CSSProperties | undefined = accent === "hostile" ? { borderColor: "var(--color-border-error)" }
    : accent === "scan" || accent === "credit" ? { borderColor: "var(--color-border-emphasized)" } : undefined;
  return (
    <Card padding={0} elevation={accent === "credit" ? "low" : "none"} className={className} style={{ ...accentStyle, ...style }}>
      <div className={inner ?? "p-5"}>{children}</div>
    </Card>
  );
}

/* ---------- buttons ---------- */

type Intent = "primary" | "credit" | "ok" | "danger" | "ghost" | "outline";
const VARIANT = { primary: "primary", credit: "primary", ok: "primary", danger: "destructive", ghost: "ghost", outline: "secondary" } as const;

/** Splits `<Icon />Label text` children into the icon and label an Astryx Button wants. */
function split(children: ReactNode): { icon?: ReactNode; label: string } {
  let icon: ReactNode;
  let label = "";
  Children.forEach(children, (c) => {
    if (typeof c === "string" || typeof c === "number") label += c;
    else if (isValidElement(c) && icon === undefined) icon = c;
  });
  return { icon, label: label.trim() };
}

export function Button({ intent = "outline", size = "md", children, disabled, onClick, className, style, type, href, title, ...rest }: {
  intent?: Intent; size?: "sm" | "md" | "icon"; children?: ReactNode; disabled?: boolean; className?: string; style?: CSSProperties;
  onClick?: () => void; type?: "button" | "submit"; href?: string; title?: string; "aria-label"?: string;
}) {
  const { icon, label } = split(children);
  const isIconOnly = size === "icon" || !label;
  return (
    <AButton label={label || rest["aria-label"] || title || "Button"} variant={VARIANT[intent]} size={size === "sm" || size === "icon" ? "sm" : "md"}
      icon={icon} isIconOnly={isIconOnly} isDisabled={disabled} onClick={onClick} className={className} style={style} type={type} href={href} />
  );
}

/* ---------- small pieces ---------- */

const TONE = { pending: "neutral", approved: "success", rejected: "error", scan: "info", muted: "neutral", flag: "warning" } as const;

export function Tag({ tone = "muted", children, title }: { tone?: keyof typeof TONE; children: ReactNode; title?: string }) {
  return <span title={title}><Badge variant={TONE[tone]} label={children} /></span>;
}

export function Credits({ value, className, animated = true }: { value: number; className?: string; animated?: boolean }) {
  return (
    <span className={clsx("num whitespace-nowrap text-primary", className)}>
      {animated ? <NumberFlow value={Math.round(value)} locales="en-US" /> : Math.round(value).toLocaleString("en-US")}
      <span className="ml-[0.25em] text-[0.5em] font-medium text-secondary">cr</span>
    </span>
  );
}

export function PageHeader({ title, children, sub }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <Heading level={1}>{title}</Heading>
        {sub && <div className="mt-1 text-secondary">{sub}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function MonthSwitcher({ month }: { month: string }) {
  const [params, setParams] = useSearchParams();
  const go = (m: string) => {
    const next = new URLSearchParams(params);
    next.set("month", m);
    next.delete("kill");
    setParams(next);
  };
  const isCurrent = month >= currentMonth();
  return (
    <div className="flex items-center gap-1">
      <AButton label="Previous month" variant="ghost" isIconOnly icon={<ChevronLeft size={18} />} onClick={() => go(shiftMonth(month, -1))} />
      <Text weight="semibold" display="block" justify="center" className="min-w-[8.5rem] text-center">{monthLabel(month)}</Text>
      <AButton label="Next month" variant="ghost" isIconOnly icon={<ChevronRight size={18} />} isDisabled={isCurrent} onClick={() => go(shiftMonth(month, 1))} />
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = "md" }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; size?: "sm" | "md";
}) {
  return (
    <SegmentedControl label="Filter" value={value} onChange={(v) => onChange(v as T)} size={size}>
      {options.map((o) => <SegmentedControlItem key={o.value} value={o.value} label={o.label} />)}
    </SegmentedControl>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border">
      <EmptyState title={title} description={undefined} />
      {children && <div className="mx-auto -mt-4 max-w-md px-6 pb-10 text-center text-secondary">{children}</div>}
    </div>
  );
}

export function Loading() {
  return <ProgressBar label="Loading" isLabelHidden isIndeterminate />;
}

export function ErrorNote({ message }: { message: string }) {
  return <Banner status="error" title={message} collapsible={false} />;
}

export function Notice({ children, to }: { children: ReactNode; to?: string }) {
  const inner = <>{children}{to && <ChevronRight size={16} className="ml-auto shrink-0" />}</>;
  const cls = "mb-6 flex items-center gap-3 rounded-lg border border-border border-l-2 border-l-accent bg-card px-4 py-3 text-primary";
  return to ? <Link to={to} className={clsx(cls, "transition-colors hover:bg-surface")}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

export function Thumbs({ items, size = 56 }: { items: Attachment[]; size?: number }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((a) => (
        <a key={a.id} href={a.url} target="_blank" rel="noopener" title={a.kind === "id_proof" ? "ID screenshot" : "Kill screenshot"}
          className="press block overflow-hidden rounded-md border border-border hover:border-strong">
          <img src={a.url} alt={a.kind === "id_proof" ? "ID screenshot" : "Kill screenshot"} loading="lazy"
            style={{ height: size, width: size * 1.6 }} className="object-cover" />
        </a>
      ))}
    </div>
  );
}

/** Kill shares: this pilot's share bright, teammates' shares dim, the rest empty. */
export function ShareBar({ mine, total }: { mine: number; total: number }) {
  return (
    <div className="flex h-1 w-full overflow-hidden rounded-full bg-track" title={`${mine}% of ${total}% logged`}>
      <div className="bg-accent-bg" style={{ width: `${mine}%` }} />
      <div className="bg-accent-bg opacity-30" style={{ width: `${Math.max(total - mine, 0)}%` }} />
    </div>
  );
}

/* ---------- dialog ---------- */

export function Dialog({ open, onOpenChange, title, description, children, wide }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; description?: ReactNode; children: ReactNode; wide?: boolean;
}) {
  return (
    <ADialog isOpen={open} onOpenChange={onOpenChange} width={wide ? 720 : 520} maxHeight="88dvh" purpose="form" padding={0}>
      <DialogHeader title={title} subtitle={description} onOpenChange={onOpenChange} hasDivider />
      <div className="px-6 py-5">{children}</div>
    </ADialog>
  );
}

/* ---------- select ---------- */

export function SelectField<T extends string | number>({ value, onChange, options, placeholder = "Choose…", className, label = "Select" }: {
  value: T | null; onChange: (v: T) => void; options: { value: T; label: string }[]; placeholder?: string; className?: string; label?: string;
}) {
  return (
    <div className={className}>
      <Selector label={label} isLabelHidden placeholder={placeholder} value={value === null ? undefined : String(value)}
        options={options.map((o) => ({ value: String(o.value), label: o.label }))}
        onChange={(v) => { const o = options.find((x) => String(x.value) === v); if (o) onChange(o.value); }} />
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-secondary">{hint}</span>}
    </label>
  );
}

