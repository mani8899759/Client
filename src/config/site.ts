export const PUBLIC_NAV = [
  { href: "/", label: "Home" },
  { href: "/story", label: "Our Story" },
  { href: "/events", label: "Events" },
  { href: "/gallery", label: "Gallery" },
  { href: "/locations", label: "Location" },
  { href: "/live", label: "Live" },
] as const;

export const PRIMARY_CTA = { href: "/register", label: "Win a Special Gift" } as const;

export const SIDE_LABEL = { bride: "Bride Side", groom: "Groom Side" } as const;
export const GENDER_LABEL = { male: "Male", female: "Female" } as const;
export const GIFT_STATUS_LABEL = {
  selected: "Selected",
  pending_attendance: "Pending Attendance",
  present_at_venue: "Present at Venue",
  not_present: "Not Present",
  replaced: "Replaced",
  delivered: "Gift Collected",
  pending: "Pending Collection",
  contacted: "Contacted",
} as const;

export const LUCKY_DRAW_CLAIM_STATUS_OPTIONS = [
  { value: "selected", label: "Selected" },
  { value: "pending_attendance", label: "Pending Attendance" },
  { value: "present_at_venue", label: "Present at Venue" },
  { value: "not_present", label: "Not Present" },
  { value: "replaced", label: "Replaced" },
  { value: "delivered", label: "Gift Collected" },
] as const;
export const STREAM_STATUS_LABEL = { upcoming: "Upcoming", live: "Live Now", ended: "Replay" } as const;

export const EVENT_TYPE_LABEL = {
  engagement: "Engagement",
  haldi: "Haldi",
  mehendi: "Mehendi",
  sangeet: "Sangeet",
  wedding: "Wedding",
  reception: "Reception",
  other: "Celebration",
} as const;

/** Placeholder labels used when the owner has not supplied content yet. Never invented details. */
export const PLACEHOLDER = {
  bride: "Bride",
  groom: "Groom",
  date: "Date to be announced",
} as const;

export const GALLERY_PAGE_SIZE = 24;
export const ADMIN_PAGE_SIZE = 25;

