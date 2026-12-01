import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/buttons/Button";
import { Reveal } from "@/components/motion/Reveal";
import {
  isRegistrationEffectiveOpen,
  LUCKY_DRAW_NOTICE_ATTENDANCE,
  LUCKY_DRAW_NOTICE_COLLECTION,
  LUCKY_DRAW_NOTICE_HEADING,
  LUCKY_DRAW_VENUE_MAPS_URL,
  LUCKY_DRAW_VENUE_NAME,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_PENDING,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE,
} from "@/config/lucky-draw";
import { SIDE_LABEL } from "@/config/site";
import { getAppSettings, getPublicWinners, getWeddingSettings } from "@/services/content";
import { formatInZone } from "@/lib/utils/datetime";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Lucky Draw Winners" };

/**
 * Public announcement. Shows only position, approved display name, side and
 * announcement date — data comes from get_public_winners(), which never
 * returns contact details.
 */
export default async function WinnersPage() {
  const [result, wedding, app] = await Promise.all([getPublicWinners(), getWeddingSettings(), getAppSettings()]);
  const announced = result.status === "announced" && (result.winners?.length ?? 0) > 0;
  const registrationOpen = isRegistrationEffectiveOpen(app);
  const date = formatInZone(result.announced_at, wedding.timezone, { day: "numeric", month: "long", year: "numeric" });

  return (
    <>
      <PageHeader
        align="center"
        eyebrow="🎉 Wedding Lucky Draw"
        title={announced ? "Congratulations to our Lucky Draw winners!" : LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE}
        intro={
          announced
            ? `Congratulations! These three guests have been selected in our wedding Lucky Draw.${date ? ` · Announced ${date}.` : ""}`
            : LUCKY_DRAW_WINNER_ANNOUNCEMENT_PENDING
        }
      />
      <section aria-label="Winners" className="pb-20 lg:pb-28">
        <Container width="default">
          {announced ? (
            <div className="space-y-8">
              <ol className="grid gap-5 sm:grid-cols-3">
                {result.winners!.map((w, i) => (
                  <Reveal
                    as="li"
                    key={w.position}
                    delay={Math.min(i, 5) * 0.05}
                    className="flex flex-col justify-between rounded-[var(--radius-surface)] border-2 border-[#d4a843]/70 bg-[#fffcf7] px-6 py-7 text-center shadow-[0_6px_22px_rgba(139,26,26,0.06)]"
                  >
                    <div>
                      <span className="text-[11px] font-bold tracking-[0.16em] text-[#8b1a1a] uppercase">
                        Winner {w.position}
                      </span>
                      <p className="mt-2 font-[family-name:var(--font-playfair)] text-[22px] font-bold text-[#3d1c00]">
                        Winner {w.position} — {w.display_name}
                      </p>
                    </div>
                    <p className="mt-4 border-t border-soft-border pt-3 text-meta text-secondary-text">{SIDE_LABEL[w.side]}</p>
                  </Reveal>
                ))}
              </ol>

              <div className="rounded-[var(--radius-surface)] border border-[#d4a843]/60 bg-[#fdf5e6]/80 p-6 text-center text-[14px] text-[#5c4033]">
                <p className="text-[11px] font-bold tracking-[0.14em] text-[#8b1a1a] uppercase">{LUCKY_DRAW_NOTICE_HEADING}</p>
                <p className="mt-2">{LUCKY_DRAW_NOTICE_COLLECTION}</p>
                <p className="mt-1 text-[13px]">
                  Venue: {LUCKY_DRAW_VENUE_NAME} ·{" "}
                  <a href={LUCKY_DRAW_VENUE_MAPS_URL} target="_blank" rel="noreferrer noopener" className="font-medium text-[#8b1a1a] underline underline-offset-4">
                    Google Maps
                  </a>
                </p>
              </div>
            </div>
          ) : (
            <Reveal className="mx-auto flex max-w-[600px] flex-col items-center text-center">
              <span aria-hidden className="block h-12 w-px bg-champagne-gold" />
              <div className="mt-6 w-full rounded-[var(--radius-control)] border border-champagne-gold/60 bg-soft-cream/80 px-6 py-5">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#8b1a1a] uppercase">
                  {LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE}
                </p>
                <p className="mt-1.5 font-serif text-[22px] text-dark-walnut">
                  {LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY}
                </p>
                <p className="mt-1.5 text-[14px] text-secondary-text">
                  {LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL}
                </p>
                <p className="mt-2 text-[13px] text-[#5c4033]">
                  Venue: {LUCKY_DRAW_VENUE_NAME}{" "}
                  <a href={LUCKY_DRAW_VENUE_MAPS_URL} target="_blank" rel="noreferrer noopener" className="font-medium text-[#8b1a1a] underline underline-offset-4">
                    Directions
                  </a>
                </p>
              </div>
              <div className="mt-4 w-full rounded-[var(--radius-control)] border border-[#d4a843]/50 bg-[#fffcf7] px-5 py-4 text-[13px] text-[#5c4033]">
                <p className="text-[11px] font-bold tracking-[0.14em] text-[#8b1a1a] uppercase">{LUCKY_DRAW_NOTICE_HEADING}</p>
                <p className="mt-1.5">{LUCKY_DRAW_NOTICE_ATTENDANCE}</p>
                <p className="mt-1 font-medium text-dark-walnut">{LUCKY_DRAW_NOTICE_COLLECTION}</p>
              </div>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                {registrationOpen ? (
                  <ButtonLink href="/register" variant="filled">
                    Register for Lucky Draw
                  </ButtonLink>
                ) : null}
                <ButtonLink href="/" variant="primary">
                  Back to Home
                </ButtonLink>
              </div>
            </Reveal>
          )}
        </Container>
      </section>
    </>
  );
}
