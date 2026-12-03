"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/buttons/Button";
import { ConfirmationDialog } from "@/components/feedback/ConfirmationDialog";
import { useToast } from "@/components/feedback/Toast";
import { replaceWinner } from "@/app/admin/(dashboard)/lucky-draw/actions";
import { GIFT_STATUS_LABEL, SIDE_LABEL } from "@/config/site";
import { formatMobile } from "@/lib/validation/participant";
import type { LuckyDrawWinner, Participant } from "@/types/database";

export function MarkAsWinnerButton({
  drawId,
  candidate,
  currentWinners,
}: {
  drawId: string;
  candidate: Participant;
  currentWinners: LuckyDrawWinner[];
}) {
  const defaultSlot =
    currentWinners.find((w) => w.gift_status === "not_present" || w.gift_status === "replaced")?.winner_position ??
    currentWinners[0]?.winner_position ??
    1;

  const [open, setOpen] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState<number>(defaultSlot);
  const [reason, setReason] = useState("Original winner not present at venue");
  const [pending, start] = useTransition();
  const { notify } = useToast();
  const router = useRouter();

  const onConfirm = () => {
    const fd = new FormData();
    fd.set("draw_id", drawId);
    fd.set("winner_position", String(selectedPosition));
    fd.set("participant_id", candidate.id);
    fd.set("reason", reason.trim() || "Original winner not present at venue");

    start(async () => {
      const r = await replaceWinner(null, fd);
      if (r) notify(r.message, r.ok ? "success" : "error");
      if (r?.ok) {
        setOpen(false);
        router.refresh();
      }
    });
  };

  return (
    <>
      <Button
        variant="primary"
        size="sm"
        onClick={() => {
          setSelectedPosition(defaultSlot);
          setOpen(true);
        }}
      >
        Mark as Winner
      </Button>

      <ConfirmationDialog
        open={open}
        title="Select Replacement Winner?"
        description="Are you sure you want to mark this participant as a Lucky Draw winner?"
        confirmLabel="Confirm Replacement"
        cancelLabel="Cancel"
        loading={pending}
        confirmDisabled={pending || currentWinners.length === 0}
        onConfirm={onConfirm}
        onCancel={() => setOpen(false)}
      >
        <div className="space-y-4">
          <div className="rounded-[var(--radius-control)] border border-soft-border bg-soft-cream/70 p-3 text-[13px] text-dark-walnut">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-muted-gold uppercase">Replacement Candidate</p>
            <p className="mt-1 font-medium">{candidate.full_name}</p>
            <p className="text-secondary-text">
              {formatMobile(candidate.normalized_mobile)} · {SIDE_LABEL[candidate.side]}
            </p>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-[13px] font-medium text-dark-walnut">
              Which current winner should this participant replace?
            </legend>
            <div className="space-y-1.5">
              {currentWinners.map((w) => {
                const checked = selectedPosition === w.winner_position;
                return (
                  <label
                    key={w.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-control)] border px-3 py-2.5 text-[13px] transition-colors ${
                      checked ? "border-dark-walnut bg-soft-cream" : "border-soft-border bg-card-surface hover:border-champagne-gold"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="radio"
                        name={`replace-slot-${candidate.id}`}
                        value={w.winner_position}
                        checked={checked}
                        onChange={() => setSelectedPosition(w.winner_position)}
                      />
                      <span className="truncate font-medium text-dark-walnut">
                        Winner {w.winner_position} — {w.participant?.full_name ?? w.public_display_name}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] text-secondary-text">
                      {GIFT_STATUS_LABEL[w.gift_status]}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <label className="block text-[13px] text-dark-walnut">
            <span className="block font-medium">Reason for replacement</span>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              className="mt-1 h-10 w-full rounded-[var(--radius-control)] border border-soft-border bg-card-surface px-3 text-[13px] text-dark-walnut focus:border-primary focus:outline-none"
            />
          </label>
        </div>
      </ConfirmationDialog>
    </>
  );
}
