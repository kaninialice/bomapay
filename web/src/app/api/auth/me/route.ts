import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb, type DbFamily, type DbFamilyMember } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null, families: [] });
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

  const enrichedFamilies = families.map((f) => {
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

  return NextResponse.json({ user, families: enrichedFamilies });
}
