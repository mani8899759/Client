import { describe, expect, it } from "vitest";
import {
  isRegistrationDeadlinePassed,
  isRegistrationEffectiveOpen,
  LUCKY_DRAW_CLOSED_HEADING,
  LUCKY_DRAW_CLOSED_MESSAGE,
  LUCKY_DRAW_DEADLINE_HEADING,
  LUCKY_DRAW_DEADLINE_SUPPORTING,
  LUCKY_DRAW_REGISTRATION_DEADLINE_ISO,
  LUCKY_DRAW_REGISTRATION_DEADLINE_MS,
  LUCKY_DRAW_SUCCESS_CLOSING,
  LUCKY_DRAW_SUCCESS_HEADING,
  LUCKY_DRAW_SUCCESS_SUBTITLE,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL,
  LUCKY_DRAW_WINNER_ANNOUNCEMENT_LINE,
} from "@/config/lucky-draw";

describe("Lucky Draw registration deadline & messaging", () => {
  it("interprets 12 December 2026 at 12:00 AM IST as 2026-12-11T18:30:00.000Z (midnight beginning of Dec 12)", () => {
    expect(LUCKY_DRAW_REGISTRATION_DEADLINE_ISO).toBe("2026-12-12T00:00:00+05:30");
    expect(new Date(LUCKY_DRAW_REGISTRATION_DEADLINE_MS).toISOString()).toBe("2026-12-11T18:30:00.000Z");
  });

  it("stays open strictly before 12 Dec 2026 00:00:00 IST and closes automatically at/after", () => {
    const oneSecondBefore = new Date("2026-12-11T23:59:59+05:30");
    const exactDeadline = new Date("2026-12-12T00:00:00+05:30");
    const oneSecondAfter = new Date("2026-12-12T00:00:01+05:30");
    const laterSameDay = new Date("2026-12-12T12:00:00+05:30");

    expect(isRegistrationDeadlinePassed(oneSecondBefore)).toBe(false);
    expect(isRegistrationEffectiveOpen({ registration_open: true }, oneSecondBefore)).toBe(true);

    expect(isRegistrationDeadlinePassed(exactDeadline)).toBe(true);
    expect(isRegistrationEffectiveOpen({ registration_open: true }, exactDeadline)).toBe(false);

    expect(isRegistrationDeadlinePassed(oneSecondAfter)).toBe(true);
    expect(isRegistrationDeadlinePassed(laterSameDay)).toBe(true);
    expect(isRegistrationEffectiveOpen({ registration_open: false }, oneSecondBefore)).toBe(false);
  });

  it("provides exact required deadline, closed, success, and winner announcement copy", () => {
    expect(LUCKY_DRAW_DEADLINE_HEADING).toBe("REGISTRATION CLOSES: 12 DECEMBER 2026 AT 12:00 AM");
    expect(LUCKY_DRAW_DEADLINE_SUPPORTING).toBe(
      "Complete your registration before the deadline to participate in the Lucky Draw.",
    );
    expect(LUCKY_DRAW_CLOSED_HEADING).toBe("Registration Closed");
    expect(LUCKY_DRAW_CLOSED_MESSAGE).toBe(
      "Lucky Draw registration is now closed. Thank you for your interest!",
    );
    expect(LUCKY_DRAW_SUCCESS_HEADING).toBe("Registration Successful!");
    expect(LUCKY_DRAW_SUCCESS_SUBTITLE).toBe("Thank you for registering for our Lucky Draw!");
    expect(LUCKY_DRAW_SUCCESS_CLOSING).toBe("Stay tuned and best wishes!");
    expect(LUCKY_DRAW_WINNER_ANNOUNCEMENT_LINE).toBe(
      "Winners will be announced on 13 December 2026 at 11:00 AM.",
    );
    expect(LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY).toBe("13 December 2026 — 11:00 AM IST");
    expect(LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL).toBe(
      "Winner results will be announced on 13 December 2026 at 11:00 AM IST.",
    );
  });
});
