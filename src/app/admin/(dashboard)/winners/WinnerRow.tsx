"use client";

import { ActionForm, ConfirmActionButton, SubmitButton } from "@/components/admin/forms";
import { ASelect, AText } from "@/components/admin/fields";
import { Badge } from "@/components/admin/ui";
import { GIFT_STATUS_LABEL, LUCKY_DRAW_CLAIM_STATUS_OPTIONS, SIDE_LABEL } from "@/config/site";
import { formatDateTimeInZone } from "@/lib/utils/datetime";
import { markGiftCollected, updateWinner } from "./actions";
import type { GiftStatus, LuckyDrawWinner } from "@/types/database";

function badgeTone(status: GiftStatus): "success" | "danger" | "warning" | "neutral" | "dark" {
  switch (status) {
    case "delivered":
    case "present_at_venue":
      return "success";
    case "not_present":
      return "danger";
    case "pending_attendance":
    case "contacted":
      return "warning";
    case "replaced":
      return "dark";
    default:
      return "neutral";
  }
}

export function WinnerRow({
  winner: w,
  mobile,
  selectedAt,
  timezone = "Asia/Kolkata",
}: {
  winner: LuckyDrawWinner;
  mobile: string;
  selectedAt?: string;
  timezone?: string;
}) {
  const tone = badgeTone(w.gift_status);
  const statusOptions =
    w.gift_status === "pending" || w.gift_status === "contacted"
      ? [...LUCKY_DRAW_CLAIM_STATUS_OPTIONS, { value: w.gift_status, label: GIFT_STATUS_LABEL[w.gift_status] }]
      : [...LUCKY_DRAW_CLAIM_STATUS_OPTIONS];

  return (
    <li className="rounded-[var(--radius-control)] border border-soft-border bg-warm-ivory p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-4">
          <span className="text-numeral text-[34px] leading-none text-champagne-gold">{String(w.winner_position).padStart(2, "0")}</span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-gold uppercase">Winner {w.winner_position}</p>
              <Badge tone={w.selection_source === "replacement" ? "warning" : "neutral"}>
                {w.selection_source === "replacement" ? "Admin Replacement" : "Randomly Selected"}
              </Badge>
            </div>
            <p className="mt-0.5 text-[16px] font-medium text-dark-walnut">{w.participant?.full_name}</p>
            <p className="text-[13px] text-secondary-text">
              {w.participant ? SIDE_LABEL[w.participant.side] : ""}
              {mobile ? (
                <>
                  {" "}
                  ·{" "}
                  <a href={`tel:${mobile}`} className="tabular-nums underline-offset-2 hover:underline">
                    {mobile}
                  </a>
                </>
              ) : null}
            </p>
            {selectedAt ? (
              <p className="mt-1 text-[12px] text-secondary-text">
                Selected: {formatDateTimeInZone(selectedAt, timezone)}
              </p>
            ) : null}
            {w.status_updated_at ? (
              <p className="mt-0.5 text-[12px] text-secondary-text">
                Status updated: {formatDateTimeInZone(w.status_updated_at, timezone)}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={tone}>{GIFT_STATUS_LABEL[w.gift_status]}</Badge>
          {w.gift_status !== "delivered" ? (
            <ConfirmActionButton
              action={markGiftCollected}
              fields={{ id: w.id }}
              label="Mark Gift Collected"
              confirmLabel="Mark Gift Collected"
              title="Mark gift as collected?"
              description={`Confirm that ${w.participant?.full_name ?? `Winner ${w.winner_position}`} has collected their Lucky Draw gift at the venue.`}
              variant="primary"
              size="sm"
            />
          ) : null}
        </div>
      </div>

      <ActionForm action={updateWinner} className="mt-4 grid gap-3 sm:grid-cols-[200px_1fr_1fr_auto] sm:items-end">
        <input type="hidden" name="id" value={w.id} />
        <ASelect
          name="gift_status"
          label="Attendance & gift status"
          defaultValue={w.gift_status}
          options={statusOptions}
        />
        <AText name="public_display_name" label="Public display name" defaultValue={w.public_display_name} maxLength={80} />
        <AText name="gift_notes" label="Notes" defaultValue={w.gift_notes ?? ""} maxLength={500} optionalLabel />
        <SubmitButton variant="primary" className="h-12">
          Save
        </SubmitButton>
      </ActionForm>
    </li>
  );
}
