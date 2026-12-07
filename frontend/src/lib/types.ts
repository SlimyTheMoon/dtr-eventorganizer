export type Attachment = { id: number; kind: string; url: string; name: string };
export type Flag = { key: string; text: string };

export type Bounty = {
  id: number;
  status: "pending" | "approved" | "rejected";
  month: string;
  created_at: string;
  kill: { code: string; victim: string; faction: string; faction_label: string; class: string; shares_used: number; pilots: number };
  user_name: string;
  ship_name: string;
  payee: string;
  affiliation: string;
  damage_pct: number;
  values: { enemy: number; class: number; affiliation: number; mult: number };
  event: { name: string; mode: "multiplier" | "flat"; value: number } | null;
  formula: string;
  payout: number;
  final_payout: number;
  proof_text: string;
  flags: Flag[];
  attachments: Attachment[];
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string;
};

export type EventT = {
  id: number;
  name: string;
  kind: "bounty" | "delivery";
  starts_at: string;
  ends_at: string;
  starts_local: string;
  ends_local: string;
  state: "running" | "upcoming" | "ended";
  mode: "multiplier" | "flat" | null;
  value: number;
  commodities: string[];
  target_amount: number | null;
  proof_required: boolean;
  note: string;
  created_by: string;
};

export type TableRow = { id: number; label: string; short: string; value: number; sort: number; active: boolean };
export type Bracket = { id: number; min_pct: number; max_pct: number; mult: number };
export type Tables = { factions: TableRow[]; classes: TableRow[]; affiliations: TableRow[]; brackets: Bracket[] };
