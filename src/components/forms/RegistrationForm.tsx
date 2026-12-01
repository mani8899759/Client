"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarClock, Check, Sparkles } from "lucide-react";
import { Button, ButtonLink } from "@/components/buttons/Button";
import { Checkbox, FormMessage, TextArea, TextInput } from "@/components/forms/Fields";
import {
  isRegistrationDeadlinePassed,
  LUCKY_DRAW_CLOSED_HEADING,
  LUCKY_DRAW_CLOSED_MESSAGE,
  LUCKY_DRAW_DEADLINE_HEADING,
  LUCKY_DRAW_DEADLINE_SUPPORTING,
  LUCKY_DRAW_NOTICE_ATTENDANCE,
  LUCKY_DRAW_NOTICE_COLLECTION,
  LUCKY_DRAW_NOTICE_HEADING,
  LUCKY_DRAW_SUCCESS_CLOSING,
  LUCKY_DRAW_SUCCESS_HEADING,
  LUCKY_DRAW_SUCCESS_SUBTITLE,
  LUCKY_DRAW_SUCCESS_VENUE_NOTE,
  LUCKY_DRAW_VENUE_MAPS_URL,
  LUCKY_DRAW_VENUE_NAME,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_LINE,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE,
} from "@/config/lucky-draw";
import { SIDE_LABEL } from "@/config/site";
import { fieldErrorsOf, registrationSchema, type FieldErrors } from "@/lib/validation/participant";
import { cn } from "@/lib/utils/cn";
import type { Side } from "@/types/database";

type Values = {
  fullName: string;
  mobile: string;
  email: string;
  gender: "" | "male" | "female";
  address: string;
  side: "" | Side;
  consent: boolean;
  website: string;
};

const EMPTY: Values = { fullName: "", mobile: "", email: "", gender: "", address: "", side: "", consent: false, website: "" };

function newRequestId() {
  return crypto.randomUUID();
}

function SideOption({
  value,
  selected,
  onSelect,
  description,
}: {
  value: Side;
  selected: boolean;
  onSelect: (v: Side) => void;
  description: string;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer flex-col rounded-[var(--radius-surface)] border p-5 transition-[border-color,background-color,box-shadow] duration-300 sm:p-6",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary",
        selected ? "border-dark-walnut bg-soft-cream shadow-[var(--shadow-soft)]" : "border-soft-border bg-card-surface hover:border-champagne-gold",
      )}
    >
      <input type="radio" name="side" value={value} checked={selected} onChange={() => onSelect(value)} className="sr-only" />
      <span className="flex items-start justify-between gap-3">
        <span className="font-serif text-[26px] leading-tight text-dark-walnut">{SIDE_LABEL[value]}</span>
        <span
          aria-hidden
          className={cn(
            "mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
            selected ? "border-dark-walnut bg-dark-walnut text-soft-cream" : "border-muted-gold",
          )}
        >
          {selected ? <Check className="size-3" strokeWidth={2} /> : null}
        </span>
      </span>
      <span className="mt-2 text-[13px] text-secondary-text">{description}</span>
    </label>
  );
}

