import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { getSessionUser } from "@/lib/auth";
import { getDb, type DbFamily, type DbUser } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const { id: familyId } = await context.params;
    const db = getDb();

    const fam = db
      .prepare("SELECT * FROM families WHERE id = ?")
      .get(familyId) as DbFamily | undefined;
    if (!fam) {
      return NextResponse.json({ error: "Family circle not found." }, { status: 404 });
    }

    const isMember = db
      .prepare(
        "SELECT id FROM family_members WHERE family_id = ? AND (user_id = ? OR LOWER(email) = LOWER(?))"
      )
      .get(familyId, user.id, user.email);
    if (!isMember) {
      return NextResponse.json(
        { error: "You are not a member of this family circle." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      displayName?: string;
      email?: string;
      relationship?: string;
      country?: string;
      stellarAddress?: string;
    };

    const displayName = body.displayName?.trim() || "";
    const email = body.email?.trim().toLowerCase() || "";
    const relationship = body.relationship?.trim() || "Family Member";
    const country = body.country?.trim() || "Kenya";
    const manualAddress = body.stellarAddress?.trim() || "";

    if (displayName.length < 2 || displayName.length > 80) {
      return NextResponse.json(
        { error: "Enter the family member's name (2–80 characters)." },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Enter a valid email address for the family member." },
        { status: 400 }
      );
    }
    if (manualAddress && !StrKey.isValidEd25519PublicKey(manualAddress)) {
      return NextResponse.json(
        { error: "Optional Stellar address must be a valid G... public key." },
        { status: 400 }
      );
    }

    // Check if this person already has a BomaPay account
    const existingUser = db
      .prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?)")
      .get(email) as DbUser | undefined;

    const memberId = crypto.randomUUID();
    const now = new Date().toISOString();
    const resolvedAddress =
      existingUser?.stellar_public_key || manualAddress || null;
    const status = existingUser ? "active" : "invited";

    db.prepare(
      `INSERT INTO family_members (id, family_id, user_id, display_name, email, relationship, country, stellar_address, status, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'member', ?)
       ON CONFLICT(family_id, email) DO UPDATE SET
         display_name = excluded.display_name,
         relationship = excluded.relationship,
         country = excluded.country,
         stellar_address = COALESCE(excluded.stellar_address, family_members.stellar_address)`
    ).run(
      memberId,
      familyId,
      existingUser?.id || null,
      existingUser?.full_name || displayName,
      email,
      relationship,
      existingUser?.country || country,
      resolvedAddress,
      status,
      now
    );

    const invitePath = `/register?invite=${encodeURIComponent(
      fam.invite_code
    )}&email=${encodeURIComponent(email)}`;

    return NextResponse.json(
      {
        member: {
          id: memberId,
          familyId,
          displayName: existingUser?.full_name || displayName,
          email,
          relationship,
          country: existingUser?.country || country,
          stellarAddress: resolvedAddress,
          status,
        },
        inviteCode: fam.invite_code,
        invitePath,
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not add family member.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }
    const { id: familyId } = await context.params;
    const memberId = req.nextUrl.searchParams.get("memberId")?.trim() || "";
    if (!memberId) {
      return NextResponse.json({ error: "memberId is required." }, { status: 400 });
    }

    const db = getDb();
    const adminRow = db
      .prepare(
        "SELECT id FROM family_members WHERE family_id = ? AND user_id = ? AND role = 'admin'"
      )
      .get(familyId, user.id);
    if (!adminRow) {
      return NextResponse.json(
        { error: "Only a family circle organizer can remove members." },
        { status: 403 }
      );
    }

    db.prepare(
      "DELETE FROM family_members WHERE id = ? AND family_id = ? AND role != 'admin'"
    ).run(memberId, familyId);

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to remove member.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
