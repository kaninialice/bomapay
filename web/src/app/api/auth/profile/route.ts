import { NextRequest, NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { getDb, type DbUser } from "@/lib/db";
import {
  getSessionUserRow,
  provisionTestnetWallet,
  toPublicUser,
} from "@/lib/auth";
import { recordTransaction } from "@/lib/store";
import { STROOPS_PER_USDC } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  try {
    const current = await getSessionUserRow();
    if (!current) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const body = (await req.json()) as {
      fullName?: string;
      country?: string;
      phone?: string;
      walletMode?: "managed_testnet" | "freighter";
      freighterPublicKey?: string;
      provisionManagedWallet?: boolean;
    };

    const db = getDb();
    let fullName = current.full_name;
    let country = current.country;
    let phone = current.phone;
    let stellarPublicKey = current.stellar_public_key;
    let walletMode = current.wallet_mode;
    let encryptedSecret = current.encrypted_secret;

    if (typeof body.fullName === "string" && body.fullName.trim().length >= 2) {
      fullName = body.fullName.trim().slice(0, 80);
    }
    if (typeof body.country === "string" && body.country.trim()) {
      country = body.country.trim().slice(0, 60);
    }
    if (typeof body.phone === "string") {
      phone = body.phone.trim().slice(0, 32);
    }

    if (body.provisionManagedWallet) {
      const provisioned = await provisionTestnetWallet(500);
      stellarPublicKey = provisioned.publicKey;
      encryptedSecret = provisioned.encryptedSecret;
      walletMode = "managed_testnet";
      if (provisioned.faucetTxHash) {
        recordTransaction({
          hash: provisioned.faucetTxHash,
          action: "faucet",
          actor: provisioned.publicKey,
          amountStroops: (500n * STROOPS_PER_USDC).toString(),
          note: `Activated BomaPay Testnet Wallet for ${fullName}`,
          status: "confirmed",
          timestamp: new Date().toISOString(),
        });
      }
    } else if (body.walletMode === "freighter" && body.freighterPublicKey) {
      const pub = body.freighterPublicKey.trim();
      if (!StrKey.isValidEd25519PublicKey(pub)) {
        return NextResponse.json(
          { error: "Invalid Freighter Stellar public key." },
          { status: 400 }
        );
      }
      stellarPublicKey = pub;
      walletMode = "freighter";
    } else if (body.walletMode === "managed_testnet") {
      if (!encryptedSecret) {
        return NextResponse.json(
          { error: "No built-in Testnet wallet provisioned yet." },
          { status: 400 }
        );
      }
      // Restore public key from encrypted managed key
      const { decryptSecret } = await import("@/lib/db");
      const { Keypair } = await import("@stellar/stellar-sdk");
      const kp = Keypair.fromSecret(decryptSecret(encryptedSecret));
      stellarPublicKey = kp.publicKey();
      walletMode = "managed_testnet";
    }

    db.prepare(
      `UPDATE users
       SET full_name = ?, country = ?, phone = ?, stellar_public_key = ?, wallet_mode = ?, encrypted_secret = ?
       WHERE id = ?`
    ).run(
      fullName,
      country,
      phone,
      stellarPublicKey,
      walletMode,
      encryptedSecret,
      current.id
    );

    // Keep family member directory synced with user profile changes
    db.prepare(
      `UPDATE family_members
       SET display_name = ?, country = ?, stellar_address = ?
       WHERE user_id = ?`
    ).run(fullName, country, stellarPublicKey, current.id);

    const updated = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(current.id) as unknown as DbUser;

    return NextResponse.json({ user: toPublicUser(updated) });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not update profile.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
