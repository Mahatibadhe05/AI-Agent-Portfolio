import { HospitalityTheme, ReviewItem, VenueOption } from '../types/review';
import { classifySentiment, classifyThemes } from '../utils/analytics';
import { generateGroundedResponse } from '../utils/responseGenerator';

export const DEMO_VENUES: VenueOption[] = [
  {
    id: 'veranda-bistro',
    name: 'The Veranda Bistro',
    type: 'restaurant',
    location: 'Downtown Garden District',
  },
  {
    id: 'solstice-hotel',
    name: 'Solstice Grand Hotel',
    type: 'hotel',
    location: 'Waterfront Boulevard',
  },
  {
    id: 'harbor-kitchen',
    name: 'Harbor & Leaf Kitchen',
    type: 'restaurant',
    location: 'Marina Promenade',
  },
];

interface SeedTemplate {
  venueId: string;
  source: string;
  rating: number;
  text: string;
  reviewerLabel: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  wasEditedBeforeApproval?: boolean;
}

const FEATURED_SEEDS: SeedTemplate[] = [
  {
    venueId: 'veranda-bistro',
    source: 'Google Reviews',
    rating: 4,
    reviewerLabel: 'Aarav M.',
    text: 'Great food and friendly staff! The ambience was also very nice. Will visit again.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'veranda-bistro',
    source: 'TripAdvisor',
    rating: 3,
    reviewerLabel: 'Elena R.',
    text: 'The food was good, but the service was a bit slow during peak hours.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'solstice-hotel',
    source: 'Booking.com',
    rating: 5,
    reviewerLabel: 'Marcus T.',
    text: 'Spotless rooms, comfortable bed, and the front desk team made check-in effortless.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'solstice-hotel',
    source: 'Google Reviews',
    rating: 2,
    reviewerLabel: 'Priya K.',
    text: 'Room was clean enough, however the air conditioning was noisy and check-in took nearly 35 minutes.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'veranda-bistro',
    source: 'OpenTable',
    rating: 5,
    reviewerLabel: 'Daniel S.',
    text: 'Delicious wood-fired dishes, warm lighting, and attentive service throughout dinner.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'harbor-kitchen',
    source: 'Google Reviews',
    rating: 2,
    reviewerLabel: 'Nadia L.',
    text: 'We waited 40 minutes for our mains and the pasta arrived lukewarm. Prices felt steep for the portion size.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'solstice-hotel',
    source: 'TripAdvisor',
    rating: 4,
    reviewerLabel: 'Liam W.',
    text: 'Fresh breakfast buffet and spotless lobby, though the gym amenities could use updating.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'veranda-bistro',
    source: 'OpenTable',
    rating: 3,
    reviewerLabel: 'Sofia C.',
    text: 'Clean dining room and pleasant decor, though the table next to the door felt noisy.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'harbor-kitchen',
    source: 'TripAdvisor',
    rating: 5,
    reviewerLabel: 'Owen P.',
    text: 'Outstanding grilled sea bass, courteous server, and peaceful terrace atmosphere.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'solstice-hotel',
    source: 'Booking.com',
    rating: 1,
    reviewerLabel: 'Hannah G.',
    text: 'Bathroom had stained towels and housekeeping missed refreshing our room before evening.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'veranda-bistro',
    source: 'Google Reviews',
    rating: 5,
    reviewerLabel: 'Rohan V.',
    text: 'Reasonable pricing for a tasting menu, spotless open kitchen, and truly welcoming staff.',
    approvalStatus: 'pending',
  },
  {
    venueId: 'harbor-kitchen',
    source: 'Direct Survey',
    rating: 3,
    reviewerLabel: 'Claire D.',
    text: 'Tasty coffee and neat seating, but the weekend brunch queue moved slowly.',
    approvalStatus: 'pending',
  },
];

const RESTAURANT_PHRASES_POS = [
  'Fresh seasonal ingredients and attentive servers made our evening special.',
  'Cozy ambience, spotless tables, and delicious handmade pasta.',
  'Prompt seating even on Friday night and very friendly hospitality.',
  'Reasonable pricing for the generous dinner portions and crisp salads.',
  'Loved the courtyard greenery, warm lighting, and flavourful desserts.',
  'Immaculate dining room and courteous staff who checked on us without hovering.',
  'Wonderful brunch menu, hot coffee, and relaxed atmosphere.',
  'Consistent food quality and zero waiting time with our reservation.',
];

const RESTAURANT_PHRASES_NEG = [
  'Waited over 35 minutes for our appetisers and the main dish arrived cold.',
  'Table felt sticky and the restroom cleanliness fell below expectations.',
  'Overpriced menu items compared to the modest portion size and slow service.',
  'Our server seemed distracted and forgot our drinks twice during dinner.',
  'Dining room music was too loud for conversation and the meal tasted overly salty.',
];

const RESTAURANT_PHRASES_NEU = [
  'The pasta tasted good, though the waiting time on Saturday evening was slow.',
  'Nice interior decor and polite staff, but the menu felt expensive.',
  'Neat seating and decent coffee, nothing particularly memorable.',
];

