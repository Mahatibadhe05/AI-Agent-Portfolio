import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySentiment,
  classifyThemes,
  computeKpis,
  computeThemeBreakdowns,
  deriveVenuesFromReviews,
} from './analytics';
import { parseReviewsCsv, SAMPLE_CSV_CONTENT } from './csvParser';
import { redactPii } from './piiRedactor';
import { generateGroundedResponse } from './responseGenerator';
import { checkResponseGuardrails, runEvaluationSuite } from './evaluation';
import { createInitialDemoReviews } from '../data/demoReviews';

test('sentiment classification handles positive, negative, and mixed 3-star reviews', () => {
  assert.equal(
    classifySentiment('Great food and friendly staff! Will visit again.', 5),
    'Positive'
  );
  assert.equal(
    classifySentiment('Slow service and cold food, very disappointing.', 1),
    'Negative'
  );
  assert.equal(
    classifySentiment('The food was good, but the service was slow during peak hours.', 3),
    'Neutral'
  );
});

test('theme classification assigns relevant hospitality themes and omits room themes for restaurants', () => {
  const restaurantThemes = classifyThemes(
    'Delicious pasta, friendly server, though we waited 30 minutes for a table.',
    'restaurant'
  );
  assert.ok(restaurantThemes.includes('Food Quality'));
  assert.ok(restaurantThemes.includes('Staff & Service'));
  assert.ok(restaurantThemes.includes('Waiting Time'));
  assert.ok(!restaurantThemes.includes('Room Quality & Amenities'));

  const hotelThemes = classifyThemes(
    'Spotless room and comfortable bed, check-in was prompt.',
    'hotel'
  );
  assert.ok(hotelThemes.includes('Room Quality & Amenities'));
  assert.ok(hotelThemes.includes('Cleanliness & Hygiene'));
});

test('CSV parser handles Zomato schemas, optional empty fields, multi-line quotes, duplicates, and invalid rows', () => {
  const zomatoCsv = [
    'Restaurant,Reviewer,Review,Rating,Metadata,Time,Pictures,review_id',
    'Beyond Flavours,Ananya K.,"Amazing biryani\nand prompt service!",4.5,"5 Reviews",5/25/2019 15:54,1,Z-101',
    'Beyond Flavours,Ananya K.,"Amazing biryani\nand prompt service!",4.5,"5 Reviews",5/25/2019 15:54,1,Z-101',
    ',Rahul M.,"Good filter coffee, call +91 98765 43210 or email rahul@example.com for catering.",4,"2 Reviews",,0,',
    'Paradise Food Court,Priya S.,"Loved the kebabs",Like,"1 Review",5/26/2019 12:00,0,Z-103',
    'Flechazo,Vikram R.,"",5,"1 Review",5/27/2019 18:00,0,Z-104',
  ].join('\n');

  const summary = parseReviewsCsv(zomatoCsv, { fileName: 'zomato_hyderabad.csv' });
  assert.equal(summary.totalRows, 5);
  assert.equal(summary.validCount, 2);
  assert.equal(summary.duplicateCount, 1);
  assert.equal(summary.missingDataCount, 2);
  assert.equal(summary.detectedZomatoFormat, true);
  assert.ok(summary.strippedIdentifierColumns.includes('Reviewer'));
  assert.ok(summary.strippedIdentifierColumns.includes('Metadata'));
  assert.ok(summary.strippedIdentifierColumns.includes('Pictures'));

  // Row 1: preserved Zomato name, decimal rating, normalized date, original ID, Restaurant type
  const first = summary.rows[0];
  assert.equal(first.venueName, 'Beyond Flavours');
  assert.equal(first.venueType, 'restaurant');
  assert.equal(first.source, 'Zomato');
  assert.equal(first.rating, 4.5);
  assert.equal(first.date, '2019-05-25');
  assert.equal(first.originalReviewId, 'Z-101');
  assert.equal(first.reviewerLabel, 'Anonymous Guest');

  // Row 3: optional restaurant & date missing -> NOT invented; PII redacted
  const third = summary.rows[2];
  assert.equal(third.isValid, true);
  assert.equal(third.venueName, '');
  assert.equal(third.date, '');
  assert.equal(third.originalReviewId, undefined);
  assert.ok(third.text.includes('[PHONE_REDACTED]'));
  assert.ok(third.text.includes('[EMAIL_REDACTED]'));
  assert.equal(third.piiRedactedCount, 2);

  const sampleSummary = parseReviewsCsv(SAMPLE_CSV_CONTENT);
  assert.equal(sampleSummary.totalRows, 5);
  assert.equal(sampleSummary.validCount, 5);
  assert.ok(sampleSummary.totalPiiRedacted >= 1);
});

