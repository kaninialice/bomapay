import crypto from "node:crypto";
import { cookies } from "next/headers";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "./config";
import {
  decryptSecret,
  encryptSecret,
  getDb,
  type DbUser,
} from "./db";
import { buildFaucetArgs, prepareContractTx, submitSignedTx } from "./stellar";
import { STROOPS_PER_USDC } from "./format";

export const SESSION_COOKIE_NAME = "bomapay_session";
const SESSION_TTL_DAYS = 30;

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  country: string;
  phone: string;
  avatarColor: string;
  stellarPublicKey: string;
  walletMode: "managed_testnet" | "freighter";
  hasManagedWallet: boolean;
  createdAt: string;
}

export function toPublicUser(row: DbUser): PublicUser {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    country: row.country,
    phone: row.phone,
    avatarColor: row.avatar_color,
    stellarPublicKey: row.stellar_public_key,
    walletMode: row.wallet_mode,
    hasManagedWallet: Boolean(row.encrypted_secret),
    createdAt: row.created_at,
  };
}

export async function createSession(userId: string): Promise<string> {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  db.prepare(
    "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).run(token, userId, expiresAt, now.toISOString());

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
  });

  return token;
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const db = getDb();
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  }
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUserRow(): Promise<DbUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ?`
    )
    .get(token, new Date().toISOString()) as DbUser | undefined;

  return row || null;
}

export async function getSessionUser(): Promise<PublicUser | null> {
  const row = await getSessionUserRow();
  return row ? toPublicUser(row) : null;
}

/**
 * Generates a real Stellar Testnet keypair, funds it via Friendbot, and mints 500 Testnet USDC.
 */
export async function provisionTestnetWallet(initialUsdc = 500): Promise<{
  publicKey: string;
  encryptedSecret: string;
  faucetTxHash?: string;
}> {
  const kp = Keypair.random();
  const publicKey = kp.publicKey();
  const encryptedSecret = encryptSecret(kp.secret());

  // Fund with XLM via Stellar Friendbot
  try {
    await fetch(
      `${STELLAR_CONFIG.friendbotUrl}?addr=${encodeURIComponent(publicKey)}`,
      { cache: "no-store" }
    );
  } catch {
    // Continue even if Friendbot is momentarily slow
  }

  // Mint initial Testnet USDC using open faucet() signed by the new account
  let faucetTxHash: string | undefined;
  if (STELLAR_CONFIG.usdcContractId && initialUsdc > 0) {
    try {
      const amountStroops = BigInt(initialUsdc) * STROOPS_PER_USDC;
      const preparedXdr = await prepareContractTx({
        sourceAddress: publicKey,
        contractId: STELLAR_CONFIG.usdcContractId,
        method: "faucet",
        args: buildFaucetArgs(publicKey, amountStroops),
      });
      const tx = TransactionBuilder.fromXDR(
        preparedXdr,
        STELLAR_CONFIG.networkPassphrase
      );
      tx.sign(kp);
      const res = await submitSignedTx(tx.toXDR());
      faucetTxHash = res.hash;
    } catch {
      // User can always tap "Add Testnet USDC" inside the app
    }
  }

  return { publicKey, encryptedSecret, faucetTxHash };
}

/**
 * Signs a prepared Stellar transaction XDR on behalf of the authenticated managed-wallet user.
 * Enforces that the transaction source account matches the user's own Stellar public key.
 */
export function signManagedTransaction(user: DbUser, xdr: string): string {
  if (!user.encrypted_secret) {
    throw new Error(
      "This account does not have a managed Testnet key. Connect Freighter or generate a managed wallet in Profile."
    );
  }
  const secret = decryptSecret(user.encrypted_secret);
  const kp = Keypair.fromSecret(secret);
  const tx = TransactionBuilder.fromXDR(xdr, STELLAR_CONFIG.networkPassphrase);
  if (!("source" in tx) || tx.source !== kp.publicKey()) {
    throw new Error(
      "Transaction source account does not match your authenticated BomaPay wallet."
    );
  }
  tx.sign(kp);
  return tx.toXDR();
}
