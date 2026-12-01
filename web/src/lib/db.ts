import Database from "libsql";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export interface DbUser {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  country: string;
  phone: string;
  avatar_color: string;
  stellar_public_key: string;
  wallet_mode: "managed_testnet" | "freighter";
  encrypted_secret: string | null;
  created_at: string;
}

export interface DbFamily {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  created_at: string;
}

export interface DbFamilyMember {
  id: string;
  family_id: string;
  user_id: string | null;
  display_name: string;
  email: string;
  relationship: string;
  country: string;
  stellar_address: string | null;
  status: "active" | "invited";
  role: "admin" | "member";
  created_at: string;
}

const AVATAR_COLORS = [
  "#2F6B4F",
  "#C2703D",
  "#6B5B95",
  "#3D6E8F",
];

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.BOMAPAY_AUTH_SECRET ||
    "bomapay-testnet-mvp-local-encryption-secret-v1";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecret(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(":");
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error("Invalid encrypted wallet payload.");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function resolveDbPath(): string {
  const preferredDir = path.join(process.cwd(), "data");
  try {
    fs.mkdirSync(preferredDir, { recursive: true });
    const testPath = path.join(preferredDir, ".write-check");
    fs.writeFileSync(testPath, "ok");
    fs.unlinkSync(testPath);
    return path.join(preferredDir, "bomapay.db");
  } catch {
    return path.join("/tmp", "bomapay.db");
  }
}

declare global {
  var __bomapayDb: Database.Database | undefined;
}

export function getDb(): Database.Database {
  if (globalThis.__bomapayDb) {
    return globalThis.__bomapayDb;
  }

  const url = process.env.TURSO_DATABASE_URL;
  const db = new Database(url || resolveDbPath(), { authToken: process.env.TURSO_AUTH_TOKEN } as Database.Options);
  if (!url) db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'Kenya',
      phone TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#0F5132',
      stellar_public_key TEXT NOT NULL UNIQUE,
      wallet_mode TEXT NOT NULL DEFAULT 'managed_testnet',
      encrypted_secret TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      invite_code TEXT NOT NULL UNIQUE,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS family_members (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL,
      relationship TEXT NOT NULL DEFAULT 'Family Member',
      country TEXT NOT NULL DEFAULT 'Kenya',
      stellar_address TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      role TEXT NOT NULL DEFAULT 'member',
      created_at TEXT NOT NULL,
      UNIQUE(family_id, email)
    );

    CREATE TABLE IF NOT EXISTS pot_metadata (
      pot_id INTEGER PRIMARY KEY,
      family_id TEXT REFERENCES families(id) ON DELETE SET NULL,
      description TEXT NOT NULL DEFAULT '',
      recipient_label TEXT NOT NULL DEFAULT '',
      creator_label TEXT NOT NULL DEFAULT '',
      created_tx_hash TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS indexed_transactions (
      hash TEXT PRIMARY KEY,
      pot_id INTEGER,
      pot_title TEXT,
      action TEXT NOT NULL,
      actor TEXT NOT NULL,
      amount_stroops TEXT,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'confirmed',
      ledger INTEGER,
      timestamp TEXT NOT NULL
    );
  `);

  seedInitialData(db);
  globalThis.__bomapayDb = db;
  return db;
}

function seedInitialData(db: Database.Database): void {
  // 1. Seed verified Testnet evidence into pot_metadata & indexed_transactions
  const seedPath = path.join(process.cwd(), "data", "seed-evidence.json");
  if (fs.existsSync(seedPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(seedPath, "utf8")) as {
        potMetadata?: Record<
          string,
          {
            potId: number;
            description?: string;
            recipientLabel?: string;
            creatorLabel?: string;
            createdTxHash?: string;
            updatedAt?: string;
          }
        >;
        transactions?: {
          hash: string;
          potId?: number;
          potTitle?: string;
          action: string;
          actor: string;
          amountStroops?: string;
          note?: string;
          status: string;
          ledger?: number;
          timestamp: string;
        }[];
      };

      const insertMeta = db.prepare(`
        INSERT OR IGNORE INTO pot_metadata (pot_id, family_id, description, recipient_label, creator_label, created_tx_hash, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const meta of Object.values(parsed.potMetadata || {})) {
        insertMeta.run(
          meta.potId,
          null,
          meta.description || "",
          meta.recipientLabel || "",
          meta.creatorLabel || "",
          meta.createdTxHash || "",
          meta.updatedAt || new Date().toISOString()
        );
      }

      const insertTx = db.prepare(`
        INSERT OR IGNORE INTO indexed_transactions (hash, pot_id, pot_title, action, actor, amount_stroops, note, status, ledger, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const tx of parsed.transactions || []) {
        insertTx.run(
          tx.hash,
          tx.potId ?? null,
          tx.potTitle ?? null,
          tx.action,
          tx.actor,
          tx.amountStroops ?? null,
          tx.note ?? null,
          tx.status || "confirmed",
          tx.ledger ?? null,
          tx.timestamp
        );
      }
    } catch {
      // Ignore malformed seed file
    }
  }

  // 2. Seed initial demo family directory if no users exist yet
  const userCount = (
    db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }
  ).c;
  if (userCount === 0) {
    const now = new Date().toISOString();
    // Deterministic preview accounts corresponding to the verified Testnet evidence addresses
    const aliceId = "user-alice-demo";
    const onyinyeId = "user-onyinye-demo";
    const familyId = "family-njuguna-demo";

    // Verified Testnet public keys from scripts/verify-testnet-flows.mjs
    const alicePub = "GCZS3K43FR6J5W5ECHMKT5CZDFOKFWXNDHNXMBPEPYDPNPLAHZ4AMDS3";
    const onyinyePub = "GBPYTVNJCET2L62Z66GICQPVYDDZT7ESWA2VVUAKTZZ5AWSN67APSD2K";
    const landlordPub = "GBJVLGTAOFCSGMNGB2DDJ7ZCXSHDQCLP7D4OHLZAUMHY3H2NT72ZY7J4";

    const demoPassHash = hashPassword("Password123!");

    db.prepare(`
      INSERT OR IGNORE INTO users (id, full_name, email, password_hash, country, phone, avatar_color, stellar_public_key, wallet_mode, encrypted_secret, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      aliceId,
      "Alice Njuguna",
      "alice@bomapay.app",
      demoPassHash,
      "Kenya",
      "+254 712 000 101",
      "#2F6B4F",
      alicePub,
      "freighter",
      null,
      now
    );

    db.prepare(`
      INSERT OR IGNORE INTO users (id, full_name, email, password_hash, country, phone, avatar_color, stellar_public_key, wallet_mode, encrypted_secret, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      onyinyeId,
      "Onyinye Peace",
      "onyinye@bomapay.app",
      demoPassHash,
      "Nigeria",
      "+234 803 000 202",
      "#C2703D",
      onyinyePub,
      "freighter",
      null,
      now
    );

    db.prepare(`
      INSERT OR IGNORE INTO families (id, name, invite_code, created_by, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(familyId, "Njuguna & Peace Family", "BOMA-KENYA1", aliceId, now);

    const insertMember = db.prepare(`
      INSERT OR IGNORE INTO family_members (id, family_id, user_id, display_name, email, relationship, country, stellar_address, status, role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertMember.run(
      "mem-alice",
      familyId,
      aliceId,
      "Alice Njuguna",
      "alice@bomapay.app",
      "Organizer",
      "Kenya",
      alicePub,
      "active",
      "admin",
      now
    );
    insertMember.run(
      "mem-onyinye",
      familyId,
      onyinyeId,
      "Onyinye Peace",
      "onyinye@bomapay.app",
      "Sister",
      "Nigeria",
      onyinyePub,
      "active",
      "member",
      now
    );
    insertMember.run(
      "mem-landlord",
      familyId,
      null,
      "Mama Njeri (Steward)",
      "steward@bomapay.app",
      "Parent / Recipient",
      "Kenya",
      landlordPub,
      "active",
      "member",
      now
    );

    // Associate seeded Testnet pots with the seeded family circle
    db.prepare(
      "UPDATE pot_metadata SET family_id = ? WHERE family_id IS NULL"
    ).run(familyId);
  }
}

export function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `BOMA-${suffix}`;
}
