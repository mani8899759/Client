import { describe, expect, it } from "vitest";
import {
  isRegistrationDeadlinePassed,
  isRegistrationEffectiveOpen,
  LUCKY_DRAW_ADMIN_GENERATED_HEADING,
  LUCKY_DRAW_ADMIN_GENERATED_MESSAGE,
  LUCKY_DRAW_ADMIN_PENDING_MESSAGE,
  LUCKY_DRAW_ANNOUNCEMENT_ISO,
  LUCKY_DRAW_ANNOUNCEMENT_MS,
  LUCKY_DRAW_CLOSED_HEADING,
  LUCKY_DRAW_CLOSED_MESSAGE,
  LUCKY_DRAW_DEADLINE_HEADING,
  LUCKY_DRAW_DEADLINE_SUPPORTING,
  LUCKY_DRAW_HOMEPAGE_PUBLISHED_SUBTITLE,
  LUCKY_DRAW_NOTICE_ATTENDANCE,
  LUCKY_DRAW_NOTICE_COLLECTION,
  LUCKY_DRAW_NOTICE_HEADING,
  LUCKY_DRAW_REGISTRATION_DEADLINE_ISO,
  LUCKY_DRAW_REGISTRATION_DEADLINE_MS,
  LUCKY_DRAW_SCHEDULED_DRAW_ISO,
  LUCKY_DRAW_SCHEDULED_DRAW_MS,
  LUCKY_DRAW_SUCCESS_CLOSING,
  LUCKY_DRAW_SUCCESS_HEADING,
  LUCKY_DRAW_SUCCESS_SUBTITLE,
  LUCKY_DRAW_SUCCESS_VENUE_NOTE,
  LUCKY_DRAW_VENUE_ANNOUNCEMENT_COPY,
  LUCKY_DRAW_VENUE_REQUEST_COPY,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_LINE,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_PENDING,
  LUCKY_DRAW_WINNER_COUNT,
} from "@/config/lucky-draw";

describe("Lucky Draw schedule, deadline & announcement constants", () => {
  it("converts all IST milestones to exact UTC instants", () => {
    // Operation A: Dec 12 12:00 AM IST = Dec 11 18:30 UTC
    expect(LUCKY_DRAW_REGISTRATION_DEADLINE_ISO).toBe("2026-12-12T00:00:00+05:30");
    expect(new Date(LUCKY_DRAW_REGISTRATION_DEADLINE_MS).toISOString()).toBe("2026-12-11T18:30:00.000Z");

    // Operation B: Dec 13 1:00 AM IST = Dec 12 19:30 UTC
    expect(LUCKY_DRAW_SCHEDULED_DRAW_ISO).toBe("2026-12-13T01:00:00+05:30");
    expect(new Date(LUCKY_DRAW_SCHEDULED_DRAW_MS).toISOString()).toBe("2026-12-12T19:30:00.000Z");

    // Operation C: Dec 13 10:00 AM IST = Dec 13 04:30 UTC
    expect(LUCKY_DRAW_ANNOUNCEMENT_ISO).toBe("2026-12-13T10:00:00+05:30");
    expect(new Date(LUCKY_DRAW_ANNOUNCEMENT_MS).toISOString()).toBe("2026-12-13T04:30:00.000Z");
  });

  it("stays open strictly before 12 Dec 2026 00:00:00 IST and closes automatically at/after", () => {
    const oneSecondBefore = new Date("2026-12-11T23:59:59+05:30");
    const exactDeadline = new Date("2026-12-12T00:00:00+05:30");
    const oneSecondAfter = new Date("2026-12-12T00:00:01+05:30");

    expect(isRegistrationDeadlinePassed(oneSecondBefore)).toBe(false);
    expect(isRegistrationEffectiveOpen({ registration_open: true }, oneSecondBefore)).toBe(true);

    expect(isRegistrationDeadlinePassed(exactDeadline)).toBe(true);
    expect(isRegistrationEffectiveOpen({ registration_open: true }, exactDeadline)).toBe(false);

    expect(isRegistrationDeadlinePassed(oneSecondAfter)).toBe(true);
    expect(isRegistrationEffectiveOpen({ registration_open: false }, oneSecondBefore)).toBe(false);
  });

  it("provides exact required deadline, closed, admin, homepage, and venue copy", () => {
    expect(LUCKY_DRAW_WINNER_COUNT).toBe(3);
    expect(LUCKY_DRAW_DEADLINE_HEADING).toBe("REGISTRATION CLOSES ON 12 DECEMBER 2026 AT 12:00 AM");
    expect(LUCKY_DRAW_DEADLINE_SUPPORTING).toBe(
      "Complete your registration before the deadline to participate in the Lucky Draw.",
    );
    expect(LUCKY_DRAW_CLOSED_HEADING).toBe("Registration Closed");
    expect(LUCKY_DRAW_CLOSED_MESSAGE).toBe(
      "Lucky Draw registration is now closed. Thank you for your participation!",
    );
    expect(LUCKY_DRAW_SUCCESS_HEADING).toBe("Registration Successful!");
    expect(LUCKY_DRAW_SUCCESS_SUBTITLE).toBe("Thank you for registering for our Lucky Draw!");
    expect(LUCKY_DRAW_SUCCESS_VENUE_NOTE).toBe(
      "Please be present at the wedding venue to participate in the celebration and collect your gift if selected.",
    );
    expect(LUCKY_DRAW_SUCCESS_CLOSING).toBe("Stay tuned and best wishes!");
    expect(LUCKY_DRAW_WINNER_ANNOUNCEMENT_LINE).toBe(
      "Three lucky winners will be announced on 13 December 2026 at 10:00 AM.",
    );
    expect(LUCKY_DRAW_WINNER_ANNOUNCEMENT_PENDING).toBe(
      "Three lucky winners will be announced on 13 December 2026 at 10:00 AM.",
    );
    expect(LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY).toBe("13 December 2026 — 10:00 AM IST");
    expect(LUCKY_DRAW_HOMEPAGE_PUBLISHED_SUBTITLE).toBe("Congratulations to our three Lucky Draw winners!");
    expect(LUCKY_DRAW_VENUE_ANNOUNCEMENT_COPY).toBe(
      "Congratulations! Please be present at Eco Villagio Resorts at 11:00 AM to collect your gift.",
    );
    expect(LUCKY_DRAW_VENUE_REQUEST_COPY).toBe(
      "Selected winners are requested to be present at Eco Villagio Resorts at 11:00 AM to collect their gifts.",
    );
    expect(LUCKY_DRAW_ADMIN_PENDING_MESSAGE).toBe(
      "Winner selection is scheduled for 13 December 2026 at 1:00 AM.",
    );
    expect(LUCKY_DRAW_ADMIN_GENERATED_HEADING).toBe("Lucky Draw Successfully Generated");
    expect(LUCKY_DRAW_ADMIN_GENERATED_MESSAGE).toBe(
      "Three winners have been randomly selected. Public announcement is scheduled for 10:00 AM.",
    );
    expect(LUCKY_DRAW_NOTICE_HEADING).toBe("Important Notice");
    expect(LUCKY_DRAW_NOTICE_ATTENDANCE).toContain("Lucky Draw announcement");
    expect(LUCKY_DRAW_NOTICE_COLLECTION).toBe("Selected winners must be present at the venue to collect their gifts.");
  });
});
