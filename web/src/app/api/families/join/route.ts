import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb, type DbFamily } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code")?.trim().toUpperCase() || "";
  if (!code) {
    return NextResponse.json({ family: null });
  }
  const db = getDb();
  const fam = db
    .prepare("SELECT id, name, invite_code FROM families WHERE UPPER(invite_code) = ?")
    .get(code) as { id: string; name: string; invite_code: string } | undefined;

  return NextResponse.json({
    family: fam
      ? { id: fam.id, name: fam.name, inviteCode: fam.invite_code }
      : null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const body = (await req.json()) as {
      inviteCode?: string;
      relationship?: string;
    };
    const code = body.inviteCode?.trim().toUpperCase() || "";
    const relationship = body.relationship?.trim() || "Family Member";

    if (!code) {
      return NextResponse.json(
        { error: "Enter a Family Invite Code (e.g. BOMA-KENYA1)." },
        { status: 400 }
      );
    }

    const db = getDb();
    const fam = db
      .prepare("SELECT * FROM families WHERE UPPER(invite_code) = ?")
      .get(code) as DbFamily | undefined;

    if (!fam) {
      return NextResponse.json(
        { error: "No family circle found with that invite code." },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO family_members (id, family_id, user_id, display_name, email, relationship, country, stellar_address, status, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 'member', ?)
       ON CONFLICT(family_id, email) DO UPDATE SET
         user_id = excluded.user_id,
         display_name = excluded.display_name,
         relationship = excluded.relationship,
         country = excluded.country,
         stellar_address = excluded.stellar_address,
         status = 'active'`
    ).run(
      crypto.randomUUID(),
      fam.id,
      user.id,
      user.fullName,
      user.email,
      relationship,
      user.country,
      user.stellarPublicKey,
      now
    );

    return NextResponse.json({
      joined: true,
      family: { id: fam.id, name: fam.name, inviteCode: fam.invite_code },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to join family circle.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
