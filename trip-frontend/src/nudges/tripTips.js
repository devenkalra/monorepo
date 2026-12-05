/**
 * Declarative tips & nudges for the Trips app.
 *
 * The same registry powers:
 *  - Proactive inline banners (capped at 1 per screen load)
 *  - Pull-based beacons on subtle controls
 *  - The contextual ? Help Drawer (zero duplicate copy)
 */

export const TRIP_SCREEN_LABELS = {
  itinerary: 'Itinerary',
  ideas: 'Ideas',
  calendar: 'Calendar',
  table: 'Table',
  media: 'Media & Docs',
  report: 'Report',
};

export const TRIP_TIPS = [
  // --- ITINERARY ---
  {
    id: 'trips.itinerary.upcoming',
    screen: 'itinerary',
    priority: 5,
    bypassCooldown: true,
    when: (ctx) =>
      typeof ctx.hoursUntilStart === 'number' &&
      ctx.hoursUntilStart >= -12 &&
      ctx.hoursUntilStart <= 48,
    title: 'Your trip starts soon — grab a single offline PDF',
    body: 'Head to the Report tab to bundle your itinerary, confirmation codes, and attached PDFs into one printable document.',
    action: (ctx) => ({
      label: 'Open Report',
      onClick: () => ctx.navigateTo?.('report'),
    }),
  },
  {
    id: 'trips.itinerary.arrival',
    screen: 'itinerary',
    priority: 10,
    title: 'Organize by Legs → Days → Stops',
    body: 'Click any item to edit times, confirmation codes, or attachments in the side inspector. Use Map in the top bar to see your route.',
  },
  {
    id: 'trips.itinerary.second_stop',
    screen: 'itinerary',
    priority: 15,
    bypassCooldown: true,
    when: (ctx) => (ctx.maxStopsInDay || 0) >= 2,
    title: 'Tip: Track travel between stops',
    body: 'Add a Travel stop (flight, train, or drive) to track departure/arrival timezones and transit duration alongside your activities.',
  },
  {
    id: 'trips.itinerary.idle_ideas',
    screen: 'itinerary',
    priority: 30,
    idleAfterSec: 18,
    when: (ctx) => (ctx.scheduledCount || 0) === 0,
    title: 'Not sure which day yet? Start in Ideas',
    body: 'Use the Ideas tab to search Google Places, save photos and locations, and drag or move them onto days whenever you are ready.',
    action: (ctx) => ({
      label: 'Explore Ideas',
      onClick: () => ctx.navigateTo?.('ideas'),
    }),
  },

  // --- IDEAS ---
  {
    id: 'trips.ideas.search',
    screen: 'ideas',
    priority: 10,
    title: 'Save places with photos in one click',
    body: 'Search Google Places to pull in photos and locations directly into your Ideas grid. Click any card to browse photos or schedule it onto a day.',
  },

  // --- CALENDAR ---
  {
    id: 'trips.calendar.views',
    screen: 'calendar',
    priority: 10,
    title: 'Switch between Day, Week, and Month',
    body: 'Untimed stops stay in the collapsible Anytime row at the top of each day. Multi-timezone trips also get a timezone selector in the toolbar.',
  },

  // --- TABLE ---
  {
    id: 'trips.table.audit',
    screen: 'table',
    priority: 10,
    title: 'Spot gaps & bulk-edit your trip',
    body: 'Use the filter chips (Missing time, Missing location, Booked) to audit your schedule, select rows for bulk moves, or export to CSV.',
  },

  // --- MEDIA & DOCS ---
  {
    id: 'trips.media.modes',
    screen: 'media',
    priority: 10,
    title: 'All trip photos, maps, and PDFs in one place',
    body: 'Switch between Tile, List, and Carousel views. Uploaded PDFs and docs automatically appear inline in your printable Report.',
  },

  // --- REPORT ---
  {
    id: 'trips.report.customize',
    screen: 'report',
    priority: 10,
    title: 'Customize & save as a single PDF',
    body: 'Click Customize to toggle inline photos, embed full PDF pages, or switch layouts. Print / Save PDF automatically names the file after your trip.',
  },

  // --- PULL-BASED BEACON (always available in Help Drawer for Itinerary) ---
  {
    id: 'trips.map.beacon',
    screen: 'itinerary',
    variant: 'beacon',
    priority: 40,
    title: 'Interactive Trip Map',
    body: 'Open the Map anytime to view pins and routes for your whole trip, a specific leg, or a single day.',
  },
];

function addIsoDays(baseDate, offset) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Creates a rich, annotated 3-day sample trip via the live Trips API so
 * first-time users can explore Legs → Days → Stops, Stays, Calendar & Report.
 */
