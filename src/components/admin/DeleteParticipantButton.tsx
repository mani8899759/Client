"use client";

import { ConfirmActionButton } from "@/components/admin/forms";
import { deleteParticipant, restoreParticipant } from "@/app/admin/(dashboard)/participants/actions";
import { SIDE_LABEL } from "@/config/site";
import { formatMobile } from "@/lib/validation/participant";
import type { Participant } from "@/types/database";

export function DeleteParticipantButton({
  participant,
  disabled = false,
  variant = "ghost",
}: {
  participant: Participant;
  disabled?: boolean;
  variant?: "ghost" | "danger" | "primary";
}) {
  return (
    <ConfirmActionButton
      action={deleteParticipant}
      fields={{ id: participant.id }}
      label="Delete Participant"
      confirmLabel="Delete Participant"
      title="Delete this participant?"
      description={
        <div className="space-y-3">
          <p>Are you sure you want to remove this participant from the Lucky Draw?</p>
          <div className="rounded-[var(--radius-control)] border border-soft-border bg-soft-cream/70 p-3 text-[13px] text-dark-walnut">
            <p className="font-medium">{participant.full_name}</p>
            <p className="mt-0.5 text-secondary-text">
              {formatMobile(participant.normalized_mobile)} · {SIDE_LABEL[participant.side]}
            </p>
            {participant.email ? <p className="mt-0.5 truncate text-secondary-text">{participant.email}</p> : null}
          </div>
        </div>
      }
      tone="danger"
      variant={variant}
      size="sm"
      disabled={disabled}
      className={variant === "ghost" ? "text-secondary!" : undefined}
    />
  );
}

export function RestoreParticipantButton({
  participant,
  variant = "primary",
}: {
  participant: Participant;
  variant?: "ghost" | "primary";
}) {
  return (
    <ConfirmActionButton
      action={restoreParticipant}
      fields={{ id: participant.id }}
      label="Restore"
      confirmLabel="Restore Participant"
      title="Restore this participant?"
      description={`Restore ${participant.full_name} (${formatMobile(participant.normalized_mobile)}) to active Lucky Draw participants?`}
      variant={variant}
      size="sm"
    />
  );
}
