import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { AdminPageHeader, Badge, Pagination, Panel, StatCard, TableWrap } from "@/components/admin/ui";
import { ToggleSetting } from "@/components/admin/ToggleSetting";
import { ConfirmActionButton } from "@/components/admin/forms";
import { DeleteParticipantButton, RestoreParticipantButton } from "@/components/admin/DeleteParticipantButton";
import { ParticipantFilterBar } from "@/components/admin/ParticipantTable";
import { EmptyState, ErrorState } from "@/components/feedback/States";
import { WinnerRow } from "../winners/WinnerRow";
import { ExecuteDrawButton } from "./DrawControls";
import { voidDraw } from "./actions";
import { isRegistrationEffectiveOpen, LUCKY_DRAW_WINNER_COUNT, resolveDeadlineMs } from "@/config/lucky-draw";
import { ADMIN_PAGE_SIZE, SIDE_LABEL } from "@/config/site";
import { filtersToQuery, listParticipants, parseParticipantFilters } from "@/services/admin/participants";
import { formatDateTimeInZone } from "@/lib/utils/datetime";
import { formatMobile } from "@/lib/validation/participant";
import { cn } from "@/lib/utils/cn";
import type {
  AppSettings,
  DashboardStats,
  LuckyDraw,
  LuckyDrawConfig,
  LuckyDrawWinner,
} from "@/types/database";

export const metadata = { title: "Lucky Draw Management" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
type WinnerWithContact = LuckyDrawWinner & {
  participant: { full_name: string; side: "bride" | "groom"; normalized_mobile: string } | null;
};

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[40px_1fr] gap-4 border-b border-soft-border py-6 last:border-b-0">
      <span
        className={cn(
          "flex size-9 items-center justify-center rounded-full border text-numeral text-[18px]",
          done ? "border-muted-sage bg-muted-sage/10 text-[#5b634d]" : "border-champagne-gold text-muted-gold",
        )}
      >
        {done ? "✓" : n}
      </span>
      <div className="min-w-0">
        <h3 className="font-serif text-[22px] leading-tight text-dark-walnut">{title}</h3>
        <div className="mt-3">{children}</div>
      </div>
    </li>
  );
}