export function RegistrationForm({
  consentText,
  coupleLabel: _coupleLabel,
  deadlineIso,
}: {
  consentText: string;
  coupleLabel: string;
  deadlineIso?: string | null;
}) {
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ name: string; side: Side } | null>(null);
  const [closed, setClosed] = useState(() => isRegistrationDeadlinePassed(new Date(), deadlineIso));
  const [requestId, setRequestId] = useState(newRequestId);
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (closed) return;
    const check = () => {
      if (isRegistrationDeadlinePassed(new Date(), deadlineIso)) {
        setClosed(true);
      }
    };
    const timer = window.setInterval(check, 15_000);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [closed, deadlineIso]);

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const err = (k: keyof Values) => errors[k]?.[0] ?? null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current) return; // guards against double-clicks
    if (isRegistrationDeadlinePassed(new Date(), deadlineIso)) {
      setClosed(true);
      return;
    }
    setFormError(null);

    const payload = { ...values, requestId, gender: values.gender || undefined, side: values.side || undefined };
    const parsed = registrationSchema.safeParse(payload);
    if (!parsed.success) {
      const fe = fieldErrorsOf(parsed.error);
      setErrors(fe);
      const first = Object.keys(fe).find((k) => fe[k]?.length);
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      let res: Response | null = null;
      // One automatic retry on network failure; the same requestId keeps it idempotent.
      for (let attempt = 0; attempt < 2 && !res; attempt += 1) {
        try {
          res = await fetch("/api/registration", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
        } catch {
          if (attempt === 1) throw new Error("network");
        }
      }
      const data = (await res!.json().catch(() => ({}))) as {
        name?: string;
        side?: Side;
        error?: string;
        closed?: boolean;
        fieldErrors?: FieldErrors;
      };
      if (res!.ok && data.name && data.side) {
        setDone({ name: data.name, side: data.side });
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        return;
      }
      if (res!.status === 403 && data.closed) {
        setClosed(true);
        return;
      }
      if (data.fieldErrors) setErrors(data.fieldErrors);
      setFormError(data.error ?? "We could not complete your registration. Please try again.");
    } catch {
      setFormError("You appear to be offline. Check your connection and try again — your details are still here.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 0.61, 0.36, 1] }}
        className="rounded-[var(--radius-surface)] border-2 border-[#d4a843]/70 bg-[#fffcf7] p-7 shadow-[0_10px_32px_rgba(139,26,26,0.08)] sm:p-11"
        role="status"
      >
        <div className="flex size-12 items-center justify-center rounded-full border border-[#d4a843] bg-[#fdf5e6] text-[#8b1a1a]">
          <Check className="size-6" strokeWidth={2} aria-hidden />
        </div>
        <h2 className="mt-6 font-[family-name:var(--font-playfair)] text-[28px] font-bold text-[#3d1c00] sm:text-[36px]">
          <span aria-hidden className="text-[#8b1a1a]">✓ </span>
          {LUCKY_DRAW_SUCCESS_HEADING}
        </h2>
        <p className="mt-3 text-[17px] font-medium text-[#5c4033]">{LUCKY_DRAW_SUCCESS_SUBTITLE}</p>

        <div className="mt-6 rounded-[12px] border border-[#d4a843] bg-[#fdf5e6] px-5 py-4 text-[#3d1c00]">
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-[#8b1a1a] uppercase">
            <Sparkles className="size-3.5 text-[#8b1a1a]" aria-hidden />
            <span>{LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE}</span>
          </div>
          <p className="mt-1.5 font-[family-name:var(--font-playfair)] text-[18px] font-semibold text-[#3d1c00] sm:text-[20px]">
            {LUCKY_DRAW_WINNER_ANNOUNCEMENT_LINE}
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#5c4033]">{LUCKY_DRAW_SUCCESS_VENUE_NOTE}</p>
        </div>

        <p className="mt-5 font-[family-name:var(--font-serif)] text-[18px] italic text-[#8b1a1a]">
          {LUCKY_DRAW_SUCCESS_CLOSING}
        </p>

        <dl className="mt-7 grid gap-px overflow-hidden rounded-[var(--radius-control)] border border-soft-border bg-soft-border sm:grid-cols-2">
          <div className="bg-soft-cream px-5 py-4">
            <dt className="text-meta text-secondary-text">Guest</dt>
            <dd className="mt-1 font-serif text-[24px] text-dark-walnut">{done.name}</dd>
          </div>
          <div className="bg-soft-cream px-5 py-4">
            <dt className="text-meta text-secondary-text">Side</dt>
            <dd className="mt-1 font-serif text-[24px] text-dark-walnut">{SIDE_LABEL[done.side]}</dd>
          </div>
        </dl>

        <div className="mt-7 border-l-2 border-champagne-gold pl-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#8b1a1a] uppercase">{LUCKY_DRAW_NOTICE_HEADING}</p>
          <p className="mt-2 text-body text-dark-walnut">{LUCKY_DRAW_NOTICE_ATTENDANCE}</p>
          <p className="mt-1 text-[14px] font-medium text-[#5c4033]">{LUCKY_DRAW_NOTICE_COLLECTION}</p>
          <p className="mt-2 text-[13px] text-secondary-text">
            Venue: {LUCKY_DRAW_VENUE_NAME}{" "}
            <a
              href={LUCKY_DRAW_VENUE_MAPS_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="font-medium text-[#8b1a1a] underline underline-offset-2"
            >
              View Google Maps
            </a>
          </p>
        </div>

        <div className="mt-9 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/" variant="filled">
            Back to the wedding
          </ButtonLink>
          <ButtonLink href="/lucky-draw/winners" variant="primary">
            View winner announcement details
          </ButtonLink>
          <Button
            variant="ghost"
            onClick={() => {
              setValues(EMPTY);
              setErrors({});
              setRequestId(newRequestId());
              setDone(null);
            }}
          >
            Register another guest
          </Button>
        </div>
      </motion.div>
    );
  }

  if (closed) {
    return (
      <div
        className="rounded-[var(--radius-surface)] border-2 border-[#d4a843]/60 bg-[#fffcf7] p-8 text-center shadow-[0_8px_30px_rgba(61,28,0,0.06)] sm:p-12"
        role="status"
      >
        <span aria-hidden className="mx-auto block h-12 w-px bg-champagne-gold" />
        <p className="mt-6 text-[11px] font-semibold tracking-[0.18em] text-[#8b1a1a] uppercase">
          {LUCKY_DRAW_DEADLINE_HEADING} (IST)
        </p>
        <h2 className="mt-3 text-h1 text-dark-walnut">{LUCKY_DRAW_CLOSED_HEADING}</h2>
        <p className="mx-auto mt-4 max-w-[44ch] text-body text-secondary-text">{LUCKY_DRAW_CLOSED_MESSAGE}</p>
        <div className="mx-auto mt-6 max-w-[42ch] rounded-[var(--radius-control)] border border-[#d4a843]/50 bg-[#fdf5e6] px-5 py-3.5 text-[13px] text-dark-walnut">
          <p className="font-semibold text-[#8b1a1a]">{LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE}</p>
          <p className="mt-1 text-secondary-text">{LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL}</p>
        </div>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <ButtonLink href="/lucky-draw/winners" variant="filled">
            Lucky draw winners
          </ButtonLink>
          <ButtonLink href="/" variant="primary">
            Back to home
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Prominent Registration Deadline Announcement Banner */}
      <div
        role="note"
        aria-label="Lucky Draw Registration Deadline"
        className="rounded-[var(--radius-surface)] border-2 border-[#d4a843]/75 bg-gradient-to-br from-[#fffcf7] via-[#fdf5e6] to-[#f7ebd4] p-5 shadow-[0_6px_24px_rgba(139,26,26,0.07)] sm:p-6"
      >
        <div className="flex items-start gap-3.5">
          <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full border border-[#d4a843]/70 bg-[#fffcf7] text-[#8b1a1a]">
            <CalendarClock className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-bold tracking-[0.14em] text-[#8b1a1a] uppercase sm:text-[13px]">
              {LUCKY_DRAW_DEADLINE_HEADING}
            </p>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[#5c4033] sm:text-[15px]">
              {LUCKY_DRAW_DEADLINE_SUPPORTING}
            </p>
            <p className="mt-2 text-[12px] font-medium text-[#7b6a58]">
              {LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL}
            </p>
          </div>
        </div>
      </div>

      <form
        ref={formRef}
        onSubmit={submit}
        noValidate
        className="rounded-[var(--radius-surface)] border border-soft-border bg-card-surface p-6 sm:p-10"
        aria-describedby={formError ? "registration-error" : undefined}
      >
      <fieldset>
        <legend className="text-meta text-muted-gold">I am a guest of the</legend>
        <div className="mt-4 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-invalid={err("side") ? true : undefined}>
          <SideOption value="bride" selected={values.side === "bride"} onSelect={(v) => set("side", v)} description="Family and friends of the bride" />
          <SideOption value="groom" selected={values.side === "groom"} onSelect={(v) => set("side", v)} description="Family and friends of the groom" />
        </div>
        {err("side") ? (
          <p role="alert" className="mt-2 text-[13px] text-secondary">
            {err("side")}
          </p>
        ) : (
          <p className="mt-2 text-[13px] text-secondary-text">Your side cannot be changed after registration.</p>
        )}
      </fieldset>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        <TextInput
          label="Full name"
          name="fullName"
          autoComplete="name"
          required
          maxLength={120}
          value={values.fullName}
          onChange={(e) => set("fullName", e.target.value)}
          error={err("fullName")}
          className="sm:col-span-2"
        />
        <TextInput
          label="Mobile number"
          name="mobile"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          required
          maxLength={20}
          placeholder="98765 43210"
          value={values.mobile}
          onChange={(e) => set("mobile", e.target.value)}
          error={err("mobile")}
          hint="Use this number to verify at the venue."
        />
        <TextInput
          label="Email address"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={254}
          value={values.email}
          onChange={(e) => set("email", e.target.value)}
          error={err("email")}
        />

        <fieldset className="sm:col-span-2">
          <legend className="text-support text-dark-walnut">
            Gender<span className="text-secondary" aria-hidden> *</span>
          </legend>
          <div className="mt-2 flex gap-3" role="radiogroup">
            {(["female", "male"] as const).map((g) => (
              <label
                key={g}
                className={cn(
                  "flex h-12 flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border text-[15px] transition-colors sm:flex-none sm:px-10",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary",
                  values.gender === g ? "border-dark-walnut bg-dark-walnut text-soft-cream" : "border-soft-border bg-card-surface text-dark-walnut hover:border-champagne-gold",
                )}
              >
                <input type="radio" name="gender" value={g} checked={values.gender === g} onChange={() => set("gender", g)} className="sr-only" />
                {g === "female" ? "Female" : "Male"}
              </label>
            ))}
          </div>
          {err("gender") ? (
            <p role="alert" className="mt-2 text-[13px] text-secondary">
              {err("gender")}
            </p>
          ) : null}
        </fieldset>

        <TextArea
          label="Address"
          name="address"
          autoComplete="street-address"
          required
          maxLength={500}
          rows={3}
          value={values.address}
          onChange={(e) => set("address", e.target.value)}
          error={err("address")}
          className="sm:col-span-2"
        />

        {/* Honeypot — hidden from people and assistive technology. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" name="website" value={values.website} onChange={(e) => set("website", e.target.value)} />
          </label>
        </div>

        <Checkbox
          name="consent"
          checked={values.consent}
          onChange={(e) => set("consent", e.target.checked)}
          error={err("consent")}
          label={consentText}
          className="sm:col-span-2"
        />

        <div className="rounded-[var(--radius-control)] border border-[#d4a843]/55 bg-[#fffcf7] px-4 py-3.5 text-[13px] text-[#5c4033] sm:col-span-2">
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#8b1a1a] uppercase">{LUCKY_DRAW_NOTICE_HEADING}</p>
          <p className="mt-1">{LUCKY_DRAW_NOTICE_ATTENDANCE}</p>
          <p className="mt-1 font-medium text-dark-walnut">{LUCKY_DRAW_NOTICE_COLLECTION}</p>
        </div>
      </div>

      {formError ? (
        <div id="registration-error" className="mt-8">
          <FormMessage tone="error">{formError}</FormMessage>
        </div>
      ) : null}

      <div className="mt-10 flex flex-col gap-4 border-t border-soft-border pt-8 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-secondary-text">Your details are private and never shown publicly.</p>
        <Button type="submit" variant="filled" size="lg" loading={submitting} className="w-full sm:w-auto">
          {submitting ? "Registering…" : "Complete registration"}
        </Button>
      </div>
    </form>
    </div>
  );
}
