import { Award, CalendarClock, MapPin, Sparkles } from "lucide-react";
import { Container, Section } from "@/components/layout/Container";
import { Reveal } from "@/components/motion/Reveal";
import {
  LUCKY_DRAW_NOTICE_ATTENDANCE,
  LUCKY_DRAW_NOTICE_COLLECTION,
  LUCKY_DRAW_NOTICE_HEADING,
  LUCKY_DRAW_VENUE_MAPS_URL,
  LUCKY_DRAW_VENUE_NAME,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_PENDING,
} from "@/config/lucky-draw";
import { SIDE_LABEL } from "@/config/site";
import { formatInZone } from "@/lib/utils/datetime";
import type { PublicWinners } from "@/types/database";

export function LuckyDrawWinnersSection({
  result,
  timezone,
}: {
  result: PublicWinners;
  timezone: string;
}) {
  const winners = result.status === "announced" && Array.isArray(result.winners) ? result.winners : [];
  const announced = winners.length > 0;
  const announcedDate = result.announced_at
    ? formatInZone(result.announced_at, timezone, { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <Section labelledBy="homepage-winners-heading" className="bg-[#fdf5e6]/70">
      <Container width="wide">
        <div className="mx-auto max-w-[980px] rounded-[var(--radius-surface)] border-2 border-[#d4a843]/65 bg-[#fffcf7] px-6 py-10 shadow-[0_10px_36px_rgba(61,28,0,0.06)] sm:px-10 sm:py-12">
          <Reveal className="text-center">
            <p className="text-[12px] font-bold tracking-[0.18em] text-[#8b1a1a] uppercase">
              <span aria-hidden>🎉 </span>LUCKY DRAW WINNERS
            </p>
            <h2
              id="homepage-winners-heading"
              className="mt-3 font-[family-name:var(--font-playfair)] text-[32px] font-bold leading-tight text-[#3d1c00] sm:text-[42px]"
            >
              Lucky Draw Winners
            </h2>
            {announced ? (
              <>
                <p className="mt-2 font-[family-name:var(--font-serif)] text-[20px] italic text-[#8b1a1a] sm:text-[22px]">
                  Congratulations to our Lucky Draw winners!
                </p>
                <p className="mx-auto mt-2 max-w-[56ch] text-[15px] text-[#5c4033]">
                  Congratulations! These three guests have been selected in our wedding Lucky Draw.
                  {announcedDate ? ` Draw completed on ${announcedDate}.` : ""}
                </p>
              </>
            ) : (
              <p className="mx-auto mt-3 max-w-[54ch] font-[family-name:var(--font-serif)] text-[19px] text-[#5c4033] sm:text-[21px]">
                {LUCKY_DRAW_WINNER_ANNOUNCEMENT_PENDING}
              </p>
            )}
          </Reveal>

          {announced ? (
            <ol className="mt-9 grid gap-5 sm:grid-cols-3">
              {winners.map((w, i) => (
                <Reveal
                  as="li"
                  key={w.position}
                  delay={Math.min(i, 5) * 0.08}
                  className="relative flex flex-col justify-between overflow-hidden rounded-[14px] border-2 border-[#d4a843]/75 bg-gradient-to-b from-[#fffcf7] to-[#fdf5e6] p-6 text-center shadow-[0_6px_22px_rgba(139,26,26,0.06)]"
                >
                  <div>
                    <div className="mx-auto flex size-11 items-center justify-center rounded-full border border-[#d4a843] bg-[#fffcf7] text-[#8b1a1a]">
                      <Award className="size-5" aria-hidden />
                    </div>
                    <p className="mt-4 text-[11px] font-bold tracking-[0.16em] text-[#8b1a1a] uppercase">
                      Winner {w.position}
                    </p>
                    <h3 className="mt-2 font-[family-name:var(--font-playfair)] text-[21px] font-bold leading-snug text-[#3d1c00]">
                      Winner {w.position} — {w.display_name}
                    </h3>
                  </div>
                  <p className="mt-4 border-t border-[#d4a843]/30 pt-3 text-[12px] font-medium tracking-[0.08em] text-[#7b6a58] uppercase">
                    {SIDE_LABEL[w.side]}
                  </p>
                </Reveal>
              ))}
            </ol>
          ) : (
            <div className="mx-auto mt-8 max-w-[640px] rounded-[14px] border border-[#d4a843]/60 bg-[#fdf5e6]/80 px-6 py-6 text-center">
              <div className="mx-auto flex size-10 items-center justify-center rounded-full border border-[#d4a843]/70 bg-[#fffcf7] text-[#8b1a1a]">
                <Sparkles className="size-5" aria-hidden />
              </div>
              <p className="mt-3 text-[11px] font-bold tracking-[0.16em] text-[#8b1a1a] uppercase">
                Lucky Draw Announcement
              </p>
              <p className="mt-1.5 font-[family-name:var(--font-playfair)] text-[22px] font-semibold text-[#3d1c00]">
                {LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY}
              </p>
              <p className="mt-2 text-[14px] leading-relaxed text-[#5c4033]">
                {LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL}
              </p>
            </div>
          )}

          {/* Venue & Gift Collection Notice */}
          <div className="mt-9 grid gap-4 border-t border-[#d4a843]/35 pt-7 sm:grid-cols-2">
            <div className="rounded-[12px] border border-soft-border bg-soft-cream/70 p-4 text-[13px] text-[#5c4033]">
              <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-[#8b1a1a] uppercase">
                <CalendarClock className="size-3.5" aria-hidden />
                <span>Lucky Draw Announcement</span>
              </p>
              <p className="mt-1.5 font-medium text-[#3d1c00]">{LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL}</p>
              <p className="mt-2 flex items-start gap-1.5 text-[12px]">
                <MapPin className="mt-0.5 size-3.5 shrink-0 text-[#8b1a1a]" aria-hidden />
                <span>{LUCKY_DRAW_VENUE_NAME}</span>
              </p>
              <a
                href={LUCKY_DRAW_VENUE_MAPS_URL}
                target="_blank"
                rel="noreferrer noopener"
                className="mt-2 inline-block text-[12px] font-semibold text-[#8b1a1a] underline underline-offset-4"
              >
                Open Venue in Google Maps
              </a>
            </div>

            <div className="rounded-[12px] border border-[#d4a843]/55 bg-[#fdf5e6]/70 p-4 text-[13px] text-[#5c4033]">
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#8b1a1a] uppercase">
                {LUCKY_DRAW_NOTICE_HEADING}
              </p>
              <p className="mt-1.5 leading-relaxed">{LUCKY_DRAW_NOTICE_ATTENDANCE}</p>
              <p className="mt-1.5 font-semibold text-[#3d1c00]">{LUCKY_DRAW_NOTICE_COLLECTION}</p>
            </div>
          </div>
        </div>
      </Container>
    </Section>
  );
}