export async function createSampleTrip(api) {
  const start = new Date();
  start.setDate(start.getDate() + 14);
  const d1 = addIsoDays(start, 0);
  const d2 = addIsoDays(start, 1);
  const d3 = addIsoDays(start, 2);

  const trip = await api.json('/api/trips/trips/', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Weekend in Kyoto (Sample)',
      description:
        'A sample 3-day itinerary to explore Trips. Try clicking Map in the top bar, switching to Calendar or Table, or exporting a PDF from Report.',
      start_date: d1,
      end_date: d3,
      timezone: 'Asia/Tokyo',
      generate_days: true,
    }),
  });

  if (!trip?.id) return trip;

  // Fetch the created trip to get generated day IDs
  const full = await api.json(`/api/trips/trips/${trip.id}/`);
  const days = [...(full.days || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));

  // Create one Leg and assign all 3 days
  const leg = await api.json('/api/trips/legs/', {
    method: 'POST',
    body: JSON.stringify({
      trip: trip.id,
      name: 'Kyoto Historic District',
      location: 'Kyoto, Japan',
      timezone: 'Asia/Tokyo',
      notes: 'Base near Gion for easy morning walks to temples and evening dining.',
    }),
  });

  const dayTitles = [
    'Arrival & Gion Evening Walk',
    'Temples, Bamboo Grove & Tea',
    'Nishiki Market & Departure',
  ];

  for (let i = 0; i < days.length; i += 1) {
    await api.json(`/api/trips/days/${days[i].id}/`, {
      method: 'PATCH',
      body: JSON.stringify({
        leg: leg?.id || null,
        title: dayTitles[i] || `Day ${i + 1}`,
      }),
    });
  }

  // Add an overnight stay covering Nights 1 & 2
  if (days.length >= 2) {
    await api.json('/api/trips/lodgings/', {
      method: 'POST',
      body: JSON.stringify({
        trip: trip.id,
        name: 'Hotel The Mitsui Kyoto',
        address: '284 Nijoaburanokoji-cho, Nakagyo Ward, Kyoto',
        confirmation: 'KYOTO-4821',
        booking_status: 'confirmed',
        price: 680,
        currency: 'USD',
        notes: 'Check-in 3:00 PM. Onsen access included.',
        assigned_day_ids: [days[0].id, days[1].id],
      }),
    });
  }

  // Seed sample stops across the 3 days
  const sampleStops = [
    days[0] && {
      day: days[0].id,
      kind: 'travel',
      travel_mode: 'train',
      text: 'Shinkansen Nozomi to Kyoto Station',
      start_time: '13:30',
      duration_minutes: 135,
      loc: 'Tokyo Station',
      arrive_loc: 'Kyoto Station',
      confirmation: 'JR-9042',
      booking_status: 'confirmed',
      price: 95,
      currency: 'USD',
      description: 'Reserve right-side window seats (E) for Mt. Fuji views.',
    },
    days[0] && {
      day: days[0].id,
      kind: 'activity',
      text: 'Evening stroll through Hanamikoji & Pontocho Alley',
      start_time: '18:00',
      duration_minutes: 120,
      loc: 'Gion, Kyoto',
      description: 'Tip: Click this item to attach photos, maps, or restaurant notes.',
    },
    days[1] && {
      day: days[1].id,
      kind: 'activity',
      text: 'Fushimi Inari Taisha (early morning hike)',
      start_time: '07:30',
      duration_minutes: 150,
      loc: '68 Fukakusa Yabunouchicho, Fushimi Ward, Kyoto',
      description: 'Arrive before 8 AM to beat the crowds along the torii gates.',
    },
    days[1] && {
      day: days[1].id,
      kind: 'activity',
      text: 'Arashiyama Bamboo Grove & Tenryu-ji Garden',
      start_time: '13:00',
      duration_minutes: 180,
      loc: 'Arashiyama, Ukyo Ward, Kyoto',
      price: 12,
      currency: 'USD',
    },
    days[2] && {
      day: days[2].id,
      kind: 'activity',
      text: 'Nishiki Market Tasting Walk',
      start_time: '10:00',
      duration_minutes: 90,
      loc: 'Nishikikoji-dori, Nakagyo Ward, Kyoto',
      description: 'Try matcha soft serve, yuba, and freshly grilled skewers.',
    },
  ].filter(Boolean);

  for (const s of sampleStops) {
    await api.json('/api/trips/stops/', {
      method: 'POST',
      body: JSON.stringify({ trip: trip.id, ...s }),
    });
  }

  return trip;
}
