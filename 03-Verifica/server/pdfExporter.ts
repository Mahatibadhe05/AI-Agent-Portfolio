import PDFDocument from 'pdfkit';
import type { BriefBullet, ResearchBrief, SourceRecord } from '../src/types/verifica.ts';
import { normalizeUrlForDedup, sanitizeSafeExternalUrl } from '../src/lib/citationEngine.ts';

const PAGE_WIDTH = 595.28; // A4 width in pt
const PAGE_HEIGHT = 841.89; // A4 height in pt
const MARGIN_X = 34;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const HEADER_HEIGHT = 78;
const FOOTER_Y = PAGE_HEIGHT - 22;
const MAX_CONTENT_Y = FOOTER_Y - 12;

const NAVY = '#0B234B';
const ROYAL = '#175CD3';
const SLATE_TEXT = '#1E293B';
const MUTED_TEXT = '#475569';
const BORDER_COLOR = '#CBD5E1';
const STRIP_BG = '#EFF6FF';
const NOTICE_BG = '#F8FAFC';

interface DensityProfile {
  name: string;
  titleSize: number;
  subtitleSize: number;
  sectionHeadingSize: number;
  bodySize: number;
  bodyLineGap: number;
  bulletGap: number;
  sectionGap: number;
  refSize: number;
  refLineGap: number;
  refGap: number;
  noticeSize: number;
  noticeLineGap: number;
}

const DENSITY_PROFILES: DensityProfile[] = [
  {
    name: 'reading-10.5pt',
    titleSize: 15.5,
    subtitleSize: 8.6,
    sectionHeadingSize: 9.8,
    bodySize: 10.5,
    bodyLineGap: 2.2,
    bulletGap: 3.6,
    sectionGap: 7.5,
    refSize: 8.5,
    refLineGap: 1.5,
    refGap: 2.8,
    noticeSize: 8.1,
    noticeLineGap: 1.4,
  },
  {
    name: 'reading-10.0pt',
    titleSize: 15.0,
    subtitleSize: 8.4,
    sectionHeadingSize: 9.5,
    bodySize: 10.0,
    bodyLineGap: 2.0,
    bulletGap: 3.2,
    sectionGap: 6.8,
    refSize: 8.3,
    refLineGap: 1.3,
    refGap: 2.4,
    noticeSize: 8.0,
    noticeLineGap: 1.2,
  },
  {
    name: 'reading-9.5pt',
    titleSize: 14.2,
    subtitleSize: 8.2,
    sectionHeadingSize: 9.2,
    bodySize: 9.5,
    bodyLineGap: 1.6,
    bulletGap: 2.6,
    sectionGap: 5.5,
    refSize: 8.1,
    refLineGap: 1.1,
    refGap: 2.0,
    noticeSize: 7.9,
    noticeLineGap: 1.1,
  },
  {
    name: 'compact-9.0pt',
    titleSize: 13.5,
    subtitleSize: 8.0,
    sectionHeadingSize: 8.9,
    bodySize: 9.0,
    bodyLineGap: 1.3,
    bulletGap: 2.2,
    sectionGap: 4.5,
    refSize: 8.0,
    refLineGap: 1.0,
    refGap: 1.8,
    noticeSize: 7.8,
    noticeLineGap: 1.0,
  },
  {
    name: 'dense-8.4pt',
    titleSize: 12.8,
    subtitleSize: 7.8,
    sectionHeadingSize: 8.5,
    bodySize: 8.4,
    bodyLineGap: 1.1,
    bulletGap: 1.8,
    sectionGap: 3.8,
    refSize: 7.8,
    refLineGap: 0.9,
    refGap: 1.4,
    noticeSize: 7.5,
    noticeLineGap: 0.9,
  },
];

interface RenderPlan {
  profile: DensityProfile;
  executiveSentences: string[];
  keyTakeaways: BriefBullet[];
  marketSizeIndicators: BriefBullet[];
  marketDrivers: BriefBullet[];
  challengesAndRisks: BriefBullet[];
  futureOutlookSentences: string[];
  sources: SourceRecord[];
  limitations: string[];
}

function normalizePdfText(raw: string): string {
  return String(raw || '')
    .replace(/₹\s*/g, 'INR ')
    .replace(/\u2192/g, ' -> ')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2248/g, '~')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitCompleteSentences(raw: string): string[] {
  const cleaned = normalizePdfText(raw);
  if (!cleaned) return [];
  const matches = cleaned.match(/[^.!?]+(?:[.!?]+(?:\s*\[\d+\])*|$)/g);
  if (!matches) return [cleaned];
  return matches.map((s) => s.trim()).filter((s) => s.length > 0);
}