export default async function LuckyDrawPage({ searchParams }: Props) {
  const { supabase, profile } = await requireAdminPage();
  const isOwner = profile.role === "owner";
  const filters = parseParticipantFilters(await searchParams);
  const showingDeleted = filters.deleted === "deleted";

  const [statsRes, cfgRes, appRes, drawsRes, tzRes, participantsRes] = await Promise.all([
    supabase.rpc("admin_dashboard_stats"),
    supabase.from("lucky_draw_config").select("winner_count, eligibility_rule, event_id").single<LuckyDrawConfig>(),
    supabase.from("app_settings").select("*").single<AppSettings>(),
    supabase.from("lucky_draws").select("*").order("executed_at", { ascending: false }),
    supabase.from("wedding_settings").select("timezone").single(),
    listParticipants(supabase, filters),
  ]);

  const s = statsRes.data as DashboardStats | null;
  const cfg = cfgRes.data ?? {
    winner_count: LUCKY_DRAW_WINNER_COUNT,
    eligibility_rule: "all_registered" as const,
    event_id: null,
  };
  const app = appRes.data;
  const draws = (drawsRes.data as LuckyDraw[] | null) ?? [];
  const tz = (tzRes.data as { timezone: string } | null)?.timezone ?? "Asia/Kolkata";
  const completed = draws.find((d) => d.status === "completed") ?? null;
  const voided = draws.filter((d) => d.status === "voided");

  const winnerCount = cfg.winner_count || LUCKY_DRAW_WINNER_COUNT;
  const eligibilityRule = cfg.eligibility_rule ?? "all_registered";
  const eligible =
    s?.eligible_participants ??
    (s ? (eligibilityRule === "verified_only" ? s.total_verified : s.total_registered) : 0);
  const eligibleBride = s?.bride_eligible ?? s?.bride_registered ?? 0;
  const eligibleGroom = s?.groom_eligible ?? s?.groom_registered ?? 0;
  const registrationClosed = app ? !isRegistrationEffectiveOpen(app) : false;
  const deadlineMs = resolveDeadlineMs(app?.registration_deadline);
  const enough = eligible >= winnerCount && eligible > 0;

  let winners: WinnerWithContact[] = [];
  if (completed) {
    const { data } = await supabase
      .from("lucky_draw_winners")
      .select("*, participant:participants(full_name, side, normalized_mobile)")
      .eq("draw_id", completed.id)
      .order("winner_position");
    winners = (data as WinnerWithContact[] | null) ?? [];
  }
  const winnerParticipantIds = new Set(winners.map((w) => w.participant_id));

  const drawStatusLabel = completed
    ? "Completed"
    : !registrationClosed
      ? "Registration Open"
      : enough
        ? "Ready to Run"
        : `Needs ${winnerCount} Eligible`;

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
        description="Every active participant registered before 12 December 2026 at 12:00 AM IST is automatically eligible. Selecting RUN LUCKY DRAW chooses 3 random winners on the server and publishes them automatically to the homepage."
        actions={
          completed ? (
            <Badge tone="success">Completed {formatDateTimeInZone(completed.executed_at, tz)}</Badge>
          ) : (
            <Badge tone={registrationClosed && enough ? "success" : "warning"}>{drawStatusLabel}</Badge>
          )
        }
      />

      {/* 5 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Total Registered Participants" value={s?.total_registered ?? "—"} />
        <StatCard
          label="Eligible Participants"
          value={s ? eligible : "—"}
          tone="accent"
          hint={`${eligibleBride} Bride · ${eligibleGroom} Groom`}
        />
        <StatCard
          label="Registration Closing Date"
          value="12 Dec 2026"
          hint={`12:00 AM IST · ${registrationClosed ? "Closed" : "Open"}`}
        />
        <StatCard label="Lucky Draw Status" value={drawStatusLabel} />
        <StatCard
          label="Total Winners Selected"
          value={winners.length}
          tone={winners.length ? "accent" : "default"}
          hint={`Target: ${winnerCount} winners`}
        />
      </div>

      {/* Run Draw OR Completed Draw + Gift Collection Management */}
      {completed ? (
        <Panel
          title="Selected Lucky Draw Winners & Gift Collection"
          className="mt-6"
          description={`Draw ID #${completed.id.slice(0, 8).toUpperCase()} · Executed ${formatDateTimeInZone(completed.executed_at, tz)} · ${completed.eligible_count} eligible participants`}
          actions={
            <>
              <Link href="/admin/winners" className="inline-flex h-9 items-center rounded-[var(--radius-control)] border border-primary/70 px-4 text-[13px]">
                Full Winners View
              </Link>
              {isOwner ? (
                <ConfirmActionButton
                  action={voidDraw}
                  fields={{ id: completed.id }}
                  label="Void & Rerun"
                  title="Void this lucky draw?"
                  description="Correction only: the original draw result is kept permanently in history and audit logs, the public homepage announcement is hidden, and you may run a fresh draw."
                  tone="danger"
                  requireReason
                  reasonLabel="Reason for voiding"
                />
              ) : null}
            </>
          }
        >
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
              description="Winner names and positions automatically appear on the public homepage and /lucky-draw/winners when published. Private contact details are never exposed."
              confirmOn="Winners will appear publicly on the homepage and winners page."
              confirmOff="Public winner cards will be hidden and replaced with the announcement date."
            />
          </div>
        </Panel>
      ) : (
        <Panel title="Conduct Lucky Draw" className="mt-6">
          <ol>
            <Step n={1} title="Registration Closing Status" done={registrationClosed}>
              <p className="text-[14px] text-secondary-text">
                Registration automatically closes at 12 December 2026, 12:00 AM IST. You can also toggle registration manually below if closing early for testing or draw execution.
              </p>
              <div className="mt-2 max-w-[560px]">
                <ToggleSetting
                  settingKey="registration_open"
                  value={app?.registration_open ?? true}
                  label="Registration"
                  onLabel="Open"
                  offLabel="Closed"
                  confirmOff="Guests will no longer be able to register."
                  confirmOn="Guests will be able to register again (unless past deadline)."
                />
              </div>
            </Step>
            <Step n={2} title="Eligible Registered Participants" done={enough}>
              <p className="text-[14px] text-secondary-text">
                {eligible} eligible active participant{eligible === 1 ? "" : "s"} ({eligibleBride} Bride Side, {eligibleGroom} Groom Side).{" "}
                {!enough ? (
                  <span className="font-medium text-secondary">At least {winnerCount} eligible participants are required to run the draw.</span>
                ) : (
                  <span>No separate verification step is required.</span>
                )}
              </p>
            </Step>
            <Step n={3} title="Run Lucky Draw" done={false}>
              {isOwner ? (
                <ExecuteDrawButton
                  winnerCount={winnerCount}
                  rule={eligibilityRule}
                  eligible={eligible}
                  registrationClosed={registrationClosed}
                  disabled={!registrationClosed || !enough}
                />
              ) : (
                <p className="text-[14px] text-secondary-text">Only an authorized owner administrator can execute the draw.</p>
              )}
            </Step>
          </ol>
        </Panel>
      )}

      {/* Registered Participants Table inside Lucky Draw Management */}
      <Panel
        title={
          showingDeleted
            ? `${participantsRes.count} deleted participant${participantsRes.count === 1 ? "" : "s"}`
            : `${participantsRes.count} registered participant${participantsRes.count === 1 ? "" : "s"}`
        }
        description={
          showingDeleted
            ? "Soft-deleted participants are excluded from Lucky Draw eligibility and public winner announcements."
            : "Search by name or mobile number, sort by registration date, inspect details, or remove a participant from the Lucky Draw."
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
                  const isWinner = winnerParticipantIds.has(p.id);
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
                      <td className={`${cellTd} max-w-[155px] truncate text-secondary-text`} title={p.email}>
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
                            <Badge tone={isEligible ? "neutral" : "warning"}>
                              {isEligible ? "Eligible" : p.registration_status === "cancelled" ? "Cancelled" : "After Deadline"}
                            </Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className={`${cellTd} text-right whitespace-nowrap`}>
                        {showingDeleted ? (
                          <RestoreParticipantButton participant={p} />
                        ) : (
                          <DeleteParticipantButton participant={p} disabled={isWinner} />
                        )}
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
