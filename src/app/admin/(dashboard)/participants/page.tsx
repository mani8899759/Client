import Link from "next/link";
import { requireAdminPage } from "@/lib/auth/admin";
import { AdminPageHeader, Pagination, Panel, StatCard } from "@/components/admin/ui";
import { ParticipantFilterBar, ParticipantTable } from "@/components/admin/ParticipantTable";
import { DeleteParticipantButton, RestoreParticipantButton } from "@/components/admin/DeleteParticipantButton";
import { ButtonLink } from "@/components/buttons/Button";
import { EmptyState, ErrorState } from "@/components/feedback/States";
import { ADMIN_PAGE_SIZE } from "@/config/site";
import { filtersToQuery, listParticipants, parseParticipantFilters } from "@/services/admin/participants";
import { cn } from "@/lib/utils/cn";
import type { DashboardStats } from "@/types/database";

export const metadata = { title: "Participants" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ParticipantsPage({ searchParams }: Props) {
  const { supabase } = await requireAdminPage();
  const filters = parseParticipantFilters(await searchParams);
  const showingDeleted = filters.deleted === "deleted";
  const [{ rows, count, error }, statsRes, tzRes, drawRes] = await Promise.all([
    listParticipants(supabase, filters),
    supabase.rpc("admin_dashboard_stats"),
    supabase.from("wedding_settings").select("timezone").single(),
    supabase.from("lucky_draws").select("id").eq("status", "completed").maybeSingle(),
  ]);
  const s = statsRes.data as DashboardStats | null;
  const tz = (tzRes.data as { timezone: string } | null)?.timezone ?? "Asia/Kolkata";
  const drawDone = !!drawRes.data;
  const pageCount = Math.max(1, Math.ceil(count / ADMIN_PAGE_SIZE));
  const exportQuery = filtersToQuery({ ...filters, page: 1 });
  const sep = exportQuery ? "&" : "?";

  const tabHref = (del: "" | "deleted") => `/admin/participants${filtersToQuery(filters, { deleted: del, page: 1 })}`;

  return (
    <>
      <AdminPageHeader
        eyebrow="Guests"
        title="Participants"
        description="Private guest registrations. Contact details are visible only to administrators."
        actions={
          <>
            <ButtonLink href={`/api/admin/participants/export${exportQuery}${sep}format=csv`} variant="primary" size="sm">
              Export CSV
            </ButtonLink>
            <ButtonLink href={`/api/admin/participants/export${exportQuery}${sep}format=xlsx`} variant="primary" size="sm">
              Export Excel
            </ButtonLink>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Active participants" value={s?.total_registered ?? count} href="/admin/participants" />
        <StatCard label="Verified" value={s?.total_verified ?? "—"} tone="accent" href="/admin/participants?verification=verified" />
        <StatCard label="Pending verification" value={s?.total_pending ?? "—"} href="/admin/participants?verification=pending" />
        <StatCard label="Deleted records" value={s?.total_deleted ?? 0} href="/admin/participants?deleted=deleted" />
      </div>
      <Panel
        title={showingDeleted ? `${count} deleted participant${count === 1 ? "" : "s"}` : `${count} participant${count === 1 ? "" : "s"}`}
        description={
          showingDeleted
            ? "Soft-deleted participants are excluded from active counts and the Lucky Draw. You can restore a record if needed."
            : "Exports include every record matching the current filters. Deleted records are excluded from Lucky Draw eligibility."
        }
        actions={
          <div className="flex rounded-[var(--radius-control)] border border-soft-border p-0.5" role="tablist" aria-label="Participant archive view">
            <Link
              href={tabHref("")}
              role="tab"
              aria-selected={!showingDeleted}
              className={cn(
                "rounded-[4px] px-3 py-1.5 text-[13px]",
                !showingDeleted ? "bg-dark-walnut text-soft-cream" : "text-secondary-text hover:text-dark-walnut",
              )}
            >
              Active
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
        <ParticipantFilterBar filters={filters} basePath="/admin/participants" />
        {error ? (
          <ErrorState title="Participants could not be loaded" />
        ) : rows.length ? (
          <>
            <ParticipantTable
              rows={rows}
              filters={filters}
              basePath="/admin/participants"
              timezone={tz}
              actions={(p) =>
                showingDeleted ? (
                  <RestoreParticipantButton participant={p} />
                ) : (
                  <DeleteParticipantButton participant={p} disabled={drawDone} />
                )
              }
            />
            <Pagination page={filters.page} pageCount={pageCount} makeHref={(p) => `/admin/participants${filtersToQuery(filters, { page: p })}`} />
          </>
        ) : (
          <EmptyState
            title={showingDeleted ? "No deleted participants" : "No participants found"}
            description={
              showingDeleted
                ? "Soft-deleted participants will appear here for audit and recovery."
                : filters.q || filters.side || filters.verification
                  ? "Try different filters."
                  : "Registrations will appear here."
            }
          />
        )}
      </Panel>
    </>
  );
}
