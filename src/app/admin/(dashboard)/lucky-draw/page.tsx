import Link from "next/link";
import { ArrowDown, ArrowUp, CalendarClock, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { AdminPageHeader, Badge, Pagination, Panel, StatCard, TableWrap } from "@/components/admin/ui";
import { ToggleSetting } from "@/components/admin/ToggleSetting";
import { ConfirmActionButton } from "@/components/admin/forms";
import { DeleteParticipantButton, RestoreParticipantButton } from "@/components/admin/DeleteParticipantButton";
import { MarkAsWinnerButton } from "@/components/admin/MarkAsWinnerButton";
import { ParticipantFilterBar } from "@/components/admin/ParticipantTable";
import { EmptyState, ErrorState } from "@/components/feedback/States";
import { WinnerRow } from "../winners/WinnerRow";
import { ExecuteDrawButton } from "./DrawControls";
import { retrySchedulerCheck, voidDraw } from "./actions";
import {
  isRegistrationEffectiveOpen,
  LUCKY_DRAW_ADMIN_GENERATED_HEADING,
  LUCKY_DRAW_ADMIN_GENERATED_MESSAGE,
  LUCKY_DRAW_ADMIN_PENDING_MESSAGE,
  LUCKY_DRAW_WINNER_COUNT,
  resolveDeadlineMs,
} from "@/config/lucky-draw";
import { ADMIN_PAGE_SIZE, GIFT_STATUS_LABEL, SIDE_LABEL } from "@/config/site";
import { filtersToQuery, listParticipants, parseParticipantFilters } from "@/services/admin/participants";
import { formatDateTimeInZone } from "@/lib/utils/datetime";
import { formatMobile } from "@/lib/validation/participant";
import { cn } from "@/lib/utils/cn";
import type {
  AppSettings,
  DashboardStats,
  LuckyDraw,
  LuckyDrawReplacement,
  LuckyDrawScheduleRun,
  LuckyDrawWinner,
} from "@/types/database";

export const metadata = { title: "Lucky Draw Management" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
type WinnerWithContact = LuckyDrawWinner & {
  participant: { full_name: string; side: "bride" | "groom"; normalized_mobile: string } | null;
};

const JOB_META: Record<
  LuckyDrawScheduleRun["job_key"],
  { label: string; scheduleLabel: string; utcLabel: string }
> = {
  close_registration: {
    label: "Operation A · Close Registrations",
    scheduleLabel: "12 Dec 2026, 12:00 AM IST",
    utcLabel: "11 Dec 2026, 18:30 UTC",
  },
  auto_draw: {
    label: "Operation B · Auto-Select 3 Winners",
    scheduleLabel: "13 Dec 2026, 1:00 AM IST",
    utcLabel: "12 Dec 2026, 19:30 UTC",
  },
  publish_winners: {
    label: "Operation C · Publish Public Homepage Winners",
    scheduleLabel: "13 Dec 2026, 10:00 AM IST",
    utcLabel: "13 Dec 2026, 04:30 UTC",
  },
};

export default async function LuckyDrawPage({ searchParams }: Props) {
  const { supabase, profile } = await requireAdminPage();
  const isOwner = profile.role === "owner";
  const filters = parseParticipantFilters(await searchParams);
  const showingDeleted = filters.deleted === "deleted";

  const [statsRes, appRes, drawsRes, tzRes, participantsRes, jobsRes] = await Promise.all([
    supabase.rpc("admin_dashboard_stats"),
    supabase.from("app_settings").select("*").single<AppSettings>(),
    supabase.from("lucky_draws").select("*").order("executed_at", { ascending: false }),
    supabase.from("wedding_settings").select("timezone").single(),
    listParticipants(supabase, filters),
    supabase.from("lucky_draw_schedule_runs").select("*").order("scheduled_for"),
  ]);

  const s = statsRes.data as DashboardStats | null;
  const app = appRes.data;
  const draws = (drawsRes.data as LuckyDraw[] | null) ?? [];
  const tz = (tzRes.data as { timezone: string } | null)?.timezone ?? "Asia/Kolkata";
  const scheduleRuns = (jobsRes.data as LuckyDrawScheduleRun[] | null) ?? [];
  const completed = draws.find((d) => d.status === "completed") ?? null;
  const voided = draws.filter((d) => d.status === "voided");

  const winnerCount = LUCKY_DRAW_WINNER_COUNT;
  const eligible = s?.eligible_participants ?? s?.total_registered ?? 0;
  const eligibleBride = s?.bride_eligible ?? s?.bride_registered ?? 0;
  const eligibleGroom = s?.groom_eligible ?? s?.groom_registered ?? 0;
  const registrationClosed = app ? !isRegistrationEffectiveOpen(app) : false;
  const deadlineMs = resolveDeadlineMs(app?.registration_deadline);
  const enough = eligible >= winnerCount && eligible > 0;

  let allDrawWinners: WinnerWithContact[] = [];
  let replacements: Array<LuckyDrawReplacement & { originalName: string; replacementName: string }> = [];

  if (completed) {
    const [winRes, repRes] = await Promise.all([
      supabase
        .from("lucky_draw_winners")
        .select("*, participant:participants(full_name, side, normalized_mobile)")
        .eq("draw_id", completed.id)
        .order("winner_position")
        .order("created_at"),
      supabase
        .from("lucky_draw_replacements")
        .select("*")
        .eq("draw_id", completed.id)
        .order("replaced_at", { ascending: false }),
    ]);

    allDrawWinners = (winRes.data as WinnerWithContact[] | null) ?? [];
    const nameByParticipantId = new Map<string, string>();
    for (const row of allDrawWinners) {
      if (row.participant?.full_name) nameByParticipantId.set(row.participant_id, row.participant.full_name);
    }
    replacements = ((repRes.data as LuckyDrawReplacement[] | null) ?? []).map((r) => ({
      ...r,
      originalName: nameByParticipantId.get(r.original_participant_id) ?? "Original Winner",
      replacementName: nameByParticipantId.get(r.replacement_participant_id) ?? "Replacement Winner",
    }));
  }

  const winners = allDrawWinners.filter((w) => w.is_active !== false);
  const initialRandomWinners = allDrawWinners.filter((w) => w.selection_source !== "replacement");
  const activeWinnerPositionByPid = new Map<string, number>();
  for (const w of winners) activeWinnerPositionByPid.set(w.participant_id, w.winner_position);
  const allEverWinnerPids = new Set(allDrawWinners.map((w) => w.participant_id));

  const autoDrawJob = scheduleRuns.find((j) => j.job_key === "auto_draw");
  const anyJobFailed = scheduleRuns.some((j) => j.status === "failed");

  const drawStatusLabel = completed
    ? "Executed"
    : autoDrawJob?.status === "failed"
      ? "Attention Needed"
      : "Scheduled (1:00 AM IST)";

  const tabHref = (del: "" | "deleted") => `/admin/lucky-draw${filtersToQuery(filters, { deleted: del, page: 1 })}`;
  const sortHref = (col: "registered_at" | "full_name") => {
    const nextDir = filters.sort === col && filters.dir === "desc" ? "asc" : "desc";
    return `/admin/lucky-draw${filtersToQuery(filters, { sort: col, dir: nextDir, page: 1 })}`;
  };
  const pageCount = Math.max(1, Math.ceil(participantsRes.count / ADMIN_PAGE_SIZE));

  const cellTh = "border-b border-soft-border px-2.5 py-2.5 text-[11px] tracking-[0.08em] uppercase font-normal text-secondary-text whitespace-nowrap";
  const cellTd = "border-b border-soft-border/70 px-2.5 py-2.5 align-middle text-[13px] text-dark-walnut";

  return (
    <>
      <AdminPageHeader
        eyebrow="Lucky Draw"
        title="Lucky Draw Management"
        description="Automated wedding Lucky Draw schedule (Asia/Kolkata IST): registration closes 12 Dec 12:00 AM, 3 random winners are generated 13 Dec 1:00 AM, and winners publish automatically at 13 Dec 10:00 AM."
        actions={
          completed ? (
            <Badge tone="success">
              {completed.execution_source === "scheduled" ? "Auto-Executed" : "Completed"} ·{" "}
              {formatDateTimeInZone(completed.executed_at, tz)}
            </Badge>
          ) : (
            <Badge tone={autoDrawJob?.status === "failed" ? "danger" : "warning"}>{drawStatusLabel}</Badge>
          )
        }
      />

      {/* Phase 3 Top Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Total Registered Participants" value={s?.total_registered ?? "—"} />
        <StatCard
          label="Total Eligible Participants"
          value={s ? eligible : "—"}
          tone="accent"
          hint={`${eligibleBride} Bride · ${eligibleGroom} Groom`}
        />
        <StatCard
          label="Registration Status"
          value={registrationClosed ? "Closed" : "Open"}
          hint="Closes 12 Dec, 12:00 AM IST"
        />
        <StatCard label="Scheduled Draw Time" value="13 Dec · 1:00 AM" hint="Asia/Kolkata (IST)" />
        <StatCard
          label="Draw Execution Status"
          value={completed ? "Completed" : autoDrawJob?.status === "failed" ? "Failed" : "Scheduled"}
          hint={completed ? formatDateTimeInZone(completed.executed_at, tz) : "Automatic server draw"}
        />
        <StatCard
          label="Three Selected Winners"
          value={winners.length}
          tone={winners.length === 3 ? "accent" : "default"}
          hint="Active winners: 3 max"
        />
        <StatCard
          label="Public Announcement Status"
          value={app?.winners_public ? "Published" : "Hidden"}
          hint={app?.winners_public ? "Live on homepage" : "Scheduled 13 Dec, 10:00 AM IST"}
        />
      </div>

      {/* Automated Scheduler Monitor */}
      <Panel
        title="Lucky Draw Automation Schedule"
        description="Executed automatically on the server via PostgreSQL pg_cron in UTC corresponding to IST milestones — even with zero site visitors."
        className="mt-6"
        actions={
          anyJobFailed ? (
            <ConfirmActionButton
              action={retrySchedulerCheck}
              fields={{}}
              label="Retry Scheduler Check"
              confirmLabel="Run Scheduler Check"
              title="Re-run due scheduler jobs?"
              description="Runs any overdue scheduled operations idempotently on the server."
              variant="primary"
              size="sm"
            />
          ) : null
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          {(["close_registration", "auto_draw", "publish_winners"] as const).map((key) => {
            const job = scheduleRuns.find((r) => r.job_key === key);
            const meta = JOB_META[key];
            const status = job?.status ?? "pending";
            return (
              <div
                key={key}
                className="flex flex-col justify-between rounded-[var(--radius-control)] border border-soft-border bg-soft-cream/60 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-semibold text-dark-walnut">{meta.label}</p>
                    <Badge tone={status === "completed" ? "success" : status === "failed" ? "danger" : "neutral"}>
                      {status === "completed" ? "Completed" : status === "failed" ? "Failed" : "Scheduled"}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-[12px] text-dark-walnut">{meta.scheduleLabel}</p>
                  <p className="text-[11px] text-secondary-text">UTC: {meta.utcLabel}</p>
                </div>
                <div className="mt-3 border-t border-soft-border/70 pt-2.5 text-[12px] text-secondary-text">
                  {status === "completed" && job?.executed_at ? (
                    <span className="inline-flex items-center gap-1.5 text-[#5b634d]">
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      Executed {formatDateTimeInZone(job.executed_at, tz)}
                    </span>
                  ) : status === "failed" ? (
                    <span className="inline-flex items-start gap-1.5 text-secondary">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      <span>{job?.error_message ?? "Execution failed."}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="size-3.5" aria-hidden />
                      Awaiting scheduled IST time
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 border-t border-soft-border pt-2">
          <ToggleSetting
            settingKey="registration_open"
            value={app?.registration_open ?? true}
            label="Registration Status Override"
            onLabel="Open"
            offLabel="Closed"
            description="Automatically closes at 12 December 2026, 12:00 AM IST. Manual toggle available for early closure."
            confirmOff="Guests will no longer be able to register."
            confirmOn="Guests will be able to register again (unless past deadline)."
          />
        </div>
      </Panel>

      {/* Winner Management OR Scheduled Notice Before 1:00 AM */}
      {completed ? (
        <>
          <Panel
            title={LUCKY_DRAW_ADMIN_GENERATED_HEADING}
            className="mt-6"
            description={
              app?.winners_public
                ? `Three active winners are published on the public homepage. Draw #${completed.id.slice(0, 8).toUpperCase()} (${completed.eligible_count} eligible).`
                : `${LUCKY_DRAW_ADMIN_GENERATED_MESSAGE} Draw #${completed.id.slice(0, 8).toUpperCase()} (${completed.eligible_count} eligible).`
            }
            actions={
              <>
                <Link href="/admin/winners" className="inline-flex h-9 items-center rounded-[var(--radius-control)] border border-primary/70 px-4 text-[13px]">
                  Full Winners View
                </Link>
                {isOwner ? (
                  <ConfirmActionButton
                    action={voidDraw}
                    fields={{ id: completed.id }}
                    label="Void Draw"
                    title="Void this lucky draw?"
                    description="Exceptional correction only: keeps the draw in history and audit logs, hides the public announcement, and allows a fresh draw."
                    tone="danger"
                    requireReason
                    reasonLabel="Reason for voiding"
                  />
                ) : null}
              </>
            }
          >
            {/* Compact Position / Name / Status Overview Table */}
            <div className="mb-6 overflow-hidden rounded-[var(--radius-control)] border border-soft-border">
              <table className="w-full border-collapse text-left text-[14px]">
                <thead className="bg-soft-cream/70">
                  <tr>
                    <th className={cellTh}>Position</th>
                    <th className={cellTh}>Participant Name</th>
                    <th className={cellTh}>Status</th>
                    <th className={cellTh}>Selection Type</th>
                  </tr>
                </thead>
                <tbody>
                  {winners.map((w) => (
                    <tr key={w.id} className="border-t border-soft-border/70">
                      <td className={`${cellTd} font-semibold text-[#8b1a1a]`}>Winner {w.winner_position}</td>
                      <td className={`${cellTd} font-medium`}>{w.participant?.full_name ?? w.public_display_name}</td>
                      <td className={cellTd}>{GIFT_STATUS_LABEL[w.gift_status]}</td>
                      <td className={cellTd}>
                        {w.selection_source === "replacement" ? "Admin Replacement" : "Initial Random (1:00 AM)"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Detailed Attendance & Gift Collection Management Cards */}
            <ul className="flex flex-col gap-3">
              {winners.map((w) => (
                <WinnerRow
                  key={w.id}
                  winner={w}
                  mobile={w.participant ? formatMobile(w.participant.normalized_mobile) : ""}
                  selectedAt={completed.executed_at}
                  timezone={tz}
                />
              ))}
            </ul>

            <div className="mt-6 border-t border-soft-border pt-2">
              <ToggleSetting
                settingKey="winners_public"
                value={app?.winners_public ?? false}
                label="Public Homepage Announcement"
                onLabel="Published"
                offLabel="Hidden"
                description="Scheduled to turn Published automatically at 13 December 2026, 10:00 AM IST. Admin replacements sync immediately when published."
                confirmOn="The three active winner names will become publicly visible on the homepage."
                confirmOff="The public homepage will hide winner names and display the announcement date."
              />
            </div>
          </Panel>

          {/* Initial Random Winners & Replacement Audit History */}
          <Panel
            title="Initial Random Selection & Replacement Audit History"
            description="Preserves the original 1:00 AM random selection alongside every administrator replacement."
            className="mt-6"
          >
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <p className="text-meta text-muted-gold">Initial Random Draw Picks</p>
                <ul className="mt-3 divide-y divide-soft-border rounded-[var(--radius-control)] border border-soft-border bg-soft-cream/40 px-4">
                  {initialRandomWinners.map((w) => (
                    <li key={w.id} className="flex items-center justify-between gap-3 py-3 text-[13px]">
                      <span>
                        <strong className="text-dark-walnut">Winner {w.winner_position}:</strong>{" "}
                        {w.participant?.full_name ?? w.public_display_name}
                      </span>
                      <Badge tone={w.is_active === false ? "dark" : "success"}>
                        {w.is_active === false ? "Replaced" : "Still Active"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-meta text-muted-gold">Replacement Audit Log</p>
                {replacements.length ? (
                  <ul className="mt-3 divide-y divide-soft-border rounded-[var(--radius-control)] border border-soft-border bg-soft-cream/40 px-4">
                    {replacements.map((r) => (
                      <li key={r.id} className="py-3 text-[13px]">
                        <p className="font-medium text-dark-walnut">
                          Winner {r.winner_position}: {r.originalName} → {r.replacementName}
                        </p>
                        <p className="mt-0.5 text-[12px] text-secondary-text">
                          Reason: “{r.reason}” · {formatDateTimeInZone(r.replaced_at, tz)}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 rounded-[var(--radius-control)] border border-soft-border bg-soft-cream/40 p-4 text-[13px] text-secondary-text">
                    No winner replacements have been made. Use “Mark as Winner” beside any eligible participant below if a winner is unavailable.
                  </p>
                )}
              </div>
            </div>
          </Panel>
        </>
      ) : (
        <Panel
          title="Scheduled Winner Selection"
          className="mt-6"
          description="No winners are selected yet."
        >
          <div className="rounded-[var(--radius-control)] border border-[#d4a843]/60 bg-[#fdf5e6]/80 p-5 text-[14px] text-dark-walnut">
            <div className="flex items-start gap-3">
              <CalendarClock className="mt-0.5 size-5 shrink-0 text-[#8b1a1a]" aria-hidden />
              <div>
                <p className="font-serif text-[20px] text-[#3d1c00]">{LUCKY_DRAW_ADMIN_PENDING_MESSAGE}</p>
                <p className="mt-1.5 text-[13px] text-[#5c4033]">
                  Eligible participants ({eligible}: {eligibleBride} Bride Side, {eligibleGroom} Groom Side) will be locked after registration closes on 12 December 2026 at 12:00 AM IST. Three winners will then be chosen automatically at 1:00 AM IST on 13 December 2026 and kept private in this panel until public announcement at 10:00 AM IST.
                </p>
              </div>
            </div>
          </div>

          {autoDrawJob?.status === "failed" && isOwner ? (
            <div className="mt-5 border-t border-soft-border pt-5">
              <p className="mb-2 text-[13px] font-medium text-secondary">
                Recovery Action: Once at least 3 eligible participants are active, you may run the draw manually below or click “Retry Scheduler Check” above.
              </p>
              <ExecuteDrawButton
                winnerCount={winnerCount}
                rule="all_registered"
                eligible={eligible}
                registrationClosed={registrationClosed}
                disabled={!registrationClosed || !enough}
              />
            </div>
          ) : null}
        </Panel>
      )}

      {/* Registered Participants Table with Mark as Winner & Delete Participant */}
      <Panel
        title={
          showingDeleted
            ? `${participantsRes.count} deleted participant${participantsRes.count === 1 ? "" : "s"}`
            : `${participantsRes.count} registered participant${participantsRes.count === 1 ? "" : "s"}`
        }
        description={
          showingDeleted
            ? "Soft-deleted participants are permanently excluded from Lucky Draw eligibility and winner replacement."
            : completed
              ? "Click “Mark as Winner” beside any eligible non-winner to replace an unavailable winner, or delete invalid entries."
              : "All active participants registered before 12 Dec 2026 at 12:00 AM IST are automatically eligible."
        }
        className="mt-6"
        actions={
          <div className="flex rounded-[var(--radius-control)] border border-soft-border p-0.5" role="tablist" aria-label="Lucky Draw participant list view">
            <Link
              href={tabHref("")}
              role="tab"
              aria-selected={!showingDeleted}
              className={cn(
                "rounded-[4px] px-3 py-1.5 text-[13px]",
                !showingDeleted ? "bg-dark-walnut text-soft-cream" : "text-secondary-text hover:text-dark-walnut",
              )}
            >
              Active ({s?.total_registered ?? 0})
            </Link>
            <Link
              href={tabHref("deleted")}
              role="tab"
              aria-selected={showingDeleted}
              className={cn(
                "rounded-[4px] px-3 py-1.5 text-[13px]",
                showingDeleted ? "bg-dark-walnut text-soft-cream" : "text-secondary-text hover:text-dark-walnut",
              )}
            >
              Deleted ({s?.total_deleted ?? 0})
            </Link>
          </div>
        }
      >
        <ParticipantFilterBar filters={filters} basePath="/admin/lucky-draw" hideVerification />

        {participantsRes.error ? (
          <ErrorState description="Participants could not be loaded." />
        ) : participantsRes.rows.length === 0 ? (
          <EmptyState
            title={showingDeleted ? "No deleted participants" : "No participants found"}
            description="Adjust filters or search criteria to see matching registrations."
          />
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <th className={cellTh}>Participant ID</th>
                  <th className={cellTh}>
                    <Link href={sortHref("full_name")} className="inline-flex items-center gap-1 hover:text-dark-walnut">
                      Name
                      {filters.sort === "full_name" ? (
                        filters.dir === "asc" ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />
                      ) : null}
                    </Link>
                  </th>
                  <th className={cellTh}>Mobile Number</th>
                  <th className={cellTh}>Email</th>
                  <th className={cellTh}>
                    <Link href={sortHref("registered_at")} className="inline-flex items-center gap-1 hover:text-dark-walnut">
                      Registration Date
                      {filters.sort === "registered_at" ? (
                        filters.dir === "asc" ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />
                      ) : null}
                    </Link>
                  </th>
                  <th className={cellTh}>Participant Status</th>
                  <th className={`${cellTh} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {participantsRes.rows.map((p) => {
                  const isBeforeDeadline = Date.parse(p.registered_at) < deadlineMs;
                  const isEligible = !p.is_deleted && p.registration_status === "registered" && isBeforeDeadline;
                  const activeWinnerPos = activeWinnerPositionByPid.get(p.id);
                  const protectedWinner = allEverWinnerPids.has(p.id);
                  return (
                    <tr key={p.id} className="hover:bg-soft-cream/60">
                      <td className={`${cellTd} whitespace-nowrap font-mono text-[12px] text-secondary-text`}>
                        <Link href={`/admin/participants/${p.id}`} title={p.id} className="hover:underline">
                          #{p.id.slice(0, 8).toUpperCase()}
                        </Link>
                      </td>
                      <td className={cellTd}>
                        <Link href={`/admin/participants/${p.id}`} className="text-[14px] font-medium underline-offset-4 hover:underline">
                          {p.full_name}
                        </Link>
                        <span className="block text-[11px] text-secondary-text">{SIDE_LABEL[p.side]}</span>
                      </td>
                      <td className={`${cellTd} whitespace-nowrap tabular-nums`}>{formatMobile(p.normalized_mobile)}</td>
                      <td className={`${cellTd} max-w-[150px] truncate text-secondary-text`} title={p.email}>
                        {p.email || "—"}
                      </td>
                      <td className={`${cellTd} whitespace-nowrap text-secondary-text`}>
                        {formatDateTimeInZone(p.registered_at, tz)}
                      </td>
                      <td className={cellTd}>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone={p.is_deleted ? "danger" : "success"}>
                            {p.is_deleted ? "Deleted" : "Active"}
                          </Badge>
                          {!p.is_deleted ? (
                            activeWinnerPos ? (
                              <Badge tone="warning">Winner {activeWinnerPos}</Badge>
                            ) : (
                              <Badge tone={isEligible ? "neutral" : "warning"}>
                                {isEligible ? "Eligible" : p.registration_status === "cancelled" ? "Cancelled" : "After Deadline"}
                              </Badge>
                            )
                          ) : null}
                        </div>
                      </td>
                      <td className={`${cellTd} text-right whitespace-nowrap`}>
                        <div className="inline-flex items-center justify-end gap-2">
                          {showingDeleted ? (
                            <RestoreParticipantButton participant={p} />
                          ) : (
                            <>
                              {completed && isEligible && !activeWinnerPos ? (
                                <MarkAsWinnerButton
                                  drawId={completed.id}
                                  candidate={p}
                                  currentWinners={winners}
                                />
                              ) : null}
                              <DeleteParticipantButton participant={p} disabled={protectedWinner} />
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
            <Pagination
              page={filters.page}
              pageCount={pageCount}
              makeHref={(page) => `/admin/lucky-draw${filtersToQuery(filters, { page })}`}
            />
          </>
        )}
      </Panel>

      {voided.length ? (
        <Panel title="Voided Draws History" className="mt-6" description="Preserved permanently for audit transparency.">
          <ul className="divide-y divide-soft-border">
            {voided.map((d) => (
              <li key={d.id} className="py-3 text-[14px] first:pt-0">
                Draw #{d.id.slice(0, 8).toUpperCase()} · Executed {formatDateTimeInZone(d.executed_at, tz)} · Voided{" "}
                {formatDateTimeInZone(d.voided_at, tz)}
                <span className="block text-[13px] text-secondary-text">“{d.void_reason}”</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </>
  );
}