test('PII redactor removes emails, phones, handles, URLs (including bare blog URLs), and self-identifying names', () => {
  const res = redactPii(
    'My name is Rohan Verma. Visit https://example.com or myfooddiary.wordpress.com/review or instagram.com/rohan_eats or ping @rohan_v or call (555) 234-5678.'
  );
  assert.equal(res.redactedCount, 6);
  assert.ok(!res.sanitizedText.includes('Rohan Verma'));
  assert.ok(res.sanitizedText.includes('[PERSON NAME]'));
  assert.ok(!res.sanitizedText.includes('https://example.com'));
  assert.ok(!res.sanitizedText.includes('myfooddiary.wordpress.com/review'));
  assert.ok(!res.sanitizedText.includes('instagram.com/rohan_eats'));
  assert.ok(!res.sanitizedText.includes('@rohan_v'));
  assert.ok(!res.sanitizedText.includes('234-5678'));
});

test('PII redactor detects employee and person names while preserving restaurant names, food names, and sentiment', () => {
  const review =
    'Visited Shah Ghouse Cafe with my friend Karthik. We ordered Hyderabadi Biryani and Butter Chicken. Waiter Ramesh Kumar and server anil were super polite, and Ms. Priya was our host. Special thanks to Mr. Suresh!';
  const res = redactPii(review, { preserveTerms: ['Shah Ghouse Cafe'] });

  assert.ok(res.sanitizedText.includes('Shah Ghouse Cafe'));
  assert.ok(res.sanitizedText.includes('Hyderabadi Biryani'));
  assert.ok(res.sanitizedText.includes('Butter Chicken'));
  assert.ok(res.sanitizedText.includes('super polite'));
  assert.ok(!res.sanitizedText.includes('Ramesh'));
  assert.ok(!res.sanitizedText.includes('anil'));
  assert.ok(!res.sanitizedText.includes('Priya'));
  assert.ok(!res.sanitizedText.includes('Suresh'));
  assert.ok(!res.sanitizedText.includes('Karthik'));
  assert.ok(res.sanitizedText.includes('[STAFF NAME]'));
  assert.ok(res.sanitizedText.includes('[PERSON NAME]'));

  // Idempotency: running redactPii a second time must not re-redact existing tokens
  const secondPass = redactPii(res.sanitizedText, { preserveTerms: ['Shah Ghouse Cafe'] });
  assert.equal(secondPass.redactedCount, 0);
  assert.equal(secondPass.sanitizedText, res.sanitizedText);
});

test('PII redactor flags identifiable health-related details and preserves ratings/sentiment', () => {
  const res = redactPii(
    'The Masala Dosa was tasty, though I am diabetic and had to monitor blood sugar; my wife had a severe peanut allergy and needed an epipen.'
  );
  assert.ok(res.sanitizedText.includes('Masala Dosa'));
  assert.ok(res.sanitizedText.includes('tasty'));
  assert.ok(!res.sanitizedText.includes('diabetic'));
  assert.ok(!res.sanitizedText.includes('peanut allergy'));
  assert.ok(!res.sanitizedText.includes('epipen'));
  assert.ok(res.sanitizedText.includes('[SENSITIVE_HEALTH_INFO]'));
  assert.ok((res.categoryCounts.sensitive_health ?? 0) >= 3);
});

test('CSV parser preserves explicit source_row metadata and aggregates privacy screening counts', () => {
  const csv = [
    'Restaurant,Review,Rating,Time,review_id,source_row,source_ref',
    'Paradise Food Court,"Amazing biryani served by waiter Ramesh, see foodblog.blogspot.in/post",5,5/25/2019 15:54,Z-501,42,https://zomato.com/review/501',
    'Chutneys,"Crispy dosa and fast service.",4,5/26/2019 10:00,Z-502,43,https://zomato.com/review/502',
  ].join('\n');

  const summary = parseReviewsCsv(csv, { fileName: 'verdicta_reviews.csv' });
  assert.equal(summary.validCount, 2);
  assert.equal(summary.rows[0].sourceRow, 42);
  assert.equal(summary.rows[1].sourceRow, 43);
  assert.equal(summary.rows[0].originalReviewId, 'Z-501');
  assert.equal(summary.rows[0].sourceRef, 'https://zomato.com/review/501');
  assert.ok(summary.rows[0].text.includes('Paradise Food Court') === false); // wasn't in text
  assert.ok(summary.rows[0].text.includes('[STAFF NAME]'));
  assert.ok(summary.rows[0].text.includes('[URL_REDACTED]'));
  assert.equal(summary.rowsWithPrivacyFlags, 1);
  assert.equal(summary.privacyCategoryCounts.staff_name, 1);
  assert.equal(summary.privacyCategoryCounts.url, 1);
});