function formatBulletText(item: BriefBullet): string {
  const raw = normalizePdfText(item.text);
  const hasExplicitHorizonTag = /^\[(Forecast|Policy Target|Estimate)\b/i.test(raw);
  if (hasExplicitHorizonTag) {
    return raw;
  }
  if (item.timeHorizonType === 'policy_target') {
    return `[Policy Target] ${raw}`;
  }
  if (item.timeHorizonType === 'forecast') {
    return `[Forecast] ${raw}`;
  }
  if (item.timeHorizonType === 'estimate') {
    return `[Estimate] ${raw}`;
  }
  return raw;
}

function extractCitedNumbers(texts: string[]): Set<number> {
  const nums = new Set<number>();
  for (const text of texts) {
    for (const match of text.matchAll(/\[(\d+)\]/g)) {
      const n = Number(match[1]);
      if (Number.isFinite(n)) nums.add(n);
    }
  }
  return nums;
}

function getSafeExternalRefLink(src: SourceRecord): { url: string | null; displayHost: string } {
  const candidate = src.officialUrl || src.url || '';
  const safe = sanitizeSafeExternalUrl(candidate);
  if (safe && /^https?:\/\//i.test(safe)) {
    try {
      const parsed = new URL(safe);
      return { url: safe, displayHost: parsed.hostname.replace(/^www\./, '') };
    } catch {
      return { url: safe, displayHost: src.domain || 'official source' };
    }
  }
  return { url: null, displayHost: src.docId || src.domain || 'local repository' };
}

function buildSectionVariants(brief: ResearchBrief): Array<Omit<RenderPlan, 'profile'>> {
  const activeSources = brief.sources.filter((s) => s.retrievalStatus !== 'duplicate');
  const execSentencesAll = splitCompleteSentences(brief.executiveSummary);
  const outlookSentencesAll = splitCompleteSentences(brief.futureOutlook);
  const baseLimitations = brief.limitations
    .map((l) => normalizePdfText(l))
    .filter((l) => l.length > 0);

  const mkVariant = (
    execMax: number,
    tkMax: number,
    msMax: number,
    drMax: number,
    chMax: number,
    outMax: number,
    limMax: number
  ): Omit<RenderPlan, 'profile'> => {
    const executiveSentences = execSentencesAll.slice(0, Math.max(1, execMax));
    const keyTakeaways = brief.keyTakeaways.slice(0, tkMax);
    const marketSizeIndicators = brief.marketSizeIndicators.slice(0, msMax);
    const marketDrivers = brief.marketDrivers.slice(0, drMax);
    const challengesAndRisks = brief.challengesAndRisks.slice(0, chMax);
    const futureOutlookSentences = outlookSentencesAll.slice(0, Math.max(1, outMax));

    const citedTexts = [
      ...executiveSentences,
      ...keyTakeaways.map((b) => b.text),
      ...marketSizeIndicators.map((b) => b.text),
      ...marketDrivers.map((b) => b.text),
      ...challengesAndRisks.map((b) => b.text),
      ...futureOutlookSentences,
    ];
    const usedCitations = extractCitedNumbers(citedTexts);
    const citedSources = activeSources.filter((s) => usedCitations.has(s.citationNumber));
    const sources = citedSources.length > 0 ? citedSources : activeSources.slice(0, 8);

    const limitations =
      baseLimitations.length > 0
        ? baseLimitations.slice(0, limMax)
        : [
            'Findings are grounded only in retrieved source passages; deterministic verification rates do not represent external factual accuracy.',
          ];

    return {
      executiveSentences,
      keyTakeaways,
      marketSizeIndicators,
      marketDrivers,
      challengesAndRisks,
      futureOutlookSentences,
      sources,
      limitations,
    };
  };

  return [
    // Full non-truncated coverage
    mkVariant(3, 4, 4, 4, 4, 3, 2),
    mkVariant(3, 3, 3, 3, 3, 3, 2),
    mkVariant(2, 3, 2, 2, 2, 2, 2),
    mkVariant(2, 2, 2, 2, 2, 2, 2),
    mkVariant(2, 2, 1, 2, 2, 2, 1),
    mkVariant(1, 2, 1, 1, 1, 1, 1),
  ];
}

function renderPlanToDocument(
  brief: ResearchBrief,
  plan: RenderPlan,
  includeLimitations: boolean
): { doc: InstanceType<typeof PDFDocument>; endY: number; pageCount: number } {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    bufferPages: true,
    info: {
      Title: normalizePdfText(brief.title),
      Author: 'Verifica Research Intelligence Engine',
      Subject: `${brief.category} — ${brief.geographicScope} (${brief.timePeriod})`,
      Creator: 'Verifica PDF Exporter',
    },
  });

  const p = plan.profile;
  const activeSourcesAll = brief.sources.filter((s) => s.retrievalStatus !== 'duplicate');
  const uniqueDocsCount = new Set(
    activeSourcesAll.map((s) =>
      s.docId || (s.officialUrl ? normalizeUrlForDedup(s.officialUrl) : normalizeUrlForDedup(s.url))
    )
  ).size;
  const citedPagesCount = plan.sources.length;
  const reviewCount = brief.metrics.needsReview;
  const unsupportedCount = brief.metrics.unsupported;

  // Measure title & scope dynamically so multi-line titles never overlap the header divider
  const cleanTitle = normalizePdfText(brief.title);
  const scopeLine = normalizePdfText(
    `${brief.category}  |  Scope: ${brief.geographicScope}  |  Period: ${brief.timePeriod}`
  );
  doc.font('Helvetica-Bold').fontSize(p.titleSize);
  const titleHeight = doc.heightOfString(cleanTitle, { width: CONTENT_WIDTH, lineGap: 1 });
  doc.font('Helvetica').fontSize(p.subtitleSize);
  const scopeHeight = doc.heightOfString(scopeLine, { width: CONTENT_WIDTH });
  const headerHeight = Math.max(HEADER_HEIGHT, 34 + titleHeight + 3 + scopeHeight + 9);

  // --- Top Navy Header Banner ---
  doc.rect(0, 0, PAGE_WIDTH, headerHeight).fill(NAVY);
  doc.rect(0, headerHeight - 3, PAGE_WIDTH, 3).fill(ROYAL);

  // Brand Badge
  doc.roundedRect(MARGIN_X, 13, 18, 18, 3).fill(ROYAL);
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#FFFFFF').text('V', MARGIN_X + 5.3, 16.8);
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor('#93C5FD')
    .text('VERIFICA  |  EVIDENCE-FIRST RESEARCH BRIEF', MARGIN_X + 25, 17);

  // Top-right metadata stamp
  const metaRight = `${brief.id}  |  ${brief.generatedAt}`;
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#CBD5E1')
    .text(metaRight, MARGIN_X, 17, { width: CONTENT_WIDTH, align: 'right' });

  // Complete crisp title (no arbitrary ellipsis slicing)
  doc.font('Helvetica-Bold').fontSize(p.titleSize).fillColor('#FFFFFF');
  doc.text(cleanTitle, MARGIN_X, 34, { width: CONTENT_WIDTH, lineGap: 1 });

  doc.font('Helvetica').fontSize(p.subtitleSize).fillColor('#DBEAFE');
  doc.text(scopeLine, MARGIN_X, 34 + titleHeight + 3, { width: CONTENT_WIDTH });

  // --- Verification Classification & Source Distinction Strip ---
  let y = headerHeight + 9;
  const stripLine1 = normalizePdfText(
    `Deterministic Verifier Classification: ${brief.metrics.claimsVerified}/${brief.metrics.claimsAnalysed} Supported (${brief.metrics.verificationCoveragePct}% rule match — not measured accuracy)  |  ${reviewCount} Needs Review (separate)  |  ${unsupportedCount} Unsupported (excluded)`
  );
  const stripLine2 = normalizePdfText(
    `Source Provenance: ${citedPagesCount} Cited Source Passage(s)/Page(s) drawn from ${uniqueDocsCount} Unique Research Document(s)` +
      (brief.isDemo ? '  |  [Demo Sample]' : '')
  );

  doc.font('Helvetica-Bold').fontSize(7.9);
  const h1 = doc.heightOfString(stripLine1, { width: CONTENT_WIDTH - 16, lineGap: 1.2 });
  doc.font('Helvetica').fontSize(7.9);
  const h2 = doc.heightOfString(stripLine2, { width: CONTENT_WIDTH - 16, lineGap: 1.2 });
  const stripHeight = h1 + h2 + 12;

  doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, stripHeight, 3).fill(STRIP_BG);
  doc.rect(MARGIN_X, y, 3, stripHeight).fill(ROYAL);
  doc.font('Helvetica-Bold').fontSize(7.9).fillColor(NAVY).text(stripLine1, MARGIN_X + 9, y + 5, {
    width: CONTENT_WIDTH - 16,
    lineGap: 1.2,
  });
  doc
    .font('Helvetica')
    .fontSize(7.9)
    .fillColor(MUTED_TEXT)
    .text(stripLine2, MARGIN_X + 9, y + 7 + h1, {
      width: CONTENT_WIDTH - 16,
      lineGap: 1.2,
    });
  y += stripHeight + p.sectionGap + 2;

  const drawSectionHeading = (label: string) => {
    doc.font('Helvetica-Bold').fontSize(p.sectionHeadingSize).fillColor(NAVY);
    doc.text(label.toUpperCase(), MARGIN_X, y, { width: CONTENT_WIDTH });
    const ruleY = doc.y + 1.5;
    doc.moveTo(MARGIN_X, ruleY).lineTo(MARGIN_X + CONTENT_WIDTH, ruleY).lineWidth(0.75).strokeColor(ROYAL).stroke();
    y = ruleY + 4;
  };

  const drawParagraph = (sentences: string[]) => {
    const joined = sentences.join(' ');
    if (!joined) return;
    doc.font('Helvetica').fontSize(p.bodySize).fillColor(SLATE_TEXT);
    doc.text(joined, MARGIN_X, y, { width: CONTENT_WIDTH, lineGap: p.bodyLineGap });
    y = doc.y + p.sectionGap;
  };

  const drawBullets = (bullets: BriefBullet[]) => {
    for (const bullet of bullets) {
      const text = formatBulletText(bullet);
      const bulletIndent = 11;
      doc.font('Helvetica-Bold').fontSize(p.bodySize).fillColor(ROYAL).text('•', MARGIN_X + 1, y);
      doc.font('Helvetica').fontSize(p.bodySize).fillColor(SLATE_TEXT);
      doc.text(text, MARGIN_X + bulletIndent, y, {
        width: CONTENT_WIDTH - bulletIndent,
        lineGap: p.bodyLineGap,
      });
      y = doc.y + p.bulletGap;
    }
    y += Math.max(0, p.sectionGap - p.bulletGap);
  };

  // 1. Executive Summary
  drawSectionHeading('Executive Summary');
  drawParagraph(plan.executiveSentences);

  // 2. Key Market Findings
  if (plan.keyTakeaways.length > 0) {
    drawSectionHeading('Key Market Findings');
    drawBullets(plan.keyTakeaways);
  }

  // 3. Market Size & Indicators
  if (plan.marketSizeIndicators.length > 0) {
    drawSectionHeading('Market Size & Indicators');
    drawBullets(plan.marketSizeIndicators);
  }

  // 4. Growth Drivers
  if (plan.marketDrivers.length > 0) {
    drawSectionHeading('Growth Drivers');
    drawBullets(plan.marketDrivers);
  }

  // 5. Risks & Challenges
  if (plan.challengesAndRisks.length > 0) {
    drawSectionHeading('Risks & Challenges');
    drawBullets(plan.challengesAndRisks);
  }

  // 6. Future Outlook
  if (plan.futureOutlookSentences.length > 0) {
    drawSectionHeading('Future Outlook');
    drawParagraph(plan.futureOutlookSentences);
  }

  // 7. Single-Column Source References
  drawSectionHeading(
    `Source References (${citedPagesCount} Cited Page${citedPagesCount === 1 ? '' : 's'} / ${uniqueDocsCount} Unique Document${uniqueDocsCount === 1 ? '' : 's'})`
  );

  for (const src of plan.sources) {
    const cleanPub = normalizePdfText(src.publisher);
    const cleanTitleRef = normalizePdfText(src.title).replace(
      /\s*\(PDF p\.\s*\d+(?:,\s*label\s*[^)]+)?\)\s*$/i,
      ''
    );
    const datePart = src.publicationDate ? ` (${normalizePdfText(src.publicationDate)})` : '';
    const pagePart =
      src.sourceType === 'local_pdf' && src.pageNumber ? ` — Physical PDF p. ${src.pageNumber}` : '';
    const { url: externalUrl, displayHost } = getSafeExternalRefLink(src);

    const leadText = `[${src.citationNumber}] ${cleanPub} — ${cleanTitleRef}${datePart}${pagePart}. `;
    doc.font('Helvetica').fontSize(p.refSize).fillColor(SLATE_TEXT);
    if (externalUrl) {
      doc.text(leadText, MARGIN_X, y, {
        width: CONTENT_WIDTH,
        lineGap: p.refLineGap,
        continued: true,
      });
      doc
        .font('Helvetica-Bold')
        .fontSize(p.refSize)
        .fillColor(ROYAL)
        .text(`Official Report (${displayHost})`, {
          link: externalUrl,
          underline: true,
          continued: false,
        });
    } else {
      doc.text(`${leadText}Local KB document (${displayHost})`, MARGIN_X, y, {
        width: CONTENT_WIDTH,
        lineGap: p.refLineGap,
      });
    }
    y = doc.y + p.refGap;
  }

  // 8. Responsible AI & Limitations Notice
  if (includeLimitations && plan.limitations.length > 0) {
    y += 2;
    const noticeText = `Responsible AI & Scope Limitations: ${plan.limitations.join(' ')}`;
    doc.font('Helvetica').fontSize(p.noticeSize);
    const noticeTextHeight = doc.heightOfString(noticeText, {
      width: CONTENT_WIDTH - 14,
      lineGap: p.noticeLineGap,
    });
    const boxHeight = noticeTextHeight + 10;
    doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, boxHeight, 3).fill(NOTICE_BG);
    doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, boxHeight, 3).lineWidth(0.5).strokeColor(BORDER_COLOR).stroke();
    doc
      .font('Helvetica')
      .fontSize(p.noticeSize)
      .fillColor(MUTED_TEXT)
      .text(noticeText, MARGIN_X + 7, y + 5, {
        width: CONTENT_WIDTH - 14,
        lineGap: p.noticeLineGap,
      });
    y += boxHeight;
  }

  const pageCount = doc.bufferedPageRange().count;
  const endY = doc.y;

  // Draw crisp footer strictly inside page 1 if still 1 page
  if (pageCount === 1) {
    doc
      .moveTo(MARGIN_X, FOOTER_Y - 5)
      .lineTo(MARGIN_X + CONTENT_WIDTH, FOOTER_Y - 5)
      .lineWidth(0.5)
      .strokeColor(BORDER_COLOR)
      .stroke();
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(MUTED_TEXT)
      .text(
        `Verifica AI Research & Fact-Checking Agent  |  Source-grounded deterministic verification  |  Page 1 of 1`,
        MARGIN_X,
        FOOTER_Y,
        { width: CONTENT_WIDTH, align: 'center', lineBreak: false }
      );
  }

  return { doc, endY: Math.max(endY, y), pageCount };
}

