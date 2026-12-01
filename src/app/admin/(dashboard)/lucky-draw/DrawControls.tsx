"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { ASelect, AText } from "@/components/admin/fields";
import { Button } from "@/components/buttons/Button";
import { ConfirmationDialog } from "@/components/feedback/ConfirmationDialog";
import { useToast } from "@/components/feedback/Toast";
import { executeDraw, saveDrawConfig } from "./actions";
import type { EligibilityRule, LuckyDrawConfig, WeddingEvent } from "@/types/database";

export function DrawConfigForm({
  config,
  events,
  isOwner,
}: {
  config: LuckyDrawConfig;
  events: Pick<WeddingEvent, "id" | "name">[];
  isOwner: boolean;
}) {
  return (
    <ActionForm action={saveDrawConfig}>
      <div className="grid gap-5 sm:grid-cols-3">
        <AText name="winner_count" label="Number of winners (total)" type="number" min={1} max={500} defaultValue={String(config.winner_count)} required hint="Across both sides combined." />
        {isOwner ? (
          <ASelect
            name="eligibility_rule"
            label="Eligible pool"
            defaultValue={config.eligibility_rule}
            options={[
              { value: "verified_only", label: "Verified participants only (default)" },
              { value: "all_registered", label: "All registered participants" },
            ]}
            hint="Changing this is owner-only and audited."
          />
        ) : (
          <>
            <input type="hidden" name="eligibility_rule" value={config.eligibility_rule} />
            <AText
              name="rule_display"
              label="Eligible pool"
              value={config.eligibility_rule === "verified_only" ? "Verified participants only" : "All registered participants"}
              readOnly
              disabled
              hint="Only an owner can change this."
            />
          </>
        )}
        <ASelect
          name="event_id"
          label="Ceremony"
          defaultValue={config.event_id ?? ""}
          placeholder="Not linked"
          options={events.map((e) => ({ value: e.id, label: e.name }))}
          optionalLabel
        />
      </div>
      <div className="mt-5">
        <SubmitButton variant="primary">Save configuration</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ExecuteDrawButton({
  winnerCount,
  rule,
  eligible,
  registrationClosed,
  disabled,
}: {
  winnerCount: number;
  rule: EligibilityRule;
  eligible: number;
  registrationClosed: boolean;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const { notify } = useToast();
  const router = useRouter();

  const run = () => {
    const fd = new FormData();
    fd.set("expected_winner_count", String(winnerCount));
    fd.set("expected_rule", rule);
    start(async () => {
      const r = await executeDraw(null, fd);
      if (r) notify(r.message, r.ok ? "success" : "error");
      if (r?.ok) setOpen(false);
      router.refresh();
    });
  };

  return (
    <>
      <p className="text-[14px] text-secondary-text">
        {!registrationClosed
          ? "Registration is currently open. Close registration above (or wait until 12 December 2026 at 12:00 AM IST) before running the Lucky Draw."
          : eligible < winnerCount
            ? `At least ${winnerCount} eligible participants are required to conduct the Lucky Draw. Currently ${eligible} eligible.`
            : "Registration is closed and eligible participants are finalised. Click below to select 3 random winners and publish them to the homepage."}
      </p>
      <Button
        variant="filled"
        size="lg"
        className="mt-4 bg-[#8b1a1a]! text-[#fdf5e6]! hover:bg-[#721515]!"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <span aria-hidden>🎉 </span>RUN LUCKY DRAW
      </Button>
      <ConfirmationDialog
        open={open}
        title="Ready to Conduct the Lucky Draw?"
        description="Three winners will be randomly selected from the eligible registered participants."
        confirmLabel="Confirm & Run Lucky Draw"
        cancelLabel="Cancel"
        loading={pending}
        confirmDisabled={pending}
        onConfirm={run}
        onCancel={() => setOpen(false)}
      >
        <dl className="grid gap-2 rounded-[var(--radius-control)] border border-soft-border bg-soft-cream/70 p-4 text-[13px]">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-secondary-text">Total eligible participants</dt>
            <dd className="font-semibold text-dark-walnut tabular-nums">{eligible}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-secondary-text">Number of winners to be selected</dt>
            <dd className="font-semibold text-dark-walnut tabular-nums">{winnerCount}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-secondary-text">Registration closing status</dt>
            <dd className="font-semibold text-[#8b1a1a]">{registrationClosed ? "Closed" : "Open"}</dd>
          </div>
        </dl>
      </ConfirmationDialog>
    </>
  );
}
