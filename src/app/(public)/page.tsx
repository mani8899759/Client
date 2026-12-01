import { Hero } from "@/components/home/Hero";
import {
  EventsPreviewSection,
  GalleryPreviewSection,
  LuckyDrawCtaSection,
  StoryPreviewSection,
  VenuePreviewSection,
  WelcomeSection,
} from "@/components/home/Sections";
import { LuckyDrawWinnersSection } from "@/components/home/LuckyDrawWinnersSection";
import { WatchCelebrationLiveSection } from "@/components/home/WatchCelebrationLiveSection";
import { PhotoAccessSection } from "@/components/home/PhotoAccessSection";
import { OFFICIAL_LOGO } from "@/config/logo";
import { mediaUrl } from "@/lib/storage/media";
import { weddingSchedule } from "@/lib/utils/wedding";
import {
  getAppSettings,
  getEvents,
  getFeaturedGallery,
  getLiveStreams,
  getLocations,
  getPublicWinners,
  getStoryEntries,
  getWeddingSettings,
  pickFeaturedStream,
} from "@/services/content";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [wedding, app, story, events, gallery, streams, venues, winnersResult] = await Promise.all([
    getWeddingSettings(),
    getAppSettings(),
    getStoryEntries(),
    getEvents(),
    getFeaturedGallery(6),
    getLiveStreams(),
    getLocations(),
    getPublicWinners(),
  ]);

  const featuredStream = pickFeaturedStream(streams);
  const schedule = weddingSchedule(wedding);

  return (
    <>
      {/* 1. Homepage Hero with Manikanta & Sravika, Family Branding, date and live countdown */}
      <Hero wedding={wedding} app={app} />

      {/* 2. Welcome message & Family Branding */}
      <WelcomeSection wedding={wedding} />

      {/* 3. Our Story */}
      <StoryPreviewSection wedding={wedding} entries={story} />

      {/* 4. Wedding Events */}
      <EventsPreviewSection events={events} />

      {/* 5. Photo Gallery */}
      <GalleryPreviewSection media={gallery} />

      {/* 6. Wedding Venue / Locations and Get Directions */}
      <VenuePreviewSection wedding={wedding} venues={venues} />

      {/* 7. YouTube Live Wedding Video (shows official logo until YouTube URL is configured) */}
      {app.live_section_visible ? (
        <WatchCelebrationLiveSection
          stream={featuredStream}
          timezone={wedding.timezone}
          weddingDateLabel={schedule?.dateOnlyLabel ?? "December 13, 2026"}
          logoUrl={mediaUrl(wedding.logo_path) ?? OFFICIAL_LOGO.src}
          logoEnabled={wedding.logo_youtube_enabled !== false}
        />
      ) : null}

      {/* 8. Access Your Wedding Photos — NEW SECTION */}
      <PhotoAccessSection wedding={wedding} />

      {/* 9. Lucky Draw Winners (automatically updates when admin runs draw) */}
      <LuckyDrawWinnersSection result={winnersResult} timezone={wedding.timezone} />

      {/* 10. Win a Special Gift CTA section */}
      <LuckyDrawCtaSection app={app} wedding={wedding} />
    </>
  );
}
