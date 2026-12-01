import { getDb } from "./db";

export type TxActionType =
  | "create_pot"
  | "contribute"
  | "release"
  | "cancel"
  | "refund"
  | "faucet";

export interface PotMetadata {
  potId: number;
  familyId?: string | null;
  familyName?: string | null;
  description?: string;
  recipientLabel?: string;
  creatorLabel?: string;
  createdTxHash?: string;
  updatedAt: string;
}

export interface IndexedTransaction {
  hash: string;
  potId?: number;
  potTitle?: string;
  action: TxActionType;
  actor: string;
  actorName?: string;
  amountStroops?: string;
  note?: string;
  status: "confirmed" | "failed" | "pending";
  ledger?: number;
  timestamp: string;
}

export interface ResolvedIdentity {
  name: string;
  country?: string;
  relationship?: string;
  avatarColor?: string;
}

/**
 * Resolves Stellar public keys to real registered user / family member names.
 */
export function buildAddressDirectory(): Record<string, ResolvedIdentity> {
  const db = getDb();
  const map: Record<string, ResolvedIdentity> = {};

  const members = db
    .prepare(
      `SELECT display_name, country, relationship, stellar_address
       FROM family_members
       WHERE stellar_address IS NOT NULL AND stellar_address != ''`
    )
    .all() as {
    display_name: string;
    country: string;
    relationship: string;
    stellar_address: string;
  }[];

  for (const m of members) {
    map[m.stellar_address] = {
      name: m.display_name,
      country: m.country,
      relationship: m.relationship,
    };
  }

  const users = db
    .prepare(
      `SELECT full_name, country, avatar_color, stellar_public_key FROM users`
    )
    .all() as {
    full_name: string;
    country: string;
    avatar_color: string;
    stellar_public_key: string;
  }[];

  for (const u of users) {
    map[u.stellar_public_key] = {
      name: u.full_name,
      country: u.country,
      relationship: map[u.stellar_public_key]?.relationship,
      avatarColor: u.avatar_color,
    };
  }

  return map;
}

export function getPotMetadata(potId: number): PotMetadata | undefined {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT pm.*, f.name as family_name
       FROM pot_metadata pm
       LEFT JOIN families f ON f.id = pm.family_id
       WHERE pm.pot_id = ?`
    )
    .get(potId) as
    | {
        pot_id: number;
        family_id: string | null;
        family_name: string | null;
        description: string;
        recipient_label: string;
        creator_label: string;
        created_tx_hash: string;
        updated_at: string;
      }
    | undefined;

  if (!row) return undefined;
  return {
    potId: row.pot_id,
    familyId: row.family_id,
    familyName: row.family_name,
    description: row.description,
    recipientLabel: row.recipient_label,
    creatorLabel: row.creator_label,
    createdTxHash: row.created_tx_hash,
    updatedAt: row.updated_at,
  };
}

export function getAllPotMetadata(): Record<string, PotMetadata> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT pm.*, f.name as family_name
       FROM pot_metadata pm
       LEFT JOIN families f ON f.id = pm.family_id`
    )
    .all() as {
    pot_id: number;
    family_id: string | null;
    family_name: string | null;
    description: string;
    recipient_label: string;
    creator_label: string;
    created_tx_hash: string;
    updated_at: string;
  }[];

  const out: Record<string, PotMetadata> = {};
  for (const row of rows) {
    out[String(row.pot_id)] = {
      potId: row.pot_id,
      familyId: row.family_id,
      familyName: row.family_name,
      description: row.description,
      recipientLabel: row.recipient_label,
      creatorLabel: row.creator_label,
      createdTxHash: row.created_tx_hash,
      updatedAt: row.updated_at,
    };
  }
  return out;
}

export function upsertPotMetadata(
  potId: number,
  patch: Omit<PotMetadata, "potId" | "updatedAt" | "familyName">
): PotMetadata {
  const db = getDb();
  const existing = getPotMetadata(potId);
  const now = new Date().toISOString();

  const familyId = patch.familyId !== undefined ? patch.familyId : existing?.familyId ?? null;
  const description = patch.description ?? existing?.description ?? "";
  const recipientLabel = patch.recipientLabel ?? existing?.recipientLabel ?? "";
  const creatorLabel = patch.creatorLabel ?? existing?.creatorLabel ?? "";
  const createdTxHash = patch.createdTxHash ?? existing?.createdTxHash ?? "";

  db.prepare(
    `INSERT INTO pot_metadata (pot_id, family_id, description, recipient_label, creator_label, created_tx_hash, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(pot_id) DO UPDATE SET
       family_id = excluded.family_id,
       description = excluded.description,
       recipient_label = excluded.recipient_label,
       creator_label = excluded.creator_label,
       created_tx_hash = excluded.created_tx_hash,
       updated_at = excluded.updated_at`
  ).run(potId, familyId, description, recipientLabel, creatorLabel, createdTxHash, now);

  return getPotMetadata(potId)!;
}

export function listIndexedTransactions(potId?: number): IndexedTransaction[] {
  const db = getDb();
  const dir = buildAddressDirectory();
  const rows = (
    typeof potId === "number"
      ? db
          .prepare(
            'SELECT *, action AS "action" FROM indexed_transactions WHERE pot_id = ? ORDER BY timestamp DESC'
          )
          .all(potId)
      : db
          .prepare('SELECT *, action AS "action" FROM indexed_transactions ORDER BY timestamp DESC')
          .all()
  ) as {
    hash: string;
    pot_id: number | null;
    pot_title: string | null;
    action: TxActionType;
    actor: string;
    amount_stroops: string | null;
    note: string | null;
    status: "confirmed" | "failed" | "pending";
    ledger: number | null;
    timestamp: string;
  }[];

  return rows.map((r) => ({
    hash: r.hash,
    potId: r.pot_id ?? undefined,
    potTitle: r.pot_title ?? undefined,
    action: r.action,
    actor: r.actor,
    actorName: dir[r.actor]?.name,
    amountStroops: r.amount_stroops ?? undefined,
    note: r.note ?? undefined,
    status: r.status,
    ledger: r.ledger ?? undefined,
    timestamp: r.timestamp,
  }));
}

export function recordTransaction(
  entry: IndexedTransaction
): IndexedTransaction {
  const db = getDb();
  db.prepare(
    `INSERT INTO indexed_transactions (hash, pot_id, pot_title, action, actor, amount_stroops, note, status, ledger, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(hash) DO UPDATE SET
       status = excluded.status,
       ledger = COALESCE(excluded.ledger, indexed_transactions.ledger)`
  ).run(
    entry.hash,
    entry.potId ?? null,
    entry.potTitle ?? null,
    entry.action,
    entry.actor,
    entry.amountStroops ?? null,
    entry.note ?? null,
    entry.status,
    entry.ledger ?? null,
    entry.timestamp
  );
  return entry;
}