function finalizePdfBuffer(doc: InstanceType<typeof PDFDocument>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err: Error) => reject(err));
    doc.end();
  });
}

/**
 * Generates an exact single-page A4 market research brief PDF.
 * Prioritizes readable 10–10.5 pt body copy and 8.1–8.5 pt full single-column source
 * references with clickable external links, falling back cleanly across density profiles
 * and whole-bullet counts without arbitrary mid-sentence character truncation.
 */
export async function generateOnePageBriefPdf(
  brief: ResearchBrief,
  includeLimitations = true
): Promise<Buffer> {
  const variants = buildSectionVariants(brief);

  // Try widest/most complete content across readable profiles first so we maximize space usage
  // without overflowing page 1 or resorting to cramped fonts prematurely.
  for (const variant of variants) {
    for (const profile of DENSITY_PROFILES) {
      const candidatePlan: RenderPlan = { ...variant, profile };
      const { doc, endY, pageCount } = renderPlanToDocument(brief, candidatePlan, includeLimitations);
      if (pageCount === 1 && endY <= MAX_CONTENT_Y) {
        return finalizePdfBuffer(doc);
      }
      // Close aborted trial document safely
      doc.end();
    }
  }

  // Last-resort minimal compact single-page safety pass (extreme synthetic stress test)
  const minimalVariant = variants[variants.length - 1];
  const fallbackProfile: DensityProfile = {
    name: 'emergency-fit',
    titleSize: 12,
    subtitleSize: 7.5,
    sectionHeadingSize: 8.2,
    bodySize: 7.8,
    bodyLineGap: 0.9,
    bulletGap: 1.5,
    sectionGap: 3.0,
    refSize: 7.2,
    refLineGap: 0.8,
    refGap: 1.2,
    noticeSize: 7.0,
    noticeLineGap: 0.8,
  };
  const { doc } = renderPlanToDocument(
    brief,
    { ...minimalVariant, profile: fallbackProfile },
    includeLimitations
  );
  return finalizePdfBuffer(doc);
}