test('deriveVenuesFromReviews builds dropdown list from imported properties rather than hardcoded demo venues', () => {
  const venues = deriveVenuesFromReviews([
    {
      id: 'Z-1',
      venueId: 'imported:beyond-flavours',
      venueName: 'Beyond Flavours',
      venueType: 'restaurant',
      source: 'Zomato',
      reviewerLabel: 'Anonymous Guest',
      rating: 5,
      date: '2019-05-25',
      text: 'Great biryani!',
      sentiment: 'Positive',
      themes: ['Food Quality'],
      aiResponse: 'Thank you!',
      tone: 'Friendly',
      approvalStatus: 'pending',
      isDemoData: false,
    },
  ]);
  assert.equal(venues.length, 1);
  assert.equal(venues[0].name, 'Beyond Flavours');
  assert.equal(venues[0].type, 'restaurant');
});

test('grounded response generator avoids unauthorised promises and unconfirmed action claims across tones', () => {
  const tones = ['Professional', 'Friendly', 'Empathetic'] as const;
  const sentiments = ['Positive', 'Neutral', 'Negative'] as const;
  for (const sentiment of sentiments) {
    for (const tone of tones) {
      const reply = generateGroundedResponse({
        text: 'The room was dusty and check-in was slow.',
        rating: sentiment === 'Positive' ? 5 : sentiment === 'Neutral' ? 3 : 2,
        sentiment,
        themes: ['Cleanliness & Hygiene', 'Waiting Time', 'Room Quality & Amenities'],
        tone,
        venueType: 'hotel',
      });
      const guardrail = checkResponseGuardrails(reply);
      assert.equal(guardrail.passed, true, `Expected ${sentiment}/${tone} to pass guardrails: ${guardrail.note}`);
    }
  }

  assert.equal(
    checkResponseGuardrails('We have escalated your complaint to our management team and resolved it.').passed,
    false
  );
  assert.equal(
    checkResponseGuardrails('We shared your feedback with our staff right away.').passed,
    false
  );
});

test('response guardrails allow acknowledging an existing complimentary item while blocking future compensation offers', () => {
  const originalReview =
    'One of the best rice combos. Comes with one gulabjamun complimentary and Teekha seasoning.';

  // Positive: polite acknowledgement of existing complimentary item stated in review
  const ackReply =
    'Thank you for the wonderful rating! We are glad to hear you enjoyed the rice combo and the complimentary gulab jamun.';
  assert.equal(checkResponseGuardrails(ackReply, originalReview).passed, true);

  // Negative: invented complimentary item when review did not mention it
  assert.equal(
    checkResponseGuardrails(
      'Thank you for visiting! We are glad you enjoyed the complimentary dessert.',
      'The pasta and ambience were lovely.'
    ).passed,
    false
  );

  // Negative: unauthorised promise of future complimentary compensation even if review mentioned complimentary
  assert.equal(
    checkResponseGuardrails(
      'We apologise for the delay and would like to offer you a complimentary dessert on your next visit.',
      originalReview
    ).passed,
    false
  );

  // Negative: refunds, percentage discounts, vouchers, and guarantees stay blocked
  assert.equal(
    checkResponseGuardrails('Please reach out for a full refund on your order.', originalReview).passed,
    false
  );
  assert.equal(
    checkResponseGuardrails('Enjoy 20% off your next meal with this voucher.', originalReview).passed,
    false
  );
  assert.equal(
    checkResponseGuardrails('We guarantee this will never happen again.', originalReview).passed,
    false
  );
});

test('initial demo dataset loads 100 reviews with consistent KPI sums and evaluation metrics', () => {
  const demo = createInitialDemoReviews();
  assert.equal(demo.length, 100);

  const kpis = computeKpis(demo);
  assert.equal(kpis.positiveCount + kpis.negativeCount + kpis.neutralCount, 100);
  assert.equal(kpis.pendingCount, 12);

  const themes = computeThemeBreakdowns(demo);
  assert.equal(themes.length, 7);

  const evalReport = runEvaluationSuite(demo);
  assert.equal(evalReport.totalCases, 24);
  assert.ok(evalReport.sentimentAccuracy >= 80 && evalReport.sentimentAccuracy <= 100);
  assert.ok(evalReport.humanApprovalRate > 0);
  assert.ok(evalReport.errorBreakdown.length > 0);
});
