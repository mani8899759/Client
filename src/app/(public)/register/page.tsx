import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { Eyebrow } from "@/components/typography/Headings";
import { ButtonLink } from "@/components/buttons/Button";
import { Reveal } from "@/components/motion/Reveal";
import { RegistrationForm } from "@/components/forms/RegistrationForm";
import {
  isRegistrationEffectiveOpen,
  LUCKY_DRAW_CLOSED_HEADING,
  LUCKY_DRAW_CLOSED_MESSAGE,
  LUCKY_DRAW_DEADLINE_HEADING,
  LUCKY_DRAW_NOTICE_ATTENDANCE,
  LUCKY_DRAW_NOTICE_COLLECTION,
  LUCKY_DRAW_NOTICE_HEADING,
  LUCKY_DRAW_VENUE_MAPS_URL,
  LUCKY_DRAW_VENUE_NAME,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE,
} from "@/config/lucky-draw";
import { getAppSettings, getWeddingSettings } from "@/services/content";
import { coupleNames } from "@/lib/utils/names";
import { isServiceRoleConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Register", description: "Register for the wedding lucky draw." };

const STEPS = [
  "Register below before 12 December 2026 at 12:00 AM (IST) and choose Bride Side or Groom Side.",
  "Your completed registration enters the Lucky Draw automatically — no OTP or extra verification required.",
  "Three lucky winners will be selected automatically on 13 December 2026 at 1:00 AM IST and announced on the homepage at 10:00 AM IST.",
  "Selected winners are requested to be present at Eco Villagio Resorts at 11:00 AM to collect their gifts.",
];

export default async function RegisterPage() {
  const [app, wedding] = await Promise.all([getAppSettings(), getWeddingSettings()]);
  const names = coupleNames(wedding);
  const serviceReady = isServiceRoleConfigured();
  const available = serviceReady && isRegistrationEffectiveOpen(app);

  return (
    <section className="pt-12 pb-20 sm:pt-16 lg:pt-24 lg:pb-28">
      <Container width="wide">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          <Reveal className="lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              <Eyebrow>Wedding Lucky Draw</Eyebrow>
              <h1 className="mt-5 text-display text-balance text-dark-walnut">Join the celebration</h1>
              <p className="mt-6 text-body text-secondary-text">
                Register as a guest of {names.joined}&apos;s wedding celebration. Each guest can register once.
              </p>

              <div className="mt-6 rounded-[var(--radius-control)] border border-champagne-gold/60 bg-soft-cream/80 p-4">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-[#8b1a1a] uppercase">
                  {LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE}
                </p>
                <p className="mt-1 font-serif text-[18px] text-dark-walnut">
                  {LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY}
                </p>
                <p className="mt-1 text-[13px] text-secondary-text">
                  {LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL}
                </p>
                <p className="mt-2 text-[12px] text-[#5c4033]">
                  Venue: {LUCKY_DRAW_VENUE_NAME}{" "}
                  <a
                    href={LUCKY_DRAW_VENUE_MAPS_URL}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-medium text-[#8b1a1a] underline underline-offset-2"
                  >
                    Directions
                  </a>
                </p>
              </div>

              <div className="mt-4 rounded-[var(--radius-control)] border border-[#d4a843]/50 bg-[#fffcf7] p-4 text-[13px] text-[#5c4033]">
                <p className="text-[11px] font-bold tracking-[0.14em] text-[#8b1a1a] uppercase">{LUCKY_DRAW_NOTICE_HEADING}</p>
                <p className="mt-1.5 leading-relaxed">{LUCKY_DRAW_NOTICE_ATTENDANCE}</p>
                <p className="mt-1 font-medium text-dark-walnut">{LUCKY_DRAW_NOTICE_COLLECTION}</p>
              </div>

              <ol className="mt-8 border-t border-soft-border">
                {STEPS.map((s, i) => (
                  <li key={s} className="flex gap-5 border-b border-soft-border py-4">
                    <span className="text-numeral text-[20px] leading-6 text-champagne-gold">{String(i + 1).padStart(2, "0")}</span>
                    <span className="text-support text-secondary-text">{s}</span>
                  </li>
                ))}
              </ol>
            </div>
          </Reveal>

          <div className="min-w-0 lg:col-span-7 lg:col-start-6">
            {available ? (
              <RegistrationForm
                consentText={app.consent_text}
                coupleLabel={names.joined}
                deadlineIso={app.registration_deadline}
              />
            ) : (
              <div className="rounded-[var(--radius-surface)] border-2 border-[#d4a843]/60 bg-[#fffcf7] p-8 text-center shadow-[0_8px_30px_rgba(61,28,0,0.06)] sm:p-12">
                <span aria-hidden className="mx-auto block h-12 w-px bg-champagne-gold" />
                <p className="mt-6 text-[11px] font-semibold tracking-[0.18em] text-[#8b1a1a] uppercase">
                  {LUCKY_DRAW_DEADLINE_HEADING} (IST)
                </p>
                <h2 className="mt-3 text-h1 text-dark-walnut">{LUCKY_DRAW_CLOSED_HEADING}</h2>
                <p className="mx-auto mt-4 max-w-[44ch] text-body text-secondary-text">
                  {!serviceReady && app.registration_open
                    ? "Registration is not available at the moment. Please try again later."
                    : LUCKY_DRAW_CLOSED_MESSAGE}
                </p>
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
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}
