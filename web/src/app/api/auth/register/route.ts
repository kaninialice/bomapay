import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  generateInviteCode,
  getDb,
  hashPassword,
  pickAvatarColor,
  type DbFamily,
  type DbUser,
} from "@/lib/db";
import {
  createSession,
  provisionTestnetWallet,
  toPublicUser,
} from "@/lib/auth";
import { recordTransaction } from "@/lib/store";
import { STROOPS_PER_USDC } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      fullName?: string;
      email?: string;
      password?: string;
      country?: string;
      phone?: string;
      familyName?: string;
      inviteCode?: string;
      relationship?: string;
    };

    const fullName = body.fullName?.trim() || "";
    const email = body.email?.trim().toLowerCase() || "";
    const password = body.password || "";
    const country = body.country?.trim() || "Kenya";
    const phone = body.phone?.trim() || "";
    const inviteCode = body.inviteCode?.trim().toUpperCase() || "";

    if (fullName.length < 2 || fullName.length > 80) {
      return NextResponse.json(
        { error: "Please enter your full name (2–80 characters)." },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in." },
        { status: 409 }
      );
    }

    // Provision a real, funded Stellar Testnet wallet (XLM + 500 Testnet USDC)
    const provisioned = await provisionTestnetWallet(500);
    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const avatarColor = pickAvatarColor(email);

    db.prepare(
      `INSERT INTO users (id, full_name, email, password_hash, country, phone, avatar_color, stellar_public_key, wallet_mode, encrypted_secret, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'managed_testnet', ?, ?)`
    ).run(
      userId,
      fullName,
      email,
      hashPassword(password),
      country,
      phone,
      avatarColor,
      provisioned.publicKey,
      provisioned.encryptedSecret,
      now
    );

    if (provisioned.faucetTxHash) {
      recordTransaction({
        hash: provisioned.faucetTxHash,
        action: "faucet",
        actor: provisioned.publicKey,
        amountStroops: (500n * STROOPS_PER_USDC).toString(),
        note: `Welcome Testnet USDC for ${fullName}`,
        status: "confirmed",
        timestamp: now,
      });
    }

    // 1. Activate any pending family invites sent to this email
    const activated = db
      .prepare(
        `UPDATE family_members
         SET user_id = ?, display_name = ?, country = ?, stellar_address = ?, status = 'active'
         WHERE LOWER(email) = ?`
      )
      .run(userId, fullName, country, provisioned.publicKey, email);

    let joinedAnyFamily = Number(activated.changes) > 0;

    // 2. If user entered/followed a Family Invite Code, join that circle
    if (inviteCode) {
      const fam = db
        .prepare("SELECT * FROM families WHERE UPPER(invite_code) = ?")
        .get(inviteCode) as DbFamily | undefined;
      if (fam) {
        db.prepare(
          `INSERT INTO family_members (id, family_id, user_id, display_name, email, relationship, country, stellar_address, status, role, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 'member', ?)
           ON CONFLICT(family_id, email) DO UPDATE SET
             user_id = excluded.user_id,
             display_name = excluded.display_name,
             country = excluded.country,
             stellar_address = excluded.stellar_address,
             status = 'active'`
        ).run(
          crypto.randomUUID(),
          fam.id,
          userId,
          fullName,
          email,
          body.relationship?.trim() || "Family Member",
          country,
          provisioned.publicKey,
          now
        );
        joinedAnyFamily = true;
      }
    }

    // 3. Otherwise create their own Family Circle automatically
    if (!joinedAnyFamily) {
      const firstName = fullName.split(/\s+/)[0] || "My";
      const famName = body.familyName?.trim() || `${firstName}'s Family Circle`;
      const famId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO families (id, name, invite_code, created_by, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(famId, famName, generateInviteCode(), userId, now);

      db.prepare(
        `INSERT INTO family_members (id, family_id, user_id, display_name, email, relationship, country, stellar_address, status, role, created_at)
         VALUES (?, ?, ?, ?, ?, 'Organizer', ?, ?, 'active', 'admin', ?)`
      ).run(
        crypto.randomUUID(),
        famId,
        userId,
        fullName,
        email,
        country,
        provisioned.publicKey,
        now
      );
    }

    await createSession(userId);
    const createdRow = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(userId) as unknown as DbUser;

    return NextResponse.json(
      { user: toPublicUser(createdRow) },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not create your account.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