const HOTEL_PHRASES_POS = [
  'Comfortable mattress, spotless bathroom, and prompt check-in at reception.',
  'Peaceful suite view, reliable Wi-Fi, and helpful concierge recommendations.',
  'Immaculate pool area, fresh breakfast options, and reasonable nightly value.',
  'Warm hospitality from the front desk and very clean room linens.',
  'Quiet hallway, well-maintained amenities, and effortless late check-out.',
];

const HOTEL_PHRASES_NEG = [
  'Check-in queue was slow and the room smelled slightly dusty on arrival.',
  'Noisy street traffic outside our window and lukewarm shower pressure.',
  'Overpriced parking fee and housekeeping overlooked replenishing coffee pods.',
];

const HOTEL_PHRASES_NEU = [
  'The room was comfortable, though check-in was slow during the afternoon.',
  'Good breakfast selection, but elevator wait times were slow.',
];

const SOURCES_RESTAURANT = ['Google Reviews', 'TripAdvisor', 'OpenTable', 'Direct Survey'];
const SOURCES_HOTEL = ['Booking.com', 'TripAdvisor', 'Google Reviews', 'Direct Survey'];
const INITIALS = ['A.', 'B.', 'C.', 'D.', 'E.', 'J.', 'K.', 'L.', 'M.', 'N.', 'P.', 'R.', 'S.', 'T.', 'W.'];
const FIRST_NAMES = [
  'Maya', 'Noah', 'Zara', 'Ethan', 'Ananya', 'Lucas', 'Chloe', 'Kabir', 'Grace', 'Oliver',
  'Meera', 'Leo', 'Nina', 'Julian', 'Tara', 'Sam', 'Iris', 'Devon', 'Sienna', 'Arjun',
];

function formatDateOffset(daysAgo: number): string {
  const base = new Date('2026-12-02T12:00:00Z');
  base.setUTCDate(base.getUTCDate() - daysAgo);
  return base.toISOString().slice(0, 10);
}

function buildReviewItem(
  idx: number,
  venue: VenueOption,
  source: string,
  rating: number,
  reviewerLabel: string,
  text: string,
  approvalStatus: 'pending' | 'approved' | 'rejected',
  daysAgo: number,
  rejectionReason?: string,
  wasEditedBeforeApproval?: boolean
): ReviewItem {
  const sentiment = classifySentiment(text, rating);
  const themes: HospitalityTheme[] = classifyThemes(text, venue.type);
  const aiResponse = generateGroundedResponse({
    text,
    rating,
    sentiment,
    themes,
    tone: rating <= 2 ? 'Empathetic' : rating >= 4 ? 'Friendly' : 'Professional',
    venueType: venue.type,
  });

  return {
    id: `REV-${String(idx + 1).padStart(4, '0')}`,
    venueId: venue.id,
    venueName: venue.name,
    venueType: venue.type,
    source,
    sourceRef: `${source.slice(0, 2).toUpperCase()}-${1200 + idx}`,
    reviewerLabel,
    rating,
    date: formatDateOffset(daysAgo),
    text,
    sentiment,
    themes,
    aiResponse,
    tone: rating <= 2 ? 'Empathetic' : rating >= 4 ? 'Friendly' : 'Professional',
    approvalStatus,
    rejectionReason,
    approvedAt: approvalStatus === 'approved' ? formatDateOffset(Math.max(0, daysAgo - 1)) : undefined,
    wasEditedBeforeApproval,
    isDemoData: true,
  };
}

