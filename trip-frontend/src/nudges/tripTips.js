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
 * Creates a rich, annotated 2-leg, 6-day sample trip via the live Trips API so
 * first-time users can explore Legs → Days → Stops, Food, Travel, Stays, Ideas,
 * Calendar, Table, Map & Report right away.
 */
export async function createSampleTrip(api) {
  const start = new Date();
  start.setDate(start.getDate() + 14);
  const d1 = addIsoDays(start, 0);
  const d6 = addIsoDays(start, 5);

  const trip = await api.json('/api/trips/trips/', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Japan Highlights: Tokyo & Kyoto (Sample)',
      description:
        'A sample 2-leg, 6-day itinerary to explore Trips. Try opening Map, switching to Calendar or Table, editing inline, or exporting a PDF from Report.',
      start_date: d1,
      end_date: d6,
      timezone: 'Asia/Tokyo',
      generate_days: true,
    }),
  });

  if (!trip?.id) return trip;

  const full = await api.json(`/api/trips/trips/${trip.id}/`);
  const days = [...(full.days || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));

  // Create 2 Legs in order: Tokyo (Days 1-3) and Kyoto (Days 4-6)
  const tokyoLeg = await api.json('/api/trips/legs/', {
    method: 'POST',
    body: JSON.stringify({
      trip_id: trip.id,
      name: 'Tokyo',
      location: 'Tokyo, Japan',
      timezone: 'Asia/Tokyo',
      notes: 'Modern neighborhoods, temples, markets, and late-night food alleys.',
    }),
  });
  const kyotoLeg = await api.json('/api/trips/legs/', {
    method: 'POST',
    body: JSON.stringify({
      trip_id: trip.id,
      name: 'Kyoto',
      location: 'Kyoto, Japan',
      timezone: 'Asia/Tokyo',
      notes: 'Historic temples, bamboo groves, tea houses, and Gion evening walks.',
    }),
  });

  const dayPlans = [
    { leg: tokyoLeg, title: 'Arrival & Shibuya' },
    { leg: tokyoLeg, title: 'Asakusa, Tsukiji & teamLab' },
    { leg: tokyoLeg, title: 'Meiji Shrine & Shinjuku' },
    { leg: kyotoLeg, title: 'Shinkansen to Kyoto & Gion' },
    { leg: kyotoLeg, title: 'Arashiyama & Golden Pavilion' },
    { leg: kyotoLeg, title: 'Fushimi Inari & Departure' },
  ];

  // Assign days sequentially in date order so each leg's days stay contiguous at every step
  for (let idx = 0; idx < days.length; idx += 1) {
    const day = days[idx];
    await api.json(`/api/trips/days/${day.id}/`, {
      method: 'PATCH',
      body: JSON.stringify({
        leg_id: dayPlans[idx]?.leg?.id || null,
        title: dayPlans[idx]?.title || `Day ${idx + 1}`,
      }),
    });
  }

  // Add overnight stays for each leg
  const stayCreates = [];
  if (days.length >= 3) {
    stayCreates.push(
      api.json('/api/trips/lodgings/', {
        method: 'POST',
        body: JSON.stringify({
          trip_id: trip.id,
          name: 'Park Hotel Tokyo',
          address: '1-7-1 Higashi-Shimbashi, Minato-ku, Tokyo',
          confirmation: 'TYO-7410',
          check_in_time: '15:00',
          check_out_time: '11:00',
          price: 720,
          currency: 'USD',
          notes: 'High-floor Tokyo Tower view rooms. Direct access to Shiodome Station.',
          day_ids: [days[0].id, days[1].id, days[2].id],
        }),
      }),
    );
  }
  if (days.length >= 5) {
    stayCreates.push(
      api.json('/api/trips/lodgings/', {
        method: 'POST',
        body: JSON.stringify({
          trip_id: trip.id,
          name: 'Hotel The Mitsui Kyoto',
          address: '284 Nijoaburanokoji-cho, Nakagyo Ward, Kyoto',
          confirmation: 'KYO-4821',
          check_in_time: '15:00',
          check_out_time: '12:00',
          price: 680,
          currency: 'USD',
          notes: 'Thermal spring onsen access included.',
          day_ids: [days[3].id, days[4].id],
        }),
      }),
    );
  }
  await Promise.all(stayCreates);

  // Seed sample stops across all 6 days + 2 Ideas
  const sampleStops = [
    days[0] && {
      trip_id: trip.id,
      day_id: days[0].id,
      kind: 'travel',
      travel_mode: 'flight',
      text: 'Arrive at Tokyo Haneda Airport (HND)',
      start_time: '14:30',
      duration_minutes: 60,
      loc: 'Haneda Airport Terminal 3',
      arrive_loc: 'Park Hotel Tokyo',
      confirmation: 'NH-107',
      price: 980,
      currency: 'USD',
      description: 'Pick up IC Suica card and pocket Wi-Fi at arrivals.',
    },
    days[0] && {
      trip_id: trip.id,
      day_id: days[0].id,
      kind: 'activity',
      text: 'Shibuya Crossing & Shibuya Sky Sunset',
      start_time: '17:30',
      duration_minutes: 90,
      loc: 'Shibuya Scramble Square, Tokyo',
      price: 20,
      currency: 'USD',
    },
    days[0] && {
      trip_id: trip.id,
      day_id: days[0].id,
      kind: 'food',
      text: 'Late-night Ramen in Shibuya',
      start_time: '19:30',
      duration_minutes: 60,
      loc: 'Shibuya Center-Gai, Tokyo',
      price: 18,
      currency: 'USD',
    },
    days[1] && {
      trip_id: trip.id,
      day_id: days[1].id,
      kind: 'activity',
      text: 'Senso-ji Temple & Nakamise Street',
      start_time: '09:00',
      duration_minutes: 120,
      loc: '2-3-1 Asakusa, Taito-ku, Tokyo',
    },
    days[1] && {
      trip_id: trip.id,
      day_id: days[1].id,
      kind: 'food',
      text: 'Tsukiji Outer Market Sushi & Street Food',
      start_time: '12:00',
      duration_minutes: 90,
      loc: 'Tsukiji Outer Market, Chuo-ku, Tokyo',
      price: 45,
      currency: 'USD',
    },
    days[1] && {
      trip_id: trip.id,
      day_id: days[1].id,
      kind: 'event',
      text: 'teamLab Planets Immersive Art Museum',
      start_time: '15:30',
      duration_minutes: 90,
      loc: 'Toyosu, Koto-ku, Tokyo',
      confirmation: 'TLP-2219',
      price: 35,
      currency: 'USD',
    },
    days[2] && {
      trip_id: trip.id,
      day_id: days[2].id,
      kind: 'activity',
      text: 'Meiji Jingu Shrine & Harajuku Walk',
      start_time: '09:30',
      duration_minutes: 150,
      loc: '1-1 Yoyogikamizonocho, Shibuya, Tokyo',
    },
    days[2] && {
      trip_id: trip.id,
      day_id: days[2].id,
      kind: 'food',
      text: 'Yakitori Dinner at Omoide Yokocho',
      start_time: '18:30',
      duration_minutes: 90,
      loc: 'Shinjuku West Exit, Tokyo',
      price: 55,
      currency: 'USD',
    },
    days[3] && {
      trip_id: trip.id,
      day_id: days[3].id,
      kind: 'travel',
      travel_mode: 'train',
      text: 'Shinkansen Nozomi to Kyoto Station',
      start_time: '10:30',
      duration_minutes: 135,
      loc: 'Tokyo Station',
      arrive_loc: 'Kyoto Station',
      confirmation: 'JR-9042',
      price: 95,
      currency: 'USD',
      description: 'Reserve right-side window seats (E) for Mt. Fuji views.',
    },
    days[3] && {
      trip_id: trip.id,
      day_id: days[3].id,
      kind: 'activity',
      text: 'Evening stroll through Hanamikoji & Pontocho Alley',
      start_time: '17:30',
      duration_minutes: 90,
      loc: 'Gion, Higashiyama Ward, Kyoto',
    },
    days[3] && {
      trip_id: trip.id,
      day_id: days[3].id,
      kind: 'food',
      text: 'Kaiseki Dinner in Gion',
      start_time: '19:30',
      duration_minutes: 120,
      loc: 'Gion, Kyoto',
      price: 140,
      currency: 'USD',
    },
    days[4] && {
      trip_id: trip.id,
      day_id: days[4].id,
      kind: 'activity',
      text: 'Arashiyama Bamboo Grove & Tenryu-ji Temple',
      start_time: '08:30',
      duration_minutes: 150,
      loc: 'Sagaogurayama, Ukyo Ward, Kyoto',
      description: 'Arrive before 9 AM for quiet paths and soft morning light.',
    },
    days[4] && {
      trip_id: trip.id,
      day_id: days[4].id,
      kind: 'activity',
      text: 'Kinkaku-ji (Golden Pavilion)',
      start_time: '13:30',
      duration_minutes: 90,
      loc: '1 Kinkakujicho, Kita Ward, Kyoto',
      price: 5,
      currency: 'USD',
    },
    days[4] && {
      trip_id: trip.id,
      day_id: days[4].id,
      kind: 'food',
      text: 'Matcha & Wagashi Afternoon Tea',
      start_time: '16:00',
      duration_minutes: 60,
      loc: 'Higashiyama, Kyoto',
      price: 22,
      currency: 'USD',
    },
    days[5] && {
      trip_id: trip.id,
      day_id: days[5].id,
      kind: 'activity',
      text: 'Fushimi Inari Taisha Sunrise Hike',
      start_time: '08:00',
      duration_minutes: 120,
      loc: '68 Fukakusa Yabunouchicho, Fushimi Ward, Kyoto',
    },
    days[5] && {
      trip_id: trip.id,
      day_id: days[5].id,
      kind: 'food',
      text: 'Nishiki Market Tasting Lunch',
      start_time: '11:30',
      duration_minutes: 90,
      loc: 'Nishiki Market, Nakagyo Ward, Kyoto',
      price: 35,
      currency: 'USD',
    },
    days[5] && {
      trip_id: trip.id,
      day_id: days[5].id,
      kind: 'travel',
      travel_mode: 'train',
      text: 'Haruka Express to Kansai International Airport (KIX)',
      start_time: '14:30',
      duration_minutes: 75,
      loc: 'Kyoto Station',
      arrive_loc: 'Kansai International Airport',
      price: 25,
      currency: 'USD',
    },
    {
      trip_id: trip.id,
      day_id: null,
      leg_id: tokyoLeg?.id || null,
      kind: 'activity',
      text: 'Ghibli Museum (Mitaka)',
      loc: '1-1-83 Shimorenjaku, Mitaka, Tokyo',
      description: 'Tickets release on the 10th of the prior month.',
    },
    {
      trip_id: trip.id,
      day_id: null,
      leg_id: kyotoLeg?.id || null,
      kind: 'activity',
      text: 'Nara Deer Park & Todai-ji Day Trip',
      loc: 'Nara Park, Nara',
      description: '45 minutes from Kyoto Station via Kintetsu or JR line.',
    },
  ].filter(Boolean);

  for (const s of sampleStops) {
    await api.json('/api/trips/stops/', {
      method: 'POST',
      body: JSON.stringify(s),
    });
  }

  return trip;
}
