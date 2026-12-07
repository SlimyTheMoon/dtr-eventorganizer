import { Switch } from "@astryxdesign/core/Switch";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../lib/api";
import type { EventT } from "../lib/types";
import { Button, Dialog, Field, Segmented } from "./ui";

export function EventForm({ event, open, onClose, onSaved }: {
  event: EventT | null; open: boolean; onClose: () => void; onSaved: (e: EventT) => void;
}) {
  const [kind, setKind] = useState<EventT["kind"]>(event?.kind ?? "bounty");
  const [name, setName] = useState(event?.name ?? "");
  const [starts, setStarts] = useState(event?.starts_local ?? "");
  const [ends, setEnds] = useState(event?.ends_local ?? "");
  const [mode, setMode] = useState<"multiplier" | "flat">(event?.mode ?? "multiplier");
  const [value, setValue] = useState(event?.value ? String(event.value) : "");
  const [commodities, setCommodities] = useState((event?.commodities ?? []).join("\n"));
  const [target, setTarget] = useState(event?.target_amount ? String(event.target_amount) : "");
  const [proof, setProof] = useState(event?.proof_required ?? false);
  const [note, setNote] = useState(event?.note ?? "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const saved = await api.post<EventT>("/api/events", {
        id: event?.id ?? null, name, kind, starts, ends,
        mode: kind === "bounty" ? mode : null,
        value: Number(value) || 0,
        commodities: commodities.split("\n").map((c) => c.trim()).filter(Boolean),
        target_amount: target ? Number(target.replace(/[^\d]/g, "")) : null,
        proof_required: proof, note,
      });
      toast.success(event ? "Event saved" : "Event created", { description: saved.name });
      onSaved(saved);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={event ? `Edit ${event.name}` : "New event"}
      description="Times are Berlin time. Exceptional bounties apply to every kill logged while the event runs.">
      <div className="space-y-4">
        <Segmented value={kind} onChange={setKind} options={[{ value: "bounty", label: "Exceptional bounty" }, { value: "delivery", label: "Delivery event" }]} />
        <Field label="Name"><input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "bounty" ? "Harvest Moon raid week" : "Cardamine run to Freeport 7"} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts"><input type="datetime-local" className="field" value={starts} onChange={(e) => setStarts(e.target.value)} /></Field>
          <Field label="Ends"><input type="datetime-local" className="field" value={ends} onChange={(e) => setEnds(e.target.value)} /></Field>
        </div>

        {kind === "bounty" ? (
          <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
            <div>
              <span className="label">Bounty boost</span>
              <Segmented value={mode} onChange={setMode} options={[{ value: "multiplier", label: "× multiplier" }, { value: "flat", label: "Flat amount" }]} />
            </div>
            <Field label={mode === "multiplier" ? "Multiply the normal payout by" : "Credits per kill, before damage share"}>
              <input className="field num" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={mode === "multiplier" ? "5" : "500000"} />
            </Field>
          </div>
        ) : (
          <>
            <Field label="Commodities that count" hint="One per line. Leave empty to count anything.">
              <textarea className="field min-h-24" value={commodities} onChange={(e) => setCommodities(e.target.value)} placeholder={"Cardamine\nBoron"} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
              <Field label="Target amount (optional)"><input className="field num" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="50000" /></Field>
              <div className="flex h-10 items-center"><Switch label="Screenshot required" value={proof} onChange={setProof} /></div>
            </div>
          </>
        )}

        <Field label="Note for pilots (optional)"><textarea className="field min-h-20" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button intent="ghost" onClick={onClose}>Cancel</Button>
          <Button intent="primary" disabled={busy} onClick={save}>{event ? "Save event" : "Create event"}</Button>
        </div>
      </div>
    </Dialog>
  );
}
