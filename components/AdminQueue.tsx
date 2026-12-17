"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { MovieRequest, Profile, Proposal, Report } from "@/lib/types";
import { TrashButton } from "./TrashButton";

type Tab = "signups" | "proposals" | "requests" | "reports";
const TAB_KEY = "goodmovies.admin.tab";

export function AdminQueue() {
  const supabase = createClient();
  const [members, setMembers] = useState<Profile[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [requests, setRequests] = useState<MovieRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("signups");
  // Member cards on the Requested tab that are open (all collapsed by default).
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  function toggleCard(uid: string) {
    setExpanded((c) => {
      const next = new Set(c);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  }

  async function load() {
    const [{ data: m }, { data: p }, { data: r }, { data: q }] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("proposals").select("*").order("created_at", { ascending: false }),
      supabase.from("reports").select("*").order("created_at", { ascending: false }),
      supabase.from("requests").select("*").order("created_at", { ascending: false })
    ]);
    setMembers((m ?? []) as Profile[]);
    setProposals((p ?? []) as Proposal[]);
    setReports((r ?? []) as Report[]);
    setRequests((q ?? []) as MovieRequest[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // Reopen the tab the admin was last on (per browser tab).
    const saved = sessionStorage.getItem(TAB_KEY) as Tab | null;
    if (saved && ["signups", "proposals", "requests", "reports"].includes(saved)) setTab(saved);
  }, []);

  function selectTab(t: Tab) {
    setTab(t);
    try {
      sessionStorage.setItem(TAB_KEY, t);
    } catch {
      /* storage unavailable */
    }
  }

  async function setApproved(id: string, approved: boolean) {
    await supabase.from("profiles").update({ approved }).eq("id", id);
    setMembers((ms) => ms.map((x) => (x.id === id ? { ...x, approved } : x)));
  }

  async function setProposalStatus(id: string, status: string) {
    await supabase.from("proposals").update({ status }).eq("id", id);
    setProposals((ps) => ps.map((p) => (p.id === id ? { ...p, status } : p)));
  }
  async function removeProposal(p: Proposal) {
    if (!confirm(`Remove the proposal "${p.title}"? This can't be undone.`)) return;
    const { error } = await supabase.from("proposals").delete().eq("id", p.id);
    if (error) return alert(error.message);
    setProposals((ps) => ps.filter((x) => x.id !== p.id));
  }

  async function setRequestStatus(id: string, status: string) {
    const { error } = await supabase.from("requests").update({ status }).eq("id", id);
    if (error) return alert(error.message);
    setRequests((qs) => qs.map((q) => (q.id === id ? { ...q, status } : q)));
  }
  async function removeRequest(q: MovieRequest) {
    const who = q.requester_name ?? "this member";
    const what = q.movie_title ?? `movie ${q.movie_id}`;
    if (!confirm(`Remove "${what}" from ${who}'s request list? This can't be undone.`)) return;
    const { error } = await supabase.from("requests").delete().eq("id", q.id);
    if (error) return alert(error.message);
    setRequests((qs) => qs.filter((x) => x.id !== q.id));
  }

  async function fulfilAll(list: MovieRequest[]) {
    const ids = list.filter((q) => q.status !== "fulfilled").map((q) => q.id);
    if (ids.length === 0) return;
    const { error } = await supabase.from("requests").update({ status: "fulfilled" }).in("id", ids);
    if (error) return alert(error.message);
    setRequests((qs) => qs.map((q) => (ids.includes(q.id) ? { ...q, status: "fulfilled" } : q)));
  }

  async function setReportStatus(id: string, status: string) {
    await supabase.from("reports").update({ status }).eq("id", id);
    setReports((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)));
  }
  async function removeReport(r: Report) {
    const what = r.movie_title ?? `movie ${r.movie_id}`;
    if (!confirm(`Remove the report on "${what}"? This can't be undone.`)) return;
    const { error } = await supabase.from("reports").delete().eq("id", r.id);
    if (error) return alert(error.message);
    setReports((rs) => rs.filter((x) => x.id !== r.id));
  }

  if (loading) return <p className="mt-6 text-sm text-neutral-500">Loading queue…</p>;

  const pending = members.filter((m) => !m.approved && !m.is_admin);
  const approvedMembers = members.filter((m) => m.approved && !m.is_admin);
  const pendingProposals = proposals.filter((p) => p.status === "pending").length;
  const openRequests = requests.filter((q) => q.status !== "fulfilled").length;
  const openReports = reports.filter((r) => r.status === "open").length;

  // Group request lists by member, most recent activity first.
  const requestsByUser = new Map<string, MovieRequest[]>();
  for (const q of requests) requestsByUser.set(q.user_id, [...(requestsByUser.get(q.user_id) ?? []), q]);

  const tabs: { id: Tab; label: string; total: number; open: number }[] = [
    { id: "signups", label: "Sign-ups", total: pending.length, open: pending.length },
    { id: "proposals", label: "Proposed", total: proposals.length, open: pendingProposals },
    { id: "requests", label: "Requested", total: requests.length, open: openRequests },
    { id: "reports", label: "Reported", total: reports.length, open: openReports }
  ];

  return (
    <div className="mt-6">
      {/* Tabs (scroll sideways on narrow screens) */}
      <div
        role="tablist"
        aria-label="Review sections"
        className="-mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-neutral-200 px-4 dark:border-neutral-800"
      >
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(t.id)}
              className={`-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
                active
                  ? "border-brand text-brand"
                  : "border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
              }`}
            >
              {t.label}
              <span
                title={`${t.open} awaiting action`}
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  t.open > 0
                    ? "bg-brand text-white"
                    : "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                }`}
              >
                {t.open}
              </span>
            </button>
          );
        })}
      </div>

      {tab === "signups" && (
        <section role="tabpanel" aria-label="Sign-ups">
          <SectionTitle>Pending sign-ups ({pending.length})</SectionTitle>
          {pending.length === 0 ? (
            <Empty>No one is waiting for approval.</Empty>
          ) : (
            <ul className="space-y-2">
              {pending.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/30"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{m.username || m.display_name || "New user"}</span>
                    {m.email && <span className="block truncate text-xs text-neutral-500">{m.email}</span>}
                    <span className="text-xs text-neutral-400">
                      joined {new Date(m.created_at).toLocaleDateString()}
                    </span>
                  </span>
                  <button
                    onClick={() => setApproved(m.id, true)}
                    className="shrink-0 rounded border border-emerald-400 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                  >
                    Approve
                  </button>
                </li>
              ))}
            </ul>
          )}

          {approvedMembers.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-neutral-500">
                Approved members ({approvedMembers.length})
              </summary>
              <ul className="mt-2 space-y-1">
                {approvedMembers.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 px-1">
                    <span>{m.username || m.display_name || "Member"}</span>
                    <button
                      onClick={() => setApproved(m.id, false)}
                      className="text-xs text-neutral-500 hover:text-red-600"
                    >
                      Revoke
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {tab === "proposals" && (
        <section role="tabpanel" aria-label="Proposed films">
          <SectionTitle>Proposed films ({proposals.length})</SectionTitle>
          {proposals.length === 0 ? (
            <Empty>Nothing proposed yet.</Empty>
          ) : (
            <ul className="space-y-2">
              {proposals.map((p) => (
                <li
                  key={p.id}
                  className="rounded-lg border border-neutral-200 p-3 text-sm dark:border-neutral-800"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{p.title}</p>
                      <a
                        href={p.imdb_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-xs text-brand hover:underline"
                      >
                        {p.imdb_url}
                      </a>
                      <p className="mt-0.5 text-xs text-neutral-400">
                        by {p.proposer_name ?? "unknown"} ·{" "}
                        {new Date(p.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <ActionButton tone="good" onClick={() => setProposalStatus(p.id, "approved")}>
                      Approve
                    </ActionButton>
                    <ActionButton tone="bad" onClick={() => setProposalStatus(p.id, "rejected")}>
                      Reject
                    </ActionButton>
                    <ActionButton tone="neutral" onClick={() => setProposalStatus(p.id, "pending")}>
                      Reset
                    </ActionButton>
                    <TrashButton onClick={() => removeProposal(p)} label={`Remove proposal “${p.title}”`} className="ml-auto" />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === "requests" && (
        <section role="tabpanel" aria-label="Requested movies">
          <SectionTitle>
            Requested movies
            {requests.length > 0 &&
              ` (${requestsByUser.size} member${requestsByUser.size === 1 ? "" : "s"} · ${
                requests.length
              } movie${requests.length === 1 ? "" : "s"} · ${openRequests} open)`}
          </SectionTitle>
          {requests.length === 0 ? (
            <Empty>No one has requested a movie yet.</Empty>
          ) : (
            <>
            <div className="-mt-1 mb-3 flex justify-end gap-3 text-xs">
              <button
                onClick={() => setExpanded(new Set(requestsByUser.keys()))}
                className="text-neutral-500 hover:text-brand"
              >
                Expand all
              </button>
              <button
                onClick={() => setExpanded(new Set())}
                className="text-neutral-500 hover:text-brand"
              >
                Collapse all
              </button>
            </div>
            <div className="space-y-6">
              {Array.from(requestsByUser.entries()).map(([uid, list]) => {
                const isOpen = expanded.has(uid);
                const open = list.filter((q) => q.status !== "fulfilled").length;
                return (
                <div
                  key={uid}
                  className="rounded-lg border border-violet-200 bg-violet-50/70 p-3 text-sm dark:border-violet-800/60 dark:bg-violet-950/20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      onClick={() => toggleCard(uid)}
                      aria-expanded={isOpen}
                      className="-m-1 flex min-w-0 items-center gap-2 rounded p-1 text-left font-medium hover:text-brand"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                        className={`shrink-0 text-neutral-500 transition-transform ${isOpen ? "rotate-90" : ""}`}
                      >
                        <path d="M6 3.5 10.5 8 6 12.5" />
                      </svg>
                      <span>
                        {list[0].requester_name ?? "Member"}{" "}
                        <span className="font-normal text-neutral-400">
                          · {list.length} movie{list.length === 1 ? "" : "s"}
                          {open === 0 ? " · all fulfilled" : ` · ${open} open`}
                        </span>
                      </span>
                    </button>
                    {open > 0 && (
                      <ActionButton tone="good" onClick={() => fulfilAll(list)}>
                        Mark all fulfilled
                      </ActionButton>
                    )}
                  </div>
                  {isOpen && (
                  <ul className="mt-2 divide-y divide-violet-200/70 dark:divide-violet-900/50">
                    {list.map((q) => {
                      const fulfilled = q.status === "fulfilled";
                      return (
                        <li key={q.id} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 py-2.5">
                          <span className="mt-0.5 w-14 shrink-0 rounded border border-violet-200 bg-white py-0.5 text-center font-mono text-xs text-neutral-700 dark:border-violet-900 dark:bg-neutral-900 dark:text-neutral-300">
                            {q.movie_id}
                          </span>
                          <span className="min-w-0 flex-1">
                            <Link
                              href={`/movie/${q.movie_id}`}
                              className={`text-[15px] font-semibold leading-snug hover:text-brand ${
                                fulfilled
                                  ? "font-medium text-neutral-400 line-through"
                                  : "text-neutral-900 dark:text-neutral-50"
                              }`}
                            >
                              {q.movie_title ?? `Movie #${q.movie_id}`}
                            </Link>
                            {q.note && (
                              <span className="block text-xs text-neutral-500">{q.note}</span>
                            )}
                            <span className="block text-xs text-neutral-400">
                              {new Date(q.created_at).toLocaleDateString()}
                            </span>
                          </span>
                          <span className="flex w-full shrink-0 items-center gap-2 pl-[calc(3.5rem+theme(spacing.3))] sm:w-auto sm:pl-0">
                            <StatusBadge status={q.status} />
                            {fulfilled ? (
                              <ActionButton tone="neutral" onClick={() => setRequestStatus(q.id, "requested")}>
                                Undo
                              </ActionButton>
                            ) : (
                              <ActionButton tone="good" onClick={() => setRequestStatus(q.id, "fulfilled")}>
                                Mark fulfilled
                              </ActionButton>
                            )}
                            <TrashButton
                              onClick={() => removeRequest(q)}
                              label={`Remove “${q.movie_title ?? q.movie_id}” from ${q.requester_name ?? "this member"}’s list`}
                              className="ml-auto"
                            />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  )}
                </div>
                );
              })}
            </div>
            </>
          )}
        </section>
      )}

      {tab === "reports" && (
        <section role="tabpanel" aria-label="Reported movies">
          <SectionTitle>Reported movies ({reports.length})</SectionTitle>
          {reports.length === 0 ? (
            <Empty>No reports.</Empty>
          ) : (
            <ul className="space-y-2">
              {reports.map((r) => (
                <li
                  key={r.id}
                  className="rounded-lg border border-neutral-200 p-3 text-sm dark:border-neutral-800"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/movie/${r.movie_id}`} className="font-medium hover:text-brand">
                        {r.movie_title ?? `Movie #${r.movie_id}`}
                      </Link>
                      <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">{r.reason}</p>
                      <p className="mt-0.5 text-xs text-neutral-400">
                        by {r.reporter_name ?? "unknown"} ·{" "}
                        {new Date(r.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <ActionButton tone="good" onClick={() => setReportStatus(r.id, "reviewed")}>
                      Mark reviewed
                    </ActionButton>
                    <ActionButton tone="neutral" onClick={() => setReportStatus(r.id, "dismissed")}>
                      Dismiss
                    </ActionButton>
                    <TrashButton onClick={() => removeReport(r)} label={`Remove report on “${r.movie_title ?? r.movie_id}”`} className="ml-auto" />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-500">{children}</h2>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-neutral-500">{children}</p>;
}

function ActionButton({
  tone,
  onClick,
  children
}: {
  tone: "good" | "bad" | "neutral";
  onClick: () => void;
  children: React.ReactNode;
}) {
  const styles = {
    good: "border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950",
    bad: "border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950",
    neutral: "border-neutral-300 text-neutral-500 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
  }[tone];
  return (
    <button onClick={onClick} className={`rounded border px-2 py-1 text-xs ${styles}`}>
      {children}
    </button>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "approved" || status === "reviewed" || status === "fulfilled"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
      : status === "rejected" || status === "dismissed"
        ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
        : "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400";
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}>{status}</span>;
}
