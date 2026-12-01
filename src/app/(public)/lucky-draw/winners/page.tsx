import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/buttons/Button";
import { Reveal } from "@/components/motion/Reveal";
import {
  isRegistrationEffectiveOpen,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE,
} from "@/config/lucky-draw";
import { SIDE_LABEL } from "@/config/site";
import { getAppSettings, getPublicWinners, getWeddingSettings } from "@/services/content";
import { formatInZone } from "@/lib/utils/datetime";

export const revalidate = 30;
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
        eyebrow="Wedding Lucky Draw"
        title={announced ? "Congratulations to our winners" : LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE}
        intro={
          announced
            ? `Drawn at random from every verified guest${date ? ` · Announced ${date}` : ""}.`
            : LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL
        }
      />
      <section aria-label="Winners" className="pb-20 lg:pb-28">
        <Container width="default">
          {announced ? (
            <ol className="grid gap-px overflow-hidden rounded-[var(--radius-control)] border border-soft-border bg-soft-border sm:grid-cols-2 lg:grid-cols-3">
              {result.winners!.map((w, i) => (
                <Reveal as="li" key={w.position} delay={Math.min(i, 10) * 0.05} className="flex items-center gap-6 bg-card-surface px-6 py-7 sm:px-8">
                  <span className="w-14 shrink-0 text-numeral text-[44px] leading-none text-champagne-gold">{String(w.position).padStart(2, "0")}</span>
                  <div className="min-w-0">
                    <p className="truncate font-serif text-[26px] leading-tight text-dark-walnut">{w.display_name}</p>
                    <p className="mt-1 text-meta text-secondary-text">{SIDE_LABEL[w.side]}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          ) : (
            <Reveal className="mx-auto flex max-w-[560px] flex-col items-center text-center">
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
              </div>
              <p className="mt-6 text-body text-secondary-text">
                Only guests who registered before the deadline and verified at the venue by scanning the event QR code are eligible.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                {registrationOpen ? (
                  <ButtonLink href="/register" variant="filled">
                    Register now
                  </ButtonLink>
                ) : null}
                <ButtonLink href="/verify" variant="primary">
                  Verify at the venue
                </ButtonLink>
              </div>
            </Reveal>
          )}
        </Container>
      </section>
    </>
  );
}
