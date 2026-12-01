import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  generateInviteCode,
  getDb,
  type DbFamily,
  type DbFamilyMember,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  const db = getDb();
  const families = db
    .prepare(
      `SELECT DISTINCT f.*
       FROM families f
       JOIN family_members fm ON fm.family_id = f.id
       WHERE fm.user_id = ? OR LOWER(fm.email) = LOWER(?)
       ORDER BY f.created_at ASC`
    )
    .all(user.id, user.email) as unknown as DbFamily[];

  const membersStmt = db.prepare(
    `SELECT fm.*, u.avatar_color
     FROM family_members fm
     LEFT JOIN users u ON u.id = fm.user_id
     WHERE fm.family_id = ?
     ORDER BY CASE WHEN fm.role = 'admin' THEN 0 ELSE 1 END, fm.created_at ASC`
  );

  const result = families.map((f) => {
    const members = membersStmt.all(f.id) as unknown as (DbFamilyMember & {
      avatar_color?: string;
    })[];
    return {
      id: f.id,
      name: f.name,
      inviteCode: f.invite_code,
      createdBy: f.created_by,
      createdAt: f.created_at,
      members: members.map((m) => ({
        id: m.id,
        familyId: m.family_id,
        userId: m.user_id,
        displayName: m.display_name,
        email: m.email,
        relationship: m.relationship,
        country: m.country,
        stellarAddress: m.stellar_address,
        status: m.status,
        role: m.role,
        avatarColor: m.avatar_color || "#0F5132",
      })),
    };
  });

  return NextResponse.json({ families: result });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const body = (await req.json()) as { name?: string };
    const name = body.name?.trim() || "";
    if (name.length < 2 || name.length > 60) {
      return NextResponse.json(
        { error: "Family circle name must be 2–60 characters." },
        { status: 400 }
      );
    }

    const db = getDb();
    const id = crypto.randomUUID();
    const inviteCode = generateInviteCode();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO families (id, name, invite_code, created_by, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, name, inviteCode, user.id, now);

    db.prepare(
      `INSERT INTO family_members (id, family_id, user_id, display_name, email, relationship, country, stellar_address, status, role, created_at)
       VALUES (?, ?, ?, ?, ?, 'Organizer', ?, ?, 'active', 'admin', ?)`
    ).run(
      crypto.randomUUID(),
      id,
      user.id,
      user.fullName,
      user.email,
      user.country,
      user.stellarPublicKey,
      now
    );

    return NextResponse.json(
      { family: { id, name, inviteCode, createdBy: user.id, createdAt: now } },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not create family circle.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
