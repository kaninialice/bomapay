"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Loader2,
  Plus,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  getInitials,
  useWallet,
  type FamilyCircle,
} from "@/components/WalletProvider";
import { FloatingToast } from "@/components/FloatingToast";
import { COUNTRIES, RELATIONSHIPS } from "@/lib/constants";

export default function FamilyPage() {
  const { user, families, authLoading, refreshSession } = useWallet();

  const [selectedFamilyId, setSelectedFamilyId] = useState<string>("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add Member Dialog
  const addDialogRef = useRef<HTMLDialogElement>(null);
  const addTitleId = useId();
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRel, setMemberRel] = useState<string>("Sister");
  const [memberCountry, setMemberCountry] = useState<string>("Kenya");
  const [memberAddress, setMemberAddress] = useState("");
  const [addingMember, setAddingMember] = useState(false);

  // Join / Create Family Dialog
  const circleDialogRef = useRef<HTMLDialogElement>(null);
  const circleTitleId = useId();
  const [circleMode, setCircleMode] = useState<"join" | "create">("join");
  const [joinCode, setJoinCode] = useState("");
  const [joinRel, setJoinRel] = useState("Brother");
  const [newCircleName, setNewCircleName] = useState("");
  const [savingCircle, setSavingCircle] = useState(false);

  useEffect(() => {
    if (
      families.length > 0 &&
      !families.some((f) => f.id === selectedFamilyId)
    ) {
      setSelectedFamilyId(families[0].id);
    }
  }, [families, selectedFamilyId]);

  const activeFamily: FamilyCircle | undefined =
    families.find((f) => f.id === selectedFamilyId) || families[0];

  const isAdmin = Boolean(
    activeFamily &&
      user &&
      activeFamily.members.some((m) => m.userId === user.id && m.role === "admin")
  );

  const memberSummary = useMemo(() => {
    if (!activeFamily) return { active: 0, invited: 0, countries: "" };
    const active = activeFamily.members.filter(
      (m) => m.status === "active"
    ).length;
    const invited = activeFamily.members.length - active;
    const countries = Array.from(
      new Set(activeFamily.members.map((m) => m.country).filter(Boolean))
    )
      .slice(0, 3)
      .join(", ");
    return { active, invited, countries };
  }, [activeFamily]);

  const handleCopyInviteCode = async () => {
    if (!activeFamily) return;
    await navigator.clipboard.writeText(activeFamily.inviteCode);
    setCopiedCode(true);
    setToast(`Copied invite code ${activeFamily.inviteCode}`);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleShareInvite = async () => {
    if (!activeFamily) return;
    const url = `${window.location.origin}/register?invite=${encodeURIComponent(
      activeFamily.inviteCode
    )}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${activeFamily.name} on BomaPay`,
          text: `Join our family circle (${activeFamily.name}) on BomaPay with code ${activeFamily.inviteCode}.`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(url);
    setToast("Invite link copied to clipboard");
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily) return;
    setError(null);
    setAddingMember(true);
    try {
      const res = await fetch(`/api/families/${activeFamily.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: memberName,
          email: memberEmail,
          relationship: memberRel,
          country: memberCountry,
          stellarAddress: memberAddress.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        invitePath?: string;
        member?: { displayName: string; status: string };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Could not add family member.");

      await refreshSession();
      addDialogRef.current?.close();
      setMemberName("");
      setMemberEmail("");
      setMemberAddress("");

      if (data.member?.status === "active") {
        setToast(`${data.member.displayName} joined ${activeFamily.name}`);
        setLastInviteUrl(null);
      } else if (data.invitePath) {
        const fullUrl = `${window.location.origin}${data.invitePath}`;
        setLastInviteUrl(fullUrl);
        setToast(`Invited ${data.member?.displayName || "family member"}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add member.");
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (memberId: string, name: string) => {
    if (!activeFamily) return;
    const res = await fetch(
      `/api/families/${activeFamily.id}/members?memberId=${encodeURIComponent(
        memberId
      )}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setToast(`Removed ${name} from ${activeFamily.name}`);
      await refreshSession();
    }
  };

  const handleCircleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingCircle(true);
    try {
      if (circleMode === "join") {
        const res = await fetch("/api/families/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ inviteCode: joinCode, relationship: joinRel }),
        });
        const data = (await res.json()) as {
          family?: { id: string; name: string };
          error?: string;
        };
        if (!res.ok)
          throw new Error(data.error || "Could not join family circle.");
        await refreshSession();
        if (data.family?.id) setSelectedFamilyId(data.family.id);
        setToast(`Joined ${data.family?.name || "family circle"}`);
        setJoinCode("");
      } else {
        const res = await fetch("/api/families", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: newCircleName }),
        });
        const data = (await res.json()) as {
          family?: { id: string; name: string };
          error?: string;
        };
        if (!res.ok)
          throw new Error(data.error || "Could not create family circle.");
        await refreshSession();
        if (data.family?.id) setSelectedFamilyId(data.family.id);
        setToast(`Created ${data.family?.name || "new circle"}`);
        setNewCircleName("");
      }
      circleDialogRef.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setSavingCircle(false);
    }
  };

  if (authLoading) {
    return (
      <div className="px-[20px] pt-[18px] pb-[120px] space-y-4 animate-pulse">
        <div className="h-8 w-36 rounded bg-[#E9E3D8]" />
        <div className="h-[190px] rounded-[28px] bg-[#E9E3D8]" />
        <div className="h-[220px] rounded-[22px] bg-white border border-[#E9E3D8]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="px-[20px] pt-[36px] pb-[120px]">
        <div className="rounded-[26px] bg-white border border-[#E9E3D8] p-[24px] text-center space-y-4">
          <div className="w-[52px] h-[52px] rounded-[16px] bg-[#E4F1E9] text-[#0F5132] flex items-center justify-center mx-auto">
            <Users className="w-[24px] h-[24px]" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display font-semibold text-[22px] text-[#141714]">
              Your family circle
            </h1>
            <p className="mt-1 text-[14px] text-[#6F6A62]">
              Sign in or create an account to invite relatives across borders into My Boma.
            </p>
          </div>
          <div className="flex flex-col gap-[10px]">
            <Link
              href="/register"
              className="h-[54px] rounded-[18px] bg-[#0F5132] hover:bg-[#146C43] text-white font-display font-semibold text-[15px] flex items-center justify-center boma-primary-shadow"
            >
              Create free account
            </Link>
            <Link
              href="/login?next=/family"
              className="h-[50px] rounded-[16px] bg-[#F3EFE8] text-[#141714] font-display font-medium text-[15px] flex items-center justify-center"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-[20px] pt-[18px] pb-[120px]">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display font-semibold text-[28px] tracking-[-0.8px] text-[#141714]">
          My Boma
        </h1>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setCircleMode("join");
            circleDialogRef.current?.showModal();
          }}
          className="h-[40px] px-[14px] rounded-[20px] bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] active:scale-[0.98] flex items-center gap-[6px] font-display font-medium text-[13px] text-[#0F5132] transition-all duration-150"
        >
          <Plus className="w-[15px] h-[15px]" aria-hidden="true" />
          Join / new
        </button>
      </div>

      {/* Circle Switcher Pills */}
      {families.length > 0 && (
        <div className="flex gap-[8px] mt-[16px] overflow-x-auto no-scrollbar -mx-[20px] px-[20px]">
          {families.map((fam) => {
            const active = activeFamily?.id === fam.id;
            return (
              <button
                key={fam.id}
                type="button"
                onClick={() => setSelectedFamilyId(fam.id)}
                className={`flex-none h-[36px] px-[14px] rounded-[18px] font-display font-medium text-[13px] border transition-colors ${
                  active
                    ? "bg-[#141714] text-white border-[#141714]"
                    : "bg-white text-[#57534E] border-[#E9E3D8]"
                }`}
              >
                {fam.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Personal Invite Link Banner (after adding a new member) */}
      {lastInviteUrl && (
        <div className="mt-[14px] rounded-[18px] bg-[#E4F1E9] px-[16px] py-[12px] flex items-center justify-between gap-3">
          <div className="text-[12px] text-[#0F5132] min-w-0">
            <div className="font-display font-semibold">Personal invite ready</div>
            <div className="truncate opacity-80">{lastInviteUrl}</div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(lastInviteUrl);
              setToast("Personal invite link copied");
              setLastInviteUrl(null);
            }}
            className="shrink-0 h-[36px] px-3 rounded-[12px] bg-[#0F5132] text-white font-display font-semibold text-[12px]"
          >
            Copy link
          </button>
        </div>
      )}

      {activeFamily && (
        <>
          {/* Acacia Ticket Invite Pass */}
          <section className="mt-[18px] rounded-[28px] bg-[#0E3B2A] text-white relative overflow-hidden">
            <img
              src="/icons/boma-glyph-light.svg"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute -right-[40px] -top-[40px] w-[180px] h-[180px] opacity-12"
            />
            <div className="px-[20px] pt-[22px] pb-[18px] relative">
              <div className="font-display font-medium text-[11px] tracking-[1.4px] uppercase text-[#9FD3B5]">
                Family circle
              </div>
              <div className="font-display font-semibold text-[24px] tracking-[-0.5px] mt-[4px]">
                {activeFamily.name}
              </div>
              <div className="text-[13px] text-white/65 mt-[2px]">
                {activeFamily.members.length}{" "}
                {activeFamily.members.length === 1 ? "member" : "members"}
                {memberSummary.countries ? ` · ${memberSummary.countries}` : ""}
              </div>
            </div>

            {/* Perforation with Ivory Edge Cutouts */}
            <div
              aria-hidden="true"
              className="relative h-0 border-t-[1.5px] border-dashed border-white/[.22] mx-[18px]"
            >
              <div className="absolute -left-[30px] -top-[12px] w-[24px] h-[24px] rounded-full bg-[#F6F3ED]" />
              <div className="absolute -right-[30px] -top-[12px] w-[24px] h-[24px] rounded-full bg-[#F6F3ED]" />
            </div>

            <div className="px-[20px] pt-[16px] pb-[20px] flex items-center gap-[10px]">
              <div className="flex-1 min-w-0">
                <div className="text-[12px] text-white/60">Invite code</div>
                <div className="font-code font-semibold text-[18px] tracking-[1.5px] truncate">
                  {activeFamily.inviteCode}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyInviteCode}
                aria-label="Copy invite code"
                className="w-[44px] h-[44px] rounded-[14px] bg-white/[.12] hover:bg-white/[.18] active:scale-[0.96] flex items-center justify-center shrink-0 transition-all"
              >
                {copiedCode ? (
                  <Check className="w-[18px] h-[18px] text-[#9FD3B5]" aria-hidden="true" />
                ) : (
                  <Copy className="w-[18px] h-[18px]" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleShareInvite}
                className="h-[44px] px-[16px] rounded-[14px] bg-[#F2A05E] hover:bg-[#EC914B] active:scale-[0.96] text-[#141714] flex items-center gap-[6px] font-display font-semibold text-[13px] shrink-0 transition-all"
              >
                <Share2 className="w-[16px] h-[16px]" aria-hidden="true" />
                Share
              </button>
            </div>
          </section>

          {/* Members Header */}
          <div className="flex items-baseline justify-between mt-[28px] mb-[12px]">
            <h2 className="font-display font-semibold text-[17px] text-[#141714]">
              Members
            </h2>
            <span className="text-[13px] text-[#6F6A62]">
              {memberSummary.active} active · {memberSummary.invited} invited
            </span>
          </div>

          {/* Members Card */}
          <div className="rounded-[22px] bg-white border border-[#E9E3D8] divide-y divide-[#EFEAE1]">
            {activeFamily.members.map((member) => {
              const isSelf = member.userId === user.id;
              const pill =
                member.role === "admin"
                  ? { label: "Admin", cls: "bg-[#F3EFE8] text-[#57534E]" }
                  : member.status === "active"
                  ? { label: "Active", cls: "bg-[#E4F1E9] text-[#0F5132]" }
                  : { label: "Invited", cls: "bg-[#FBF0DA] text-[#8A5A0B]" };

              return (
                <div
                  key={member.id}
                  className="flex items-center gap-[12px] px-[16px] py-[14px]"
                >
                  <div
                    className="w-[42px] h-[42px] rounded-full text-white font-display font-semibold text-[13px] flex items-center justify-center shrink-0"
                    style={{ backgroundColor: member.avatarColor }}
                  >
                    {getInitials(member.displayName)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-display font-semibold text-[14px] text-[#141714] truncate">
                      {member.displayName}
                      {isSelf && (
                        <span className="font-normal text-[#8A847B]"> (you)</span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#6F6A62] truncate">
                      {member.relationship} · {member.country}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`h-[22px] px-[8px] rounded-[11px] font-display font-medium text-[11px] leading-[22px] ${pill.cls}`}
                    >
                      {pill.label}
                    </span>
                    {isAdmin && member.role !== "admin" && (
                      <button
                        type="button"
                        aria-label={`Remove ${member.displayName}`}
                        onClick={() =>
                          void handleRemoveMember(member.id, member.displayName)
                        }
                        className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[#8A847B] hover:bg-[#FBEDEA] hover:text-[#A23B2A] transition-colors"
                      >
                        <Trash2 className="w-[14px] h-[14px]" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Dashed Add Family Member Button */}
          <button
            type="button"
            onClick={() => {
              setError(null);
              addDialogRef.current?.showModal();
            }}
            className="mt-[12px] w-full h-[56px] rounded-[18px] border-[1.5px] border-dashed border-[#9DB8A8] hover:bg-[#E4F1E9]/50 active:scale-[0.98] text-[#0F5132] flex items-center justify-center gap-[8px] font-display font-semibold text-[14px] transition-all duration-150"
          >
            <UserPlus className="w-[18px] h-[18px]" aria-hidden="true" />
            Add family member
          </button>
        </>
      )}

      {/* Bottom Sheet: Add Family Member */}
      <dialog
        ref={addDialogRef}
        aria-labelledby={addTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="rounded-t-[34px] bg-white px-[22px] pt-[10px] pb-[calc(28px+env(safe-area-inset-bottom,0px))]">
          <div
            aria-hidden="true"
            className="w-[40px] h-[5px] rounded-[3px] bg-[#E1DACE] mx-auto mb-[14px]"
          />
          <div className="flex items-start justify-between gap-3 mb-[16px]">
            <div>
              <h1
                id={addTitleId}
                className="font-display font-semibold text-[18px] text-[#141714]"
              >
                Add family member
              </h1>
              <p className="text-[13px] text-[#6F6A62]">{activeFamily?.name}</p>
            </div>
            <button
              type="button"
              onClick={() => addDialogRef.current?.close()}
              aria-label="Close dialog"
              className="w-[36px] h-[36px] rounded-full bg-[#F3EFE8] flex items-center justify-center text-[#141714]"
            >
              <X className="w-[16px] h-[16px]" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleAddMember} className="space-y-[12px]">
            <div className="flex flex-col gap-[6px]">
              <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                Full name
              </label>
              <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[14px] flex items-center">
                <input
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="David Njuguna"
                  className="border-0 outline-none bg-transparent w-full text-[15px]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-[6px]">
              <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                Email
              </label>
              <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[14px] flex items-center">
                <input
                  type="email"
                  required
                  autoCorrect="off"
                  autoCapitalize="none"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="david@example.com"
                  className="border-0 outline-none bg-transparent w-full text-[15px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-[10px]">
              <div className="flex flex-col gap-[6px]">
                <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                  Relationship
                </label>
                <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[12px] flex items-center">
                  <select
                    value={memberRel}
                    onChange={(e) => setMemberRel(e.target.value)}
                    className="border-0 outline-none bg-transparent w-full text-[14px]"
                  >
                    {RELATIONSHIPS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-[6px]">
                <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                  Country
                </label>
                <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[12px] flex items-center">
                  <select
                    value={memberCountry}
                    onChange={(e) => setMemberCountry(e.target.value)}
                    className="border-0 outline-none bg-transparent w-full text-[14px]"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-[6px]">
              <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                Stellar address{" "}
                <span className="font-body font-normal text-[#8A847B]">
                  (optional)
                </span>
              </label>
              <div className="boma-field h-[50px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[14px] flex items-center">
                <input
                  type="text"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={memberAddress}
                  onChange={(e) => setMemberAddress(e.target.value)}
                  placeholder="G… (auto-filled when they join)"
                  className="border-0 outline-none bg-transparent w-full font-code text-[13px] placeholder:font-body"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="text-[13px] text-[#A23B2A]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={addingMember}
              className="mt-[6px] w-full h-[56px] rounded-[18px] bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-60 text-white font-display font-semibold text-[15px] flex items-center justify-center gap-2 boma-primary-shadow"
            >
              {addingMember && (
                <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
              )}
              {addingMember ? "Adding…" : "Add & create invite link"}
            </button>
          </form>
        </div>
      </dialog>

      {/* Bottom Sheet: Join or Create Circle */}
      <dialog
        ref={circleDialogRef}
        aria-labelledby={circleTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="rounded-t-[34px] bg-white px-[22px] pt-[10px] pb-[calc(28px+env(safe-area-inset-bottom,0px))]">
          <div
            aria-hidden="true"
            className="w-[40px] h-[5px] rounded-[3px] bg-[#E1DACE] mx-auto mb-[14px]"
          />
          <div className="flex items-start justify-between gap-3 mb-[16px]">
            <h1
              id={circleTitleId}
              className="font-display font-semibold text-[18px] text-[#141714]"
            >
              Family circle
            </h1>
            <button
              type="button"
              onClick={() => circleDialogRef.current?.close()}
              aria-label="Close dialog"
              className="w-[36px] h-[36px] rounded-full bg-[#F3EFE8] flex items-center justify-center text-[#141714]"
            >
              <X className="w-[16px] h-[16px]" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-[4px] p-[4px] rounded-[16px] bg-[#EDE8DE] mb-[16px]">
            <button
              type="button"
              onClick={() => {
                setCircleMode("join");
                setError(null);
              }}
              className={`h-[40px] rounded-[12px] font-display font-medium text-[13px] transition-all ${
                circleMode === "join"
                  ? "bg-white text-[#141714] boma-segment-shadow"
                  : "text-[#57534E]"
              }`}
            >
              Join with code
            </button>
            <button
              type="button"
              onClick={() => {
                setCircleMode("create");
                setError(null);
              }}
              className={`h-[40px] rounded-[12px] font-display font-medium text-[13px] transition-all ${
                circleMode === "create"
                  ? "bg-white text-[#141714] boma-segment-shadow"
                  : "text-[#57534E]"
              }`}
            >
              Create circle
            </button>
          </div>

          <form onSubmit={handleCircleSubmit} className="space-y-[12px]">
            {circleMode === "join" ? (
              <>
                <div className="flex flex-col gap-[6px]">
                  <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                    Invite code
                  </label>
                  <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[14px] flex items-center">
                    <input
                      type="text"
                      required
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="BOMA-KENYA1"
                      className="border-0 outline-none bg-transparent w-full font-code text-[15px]"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-[6px]">
                  <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                    Your relationship
                  </label>
                  <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[12px] flex items-center">
                    <select
                      value={joinRel}
                      onChange={(e) => setJoinRel(e.target.value)}
                      className="border-0 outline-none bg-transparent w-full text-[15px]"
                    >
                      {RELATIONSHIPS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-[6px]">
                <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                  Circle name
                </label>
                <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[14px] flex items-center">
                  <input
                    type="text"
                    required
                    value={newCircleName}
                    onChange={(e) => setNewCircleName(e.target.value)}
                    placeholder="Lagos Cousins"
                    className="border-0 outline-none bg-transparent w-full text-[15px]"
                  />
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="text-[13px] text-[#A23B2A]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={savingCircle}
              className="mt-[6px] w-full h-[56px] rounded-[18px] bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-60 text-white font-display font-semibold text-[15px] flex items-center justify-center gap-2 boma-primary-shadow"
            >
              {savingCircle && (
                <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
              )}
              {circleMode === "join" ? "Join family circle" : "Create circle"}
            </button>
          </form>
        </div>
      </dialog>

      {toast && <FloatingToast message={toast} onDismiss={() => setToast(null)} />}
    </div>
  );
}
