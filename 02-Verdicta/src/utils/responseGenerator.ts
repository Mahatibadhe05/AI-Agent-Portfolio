import { HospitalityTheme, ResponseTone, Sentiment, VenueType } from '../types/review';

interface DraftInput {
  text: string;
  rating: number;
  sentiment: Sentiment;
  themes: HospitalityTheme[];
  tone: ResponseTone;
  venueType: VenueType;
}

function summarizeMentionedAspects(themes: HospitalityTheme[], text: string): string {
  const lower = text.toLowerCase();
  const points: string[] = [];

  if (themes.includes('Food Quality')) {
    if (lower.includes('breakfast')) points.push('our breakfast offerings');
    else if (lower.includes('coffee')) points.push('your coffee experience');
    else points.push('the food');
  }
  if (themes.includes('Staff & Service')) {
    points.push('our team’s service');
  }
  if (themes.includes('Ambience')) {
    points.push('the ambience');
  }
  if (themes.includes('Cleanliness & Hygiene')) {
    points.push('our cleanliness standards');
  }
  if (themes.includes('Room Quality & Amenities')) {
    points.push('your room and amenities');
  }
  if (themes.includes('Waiting Time')) {
    points.push('wait times');
  }
  if (themes.includes('Pricing & Value for Money')) {
    points.push('our pricing and value');
  }

  if (points.length === 0) return 'your recent visit';
  if (points.length === 1) return points[0];
  if (points.length === 2) return `${points[0]} and ${points[1]}`;
  return `${points.slice(0, -1).join(', ')}, and ${points[points.length - 1]}`;
}

/**
 * Generates a grounded hospitality management response without inventing
 * facts, unauthorised promises, or unconfirmed claims (e.g. claiming an issue
 * was already escalated, resolved, or shared with staff).
 */
export function generateGroundedResponse(input: DraftInput): string {
  const { text, sentiment, themes, tone, venueType } = input;
  const lower = text.toLowerCase();
  const aspects = summarizeMentionedAspects(themes, text);
  const placeNoun = venueType === 'hotel' ? 'stay' : 'visit';

  const hasSlowWait =
    lower.includes('slow') || lower.includes('wait') || lower.includes('delay');
  const hasPriceConcern =
    lower.includes('price') || lower.includes('expensive') || lower.includes('overpriced');
  const hasCleanConcern =
    lower.includes('dirty') || lower.includes('stained') || lower.includes('dust');
  const hasNoiseOrTempConcern =
    lower.includes('noisy') || lower.includes('loud') || lower.includes('cold');

  if (sentiment === 'Positive') {
    if (tone === 'Friendly') {
      return `Thank you so much for sharing your kind words! We're delighted to hear you enjoyed ${aspects} during your ${placeNoun}. We truly appreciate your support and look forward to welcoming you back again soon.`;
    }
    if (tone === 'Empathetic') {
      return `Thank you for taking the time to share how your ${placeNoun} felt. It means a great deal to hear you appreciated ${aspects}, and we hope to welcome you back whenever you're next in the area.`;
    }
    return `Thank you for your positive review. We are pleased to know that ${aspects} contributed to an enjoyable ${placeNoun}. Your feedback is greatly appreciated, and we look forward to hosting you again.`;
  }

  if (sentiment === 'Neutral') {
    const issuePhrase = hasSlowWait
      ? 'the delay in service speed'
      : hasPriceConcern
      ? 'your perspective on value'
      : hasNoiseOrTempConcern
      ? 'the comfort issues you experienced'
      : 'the areas that fell short of expectations';

    if (tone === 'Friendly') {
      return `Thank you for your honest feedback! We're glad parts of your ${placeNoun} went well, and we're sorry about ${issuePhrase}. We appreciate you taking the time to let us know.`;
    }
    if (tone === 'Empathetic') {
      return `Thank you for sharing your balanced thoughts with us. While we're grateful for what you enjoyed, we understand how frustrating ${issuePhrase} can be and appreciate you bringing it to our attention.`;
    }
    return `Thank you for your feedback regarding ${aspects}. We are glad to hear what you enjoyed, and we apologise for ${issuePhrase}. We appreciate you taking the time to share these details with us.`;
  }

  // Negative sentiment — acknowledge clearly without unauthorised promises or unconfirmed action claims
  const specificIssue = hasCleanConcern
    ? 'the cleanliness issues you encountered'
    : hasSlowWait
    ? 'the extended waiting time during your experience'
    : hasPriceConcern
    ? 'your concerns regarding value for money'
    : hasNoiseOrTempConcern
    ? 'the comfort and temperature concerns raised'
    : `your concerns regarding ${aspects}`;

  if (tone === 'Friendly') {
    return `Thank you for letting us know about your ${placeNoun}. We're truly sorry to hear about ${specificIssue}, as this is not the experience we aim to deliver. Thank you for bringing this to our attention.`;
  }
  if (tone === 'Empathetic') {
    return `We sincerely appreciate you taking the time to share this, and we are very sorry that ${specificIssue} negatively affected your ${placeNoun}. We understand your disappointment and value hearing directly about where your experience fell short.`;
  }
  return `Thank you for bringing this to our attention. Please accept our sincere apologies for ${specificIssue}. We take guest feedback seriously and appreciate you sharing these details with us.`;
}