export function createInitialDemoReviews(): ReviewItem[] {
  const items: ReviewItem[] = [];

  // 1. Add the 12 featured pending reviews first so Dashboard immediately matches the 12 pending count
  FEATURED_SEEDS.forEach((seed, idx) => {
    const venue = DEMO_VENUES.find((v) => v.id === seed.venueId) || DEMO_VENUES[0];
    items.push(
      buildReviewItem(
        idx,
        venue,
        seed.source,
        seed.rating,
        seed.reviewerLabel,
        seed.text,
        seed.approvalStatus || 'pending',
        idx
      )
    );
  });

  // 2. Generate remaining 88 reviews to reach exact 100 initial reviews (68 Positive, 20 Negative, 12 Neutral overall)
  // Featured already has: 5 Positive (ratings 4,5,5,4,5), 3 Negative (2,2,1), 4 Neutral (3,3,3,3)
  // Remaining needed: 63 Positive, 17 Negative, 8 Neutral = 88 reviews
  const targetSentiments: Array<'Positive' | 'Negative' | 'Neutral'> = [
    ...Array(63).fill('Positive'),
    ...Array(17).fill('Negative'),
    ...Array(8).fill('Neutral'),
  ];

  // Deterministic interleave so dates/venues look realistic
  for (let i = 0; i < targetSentiments.length; i++) {
    const seq = FEATURED_SEEDS.length + i;
    const venue = DEMO_VENUES[(i * 7 + 1) % DEMO_VENUES.length];
    const target = targetSentiments[(i * 11) % targetSentiments.length];
    const reviewer = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${INITIALS[(i * 3) % INITIALS.length]}`;
    const sourcePool = venue.type === 'hotel' ? SOURCES_HOTEL : SOURCES_RESTAURANT;
    const source = sourcePool[i % sourcePool.length];

    let text = '';
    let rating = 5;

    if (target === 'Positive') {
      const pool = venue.type === 'hotel' ? HOTEL_PHRASES_POS : RESTAURANT_PHRASES_POS;
      const base = pool[i % pool.length];
      rating = i % 3 === 0 ? 4 : 5;
      const suffix =
        i % 4 === 0
          ? ' Happy to recommend to friends visiting the area.'
          : i % 4 === 1
          ? ' Will gladly return on our next trip.'
          : i % 4 === 2
          ? ' Everything felt thoughtfully prepared.'
          : ' Great overall impression.';
      text = `${base}${suffix}`;
    } else if (target === 'Negative') {
      const pool = venue.type === 'hotel' ? HOTEL_PHRASES_NEG : RESTAURANT_PHRASES_NEG;
      const base = pool[i % pool.length];
      rating = i % 3 === 0 ? 1 : 2;
      const suffix =
        i % 3 === 0
          ? ' Disappointing compared to earlier visits.'
          : i % 3 === 1
          ? ' Hope management addresses this soon.'
          : ' Expected better standards for the price.';
      text = `${base}${suffix}`;
    } else {
      const pool = venue.type === 'hotel' ? HOTEL_PHRASES_NEU : RESTAURANT_PHRASES_NEU;
      const base = pool[i % pool.length];
      rating = 3;
      text = `${base} Visit #${i + 1} notes.`;
    }

    const isRejected = i === 14 || i === 33 || i === 52 || i === 71 || i === 84;
    const status: 'approved' | 'rejected' = isRejected ? 'rejected' : 'approved';
    const rejectionReason = isRejected
      ? 'Reviewer raised a specific billing question requiring direct manager verification before posting.'
      : undefined;
    const wasEdited = !isRejected && i % 5 === 0;

    items.push(
      buildReviewItem(
        seq,
        venue,
        source,
        rating,
        reviewer,
        text,
        status,
        Math.min(60, Math.floor(i / 2) + 3),
        rejectionReason,
        wasEdited
      )
    );
  }

  return items;
}

export function generatePublicBenchmarkCsv(count = 105): string {
  const header = 'Restaurant,Reviewer,Review,Rating,Metadata,Time,Pictures,review_id';
  const rows: string[] = [header];

  const zomatoRestaurants = [
    'Beyond Flavours',
    'Paradise Food Court',
    'Flechazo',
    'Shah Ghouse Cafe',
    'Chutneys',
    'Bawarchi',
    'Minerva Coffee Shop',
    'ABs - Absolute Barbecues',
  ];

  const snippets: Array<{ rating: number; text: string }> = [
    {
      rating: 5,
      text: 'Freshly prepared starters, courteous servers, and lively dining ambience made dinner memorable.',
    },
    {
      rating: 3,
      text: 'Food quality and biryani flavours were good overall, however waiting 25 minutes for our table felt slow.',
    },
    {
      rating: 2,
      text: 'Main course arrived lukewarm and prices felt steep for the portion size.',
    },
    {
      rating: 4.5,
      text: 'Clean dining hall, aromatic filter coffee, and reasonable lunch pricing.',
    },
    {
      rating: 5,
      text: 'Spotless buffet counters, attentive hospitality, and great dessert variety.',
    },
    {
      rating: 1,
      text: 'Waited 40 minutes for takeaway pickup and the order arrived cold.',
    },
    {
      rating: 3.5,
      text: 'Nice decor and polite staff, though weekend peak-hour music volume felt loud.',
    },
    {
      rating: 4,
      text: 'Generous portions, crisp dosas, and prompt breakfast service.',
    },
  ];

  for (let i = 0; i < count; i++) {
    const sample = snippets[i % snippets.length];
    const restaurant = zomatoRestaurants[i % zomatoRestaurants.length];
    const reviewer = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${INITIALS[i % INITIALS.length]}`;
    const month = String((i % 5) + 3).padStart(2, '0');
    const day = String((i % 27) + 1).padStart(2, '0');
    const time = `${month}/${day}/2019 ${12 + (i % 9)}:${String((i * 7) % 60).padStart(2, '0')}`;
    const metadata = `${(i % 15) + 1} Reviews , ${(i % 9) + 1} Followers`;
    const pictures = i % 4 === 0 ? 2 : 0;
    const reviewId = `ZOM-${10000 + i}`;
    const text = `${sample.text} (Order batch #${i + 1})`;
    rows.push(
      `"${restaurant}","${reviewer}","${text}",${sample.rating},"${metadata}","${time}",${pictures},${reviewId}`
    );
  }

  return rows.join('\n');
}
