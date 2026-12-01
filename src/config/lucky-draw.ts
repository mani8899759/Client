/**
 * Authoritative Lucky Draw registration deadline & winner announcement schedule.
 * All timestamps are evaluated strictly in Asia/Kolkata (IST, UTC+05:30).
 */

export const LUCKY_DRAW_TIMEZONE = "Asia/Kolkata" as const;

/**
 * Midnight at the beginning of 12 December 2026 in Asia/Kolkata (IST).
 * Equivalent UTC instant: 2026-12-11T18:30:00.000Z.
 */
export const LUCKY_DRAW_REGISTRATION_DEADLINE_ISO = "2026-12-12T00:00:00+05:30" as const;
export const LUCKY_DRAW_REGISTRATION_DEADLINE_MS = Date.parse(LUCKY_DRAW_REGISTRATION_DEADLINE_ISO);

/** Exact UI copy required for the registration deadline banner. */
export const LUCKY_DRAW_DEADLINE_HEADING = "REGISTRATION CLOSES: 12 DECEMBER 2026 AT 12:00 AM" as const;
export const LUCKY_DRAW_DEADLINE_SUPPORTING =
  "Complete your registration before the deadline to participate in the Lucky Draw." as const;

/** Exact UI copy required when registration is closed (manual or past deadline). */
export const LUCKY_DRAW_CLOSED_HEADING = "Registration Closed" as const;
export const LUCKY_DRAW_CLOSED_MESSAGE =
  "Lucky Draw registration is now closed. Thank you for your interest!" as const;

/** Exact UI copy required for winner announcement details. */
export const LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE = "Lucky Draw Winners Announcement" as const;
export const LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY = "13 December 2026 — 11:00 AM IST" as const;
export const LUCKY_DRAW_WINNER_ANNOUNCEMENT_LINE =
  "Winners will be announced on 13 December 2026 at 11:00 AM." as const;
export const LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL =
  "Winner results will be announced on 13 December 2026 at 11:00 AM IST." as const;

/** Exact UI copy required upon successful registration. */
export const LUCKY_DRAW_SUCCESS_HEADING = "Registration Successful!" as const;
export const LUCKY_DRAW_SUCCESS_SUBTITLE = "Thank you for registering for our Lucky Draw!" as const;
export const LUCKY_DRAW_SUCCESS_CLOSING = "Stay tuned and best wishes!" as const;

/**
 * Resolve the effective deadline instant in milliseconds (uses DB override when present,
 * falling back to 2026-12-12T00:00:00+05:30).
 */
export function resolveDeadlineMs(dbDeadlineIso?: string | null): number {
  if (dbDeadlineIso) {
    const parsed = Date.parse(dbDeadlineIso);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return LUCKY_DRAW_REGISTRATION_DEADLINE_MS;
}

/**
 * Returns true once the Asia/Kolkata registration deadline has been reached or passed.
 */
export function isRegistrationDeadlinePassed(now: Date = new Date(), dbDeadlineIso?: string | null): boolean {
  return now.getTime() >= resolveDeadlineMs(dbDeadlineIso);
}

/**
 * Registration is open only if the admin toggle is open AND the IST deadline has not passed.
 */
export function isRegistrationEffectiveOpen(
  app: { registration_open: boolean; registration_deadline?: string | null },
  now: Date = new Date(),
): boolean {
  return Boolean(app.registration_open) && !isRegistrationDeadlinePassed(now, app.registration_deadline);
}
