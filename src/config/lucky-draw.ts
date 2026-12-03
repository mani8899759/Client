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

/** Automatic random selection: 13 December 2026 at 1:00 AM IST (12 Dec 19:30 UTC). */
export const LUCKY_DRAW_SCHEDULED_DRAW_ISO = "2026-12-13T01:00:00+05:30" as const;
export const LUCKY_DRAW_SCHEDULED_DRAW_MS = Date.parse(LUCKY_DRAW_SCHEDULED_DRAW_ISO);

/** Automatic public homepage publication: 13 December 2026 at 10:00 AM IST (13 Dec 04:30 UTC). */
export const LUCKY_DRAW_ANNOUNCEMENT_ISO = "2026-12-13T10:00:00+05:30" as const;
export const LUCKY_DRAW_ANNOUNCEMENT_MS = Date.parse(LUCKY_DRAW_ANNOUNCEMENT_ISO);

/** Venue announcement & gift collection: 13 December 2026 at 11:00 AM IST (13 Dec 05:30 UTC). */
export const LUCKY_DRAW_VENUE_TIME_ISO = "2026-12-13T11:00:00+05:30" as const;

/** Exact UI copy required for the registration deadline banner. */
export const LUCKY_DRAW_DEADLINE_HEADING = "REGISTRATION CLOSES ON 12 DECEMBER 2026 AT 12:00 AM" as const;
export const LUCKY_DRAW_DEADLINE_DISPLAY = "12 December 2026 at 12:00 AM IST" as const;
export const LUCKY_DRAW_DEADLINE_SUPPORTING =
  "Complete your registration before the deadline to participate in the Lucky Draw." as const;

/** Exact UI copy required when registration is closed (manual or past deadline). */
export const LUCKY_DRAW_CLOSED_HEADING = "Registration Closed" as const;
export const LUCKY_DRAW_CLOSED_MESSAGE =
  "Lucky Draw registration is now closed. Thank you for your participation!" as const;

/** Exact UI copy required for winner announcement & venue gift collection details. */
export const LUCKY_DRAW_WINNER_COUNT = 3 as const;
export const LUCKY_DRAW_WINNER_ANNOUNCEMENT_TITLE = "Lucky Draw Winners Announcement" as const;
export const LUCKY_DRAW_WINNER_ANNOUNCEMENT_DISPLAY = "13 December 2026 — 10:00 AM IST" as const;
export const LUCKY_DRAW_WINNER_ANNOUNCEMENT_LINE =
  "Three lucky winners will be announced on 13 December 2026 at 10:00 AM." as const;
export const LUCKY_DRAW_WINNER_ANNOUNCEMENT_PENDING =
  "Three lucky winners will be announced on 13 December 2026 at 10:00 AM." as const;
export const LUCKY_DRAW_WINNER_ANNOUNCEMENT_FULL =
  "Three lucky winners will be announced on 13 December 2026 at 10:00 AM IST, with gifts presented at Eco Villagio Resorts at 11:00 AM." as const;

export const LUCKY_DRAW_HOMEPAGE_PUBLISHED_SUBTITLE = "Congratulations to our three Lucky Draw winners!" as const;
export const LUCKY_DRAW_VENUE_ANNOUNCEMENT_COPY =
  "Congratulations! Please be present at Eco Villagio Resorts at 11:00 AM to collect your gift." as const;
export const LUCKY_DRAW_VENUE_REQUEST_COPY =
  "Selected winners are requested to be present at Eco Villagio Resorts at 11:00 AM to collect their gifts." as const;

export const LUCKY_DRAW_ADMIN_PENDING_MESSAGE =
  "Winner selection is scheduled for 13 December 2026 at 1:00 AM." as const;
export const LUCKY_DRAW_ADMIN_GENERATED_HEADING = "Lucky Draw Successfully Generated" as const;
export const LUCKY_DRAW_ADMIN_GENERATED_MESSAGE =
  "Three winners have been randomly selected. Public announcement is scheduled for 10:00 AM." as const;

export const LUCKY_DRAW_VENUE_NAME = "Eco Villagio Resorts, Gummadavelly, Kandukur, Telangana, India" as const;
export const LUCKY_DRAW_VENUE_MAPS_URL =
  "https://maps.google.com?q=S.NO,%20132,%20Eco%20Villagio,%20Gummadavelly,%20Kandukur,%20Telangana,%20India" as const;

export const LUCKY_DRAW_NOTICE_HEADING = "Important Notice" as const;
export const LUCKY_DRAW_NOTICE_ATTENDANCE =
  "Registered participants are requested to be present at the wedding venue on 13 December 2026 at 11:00 AM for the Lucky Draw announcement." as const;
export const LUCKY_DRAW_NOTICE_COLLECTION =
  "Selected winners must be present at the venue to collect their gifts." as const;

/** Exact UI copy required upon successful registration. */
export const LUCKY_DRAW_SUCCESS_HEADING = "Registration Successful!" as const;
export const LUCKY_DRAW_SUCCESS_SUBTITLE = "Thank you for registering for our Lucky Draw!" as const;
export const LUCKY_DRAW_SUCCESS_VENUE_NOTE =
  "Please be present at the wedding venue to participate in the celebration and collect your gift if selected." as const;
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
