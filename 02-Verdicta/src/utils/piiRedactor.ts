export interface PiiRedactionOptions {
  /**
   * Terms such as the restaurant or venue name that should be preserved
   * when screening review text for personal or employee names.
   */
  preserveTerms?: string[];
}

export interface PiiRedactionResult {
  sanitizedText: string;
  redactedCount: number;
  categories: string[];
  categoryCounts: Record<string, number>;
}

const NON_PERSON_WORDS = new Set([
  // Articles, pronouns, conjunctions, prepositions, auxiliaries
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'for', 'so', 'yet', 'with', 'without',
  'from', 'into', 'onto', 'upon', 'over', 'under', 'above', 'below', 'between', 'among',
  'through', 'during', 'before', 'after', 'about', 'around', 'near', 'by', 'at', 'in',
  'on', 'of', 'to', 'as', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
  'has', 'have', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can',
  'could', 'may', 'might', 'must', 'i', 'me', 'my', 'mine', 'we', 'us', 'our', 'ours',
  'you', 'your', 'yours', 'he', 'him', 'his', 'she', 'her', 'hers', 'it', 'its', 'they',
  'them', 'their', 'theirs', 'this', 'that', 'these', 'those', 'who', 'whom', 'whose',
  'which', 'what', 'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few',
  'more', 'most', 'other', 'another', 'some', 'such', 'no', 'not', 'only', 'own', 'same',
  'than', 'too', 'very', 'just', 'even', 'also', 'still', 'always', 'never', 'often',
  'here', 'there', 'then', 'now', 'really', 'quite', 'pretty', 'super', 'extremely',
  'someone', 'somebody', 'anyone', 'anybody', 'everyone', 'everybody', 'nobody', 'none',
  // Hospitality & service roles / generic nouns
  'staff', 'team', 'crew', 'members', 'member', 'waiter', 'waitress', 'waiters',
  'server', 'servers', 'chef', 'chefs', 'cook', 'cooks', 'manager', 'managers',
  'management', 'host', 'hostess', 'captain', 'steward', 'bartender', 'barista',
  'cashier', 'reception', 'receptionist', 'concierge', 'attendant', 'supervisor',
  'owner', 'owners', 'delivery', 'guy', 'boy', 'girl', 'person', 'people', 'folks',
  'guys', 'guest', 'guests', 'customer', 'customers', 'friend', 'friends', 'family',
  'restaurant', 'hotel', 'cafe', 'bistro', 'kitchen', 'outlet', 'branch', 'place',
  'spot', 'property', 'venue', 'dining', 'room', 'hall', 'table', 'tables', 'seat',
  'seating', 'counter', 'bar', 'lounge', 'patio', 'terrace', 'floor', 'door', 'desk',
  'menu', 'order', 'orders', 'bill', 'check', 'price', 'prices', 'pricing', 'cost',
  'value', 'money', 'service', 'hospitality', 'ambience', 'ambiance', 'atmosphere',
  'decor', 'music', 'lighting', 'noise', 'quality', 'quantity', 'portion', 'portions',
  'experience', 'visit', 'stay', 'time', 'times', 'minutes', 'hours', 'day', 'night',
  'morning', 'afternoon', 'evening', 'weekend', 'today', 'yesterday',
  // Common descriptors / verbs that should never be mistaken for names
  'good', 'great', 'amazing', 'awesome', 'excellent', 'wonderful', 'fantastic', 'nice',
  'lovely', 'pleasant', 'best', 'better', 'fine', 'decent', 'okay', 'ok', 'average',
  'mediocre', 'poor', 'bad', 'worst', 'terrible', 'horrible', 'disappointing', 'slow',
  'fast', 'quick', 'prompt', 'friendly', 'polite', 'courteous', 'attentive', 'helpful',
  'welcoming', 'warm', 'cold', 'hot', 'fresh', 'stale', 'tasty', 'delicious', 'yummy',
  'spicy', 'sweet', 'salty', 'burnt', 'clean', 'spotless', 'dirty', 'neat', 'tidy',
  'rude', 'ignored', 'delayed', 'delay', 'late', 'early', 'busy', 'crowded', 'loud',
  'noisy', 'quiet', 'cozy', 'comfortable', 'served', 'took', 'gave', 'made', 'came',
  'went', 'got', 'kept', 'felt', 'looked', 'tasted', 'helped', 'assisted', 'handled',
  'named', 'called', 'because', 'however', 'although', 'though', 'overall', 'everything',
  'nothing', 'anything', 'something', 'definitely', 'highly', 'truly', 'especially',
  'thank', 'thanks', 'kudos', 'regards', 'compliments',
  // Common foods & ingredients
  'food', 'dish', 'dishes', 'meal', 'meals', 'breakfast', 'lunch', 'dinner', 'brunch',
  'buffet', 'starter', 'starters', 'appetizer', 'appetizers', 'main', 'mains', 'course',
  'dessert', 'desserts', 'drink', 'drinks', 'beverage', 'beverages', 'biryani', 'pulao',
  'kebab', 'kebabs', 'kabab', 'tikka', 'masala', 'paneer', 'chicken', 'mutton', 'lamb',
  'fish', 'prawns', 'shrimp', 'veg', 'vegetarian', 'nonveg', 'curry', 'gravy', 'dal',
  'naan', 'roti', 'paratha', 'kulcha', 'dosa', 'idli', 'vada', 'sambar', 'chutney',
  'chutneys', 'haleem', 'nihari', 'korma', 'tandoori', 'chilli', 'manchurian', 'noodles',
  'rice', 'fried', 'grilled', 'roasted', 'pasta', 'pizza', 'burger', 'sandwich', 'salad',
  'soup', 'coffee', 'tea', 'chai', 'lassi', 'juice', 'mocktail', 'cocktail', 'cake',
  'pastry', 'pastries', 'gulab', 'jamun', 'halwa', 'kheer', 'ice', 'cream', 'chocolate',
  // Days, months, major cities/platforms
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december', 'hyderabad', 'hyderabadi',
  'bangalore', 'bengaluru', 'mumbai', 'delhi', 'chennai', 'kolkata', 'pune', 'india',
  'indian', 'chinese', 'italian', 'mughlai', 'continental', 'zomato', 'swiggy', 'google',
  'tripadvisor', 'opentable', 'booking',
]);

function buildPreserveSet(preserveTerms: string[] = []): Set<string> {
  const set = new Set<string>();
  for (const term of preserveTerms) {
    const clean = term.trim().toLowerCase();
    if (!clean) continue;
    set.add(clean);
    for (const part of clean.split(/[^a-z0-9]+/)) {
      if (part.length >= 2) {
        set.add(part);
      }
    }
  }
  return set;
}

/**
 * Validates and trims a raw candidate name so trailing stopwords (e.g. "Ramesh was")
 * are left intact in the sentence while genuine name tokens are redacted.
 */
function extractValidNamePrefix(
  rawCandidate: string,
  preserveSet: Set<string>,
  requireCapitalized = true
): { name: string; remainder: string } | null {
  const tokens = rawCandidate.trim().split(/\s+/);
  const kept: string[] = [];

  for (let i = 0; i < tokens.length && kept.length < 3; i++) {
    const rawToken = tokens[i];
    const clean = rawToken.replace(/^[^A-Za-z]+|[^A-Za-z'.-]+$/g, '');
    if (!clean || clean.length < 2 || clean.length > 20) break;
    if (!/^[A-Za-z][A-Za-z'.-]*$/.test(clean)) break;
    if (requireCapitalized && !/^[A-Z]/.test(clean)) break;

    const lower = clean.toLowerCase();
    if (NON_PERSON_WORDS.has(lower) || preserveSet.has(lower)) {
      break;
    }

    // Stop if token has trailing punctuation like comma/period (except honorifics handled outside)
    if (/[.,!?;:]$/.test(rawToken)) {
      kept.push(rawToken.replace(/[.,!?;:]+$/, ''));
      const trailingPunct = rawToken.slice(kept[kept.length - 1].length);
      const restTokens = tokens.slice(i + 1);
      const remainder = trailingPunct + (restTokens.length > 0 ? ' ' + restTokens.join(' ') : '');
      const joined = kept.join(' ');
      if (preserveSet.has(joined.toLowerCase())) return null;
      return { name: joined, remainder };
    }

    kept.push(clean);
  }

  if (kept.length === 0) return null;
  const joined = kept.join(' ');
  if (preserveSet.has(joined.toLowerCase())) return null;

  const rest = tokens.slice(kept.length).join(' ');
  return {
    name: joined,
    remainder: rest ? ' ' + rest : '',
  };
}

/**
 * Protects existing bracketed redaction tokens (e.g. [STAFF NAME]) so repeated
 * passes of redactPii remain idempotent without double-counting.
 */
function maskExistingTokens(input: string): { masked: string; tokens: string[] } {
  const tokens: string[] = [];
  const masked = input.replace(
    /\[(?:EMAIL_REDACTED|URL_REDACTED|HANDLE_REDACTED|PHONE_REDACTED|NAME_REDACTED|STAFF NAME|PERSON NAME|SENSITIVE_HEALTH_INFO|ID_OR_PAYMENT_REDACTED|ADDRESS_REDACTED)\]/g,
    (match) => {
      const idx = tokens.length;
      tokens.push(match);
      return `__VERDICTA_TOK_${idx}__`;
    }
  );
  return { masked, tokens };
}

function unmaskExistingTokens(text: string, tokens: string[]): string {
  return text.replace(/__VERDICTA_TOK_(\d+)__/g, (_m, idxStr: string) => {
    return tokens[Number(idxStr)] ?? '';
  });
}

/**
 * Strips emails, URLs (including bare blog/social URLs without protocol), handles,
 * phone numbers, payment/government IDs, identifiable health-related details, and
 * personal/employee names from review text before preview, storage, or AI calls.
 *
 * Note: Automated pattern-based screening reduces identifiable information but does
 * not guarantee complete anonymisation.
 */
export function redactPii(
  input: string,
  options: PiiRedactionOptions = {}
): PiiRedactionResult {
  if (!input) {
    return { sanitizedText: '', redactedCount: 0, categories: [], categoryCounts: {} };
  }

  const preserveSet = buildPreserveSet(options.preserveTerms);
  const { masked, tokens } = maskExistingTokens(input);
  let text = masked;
  let count = 0;
  const categoryCounts: Record<string, number> = {};

  const record = (category: string) => {
    count++;
    categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
  };

  // 1. Email addresses
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
    record('email');
    return '[EMAIL_REDACTED]';
  });

  // 2a. Explicit protocol / www URLs
  text = text.replace(/\b(?:https?:\/\/|www\.)[^\s,;<>()"'\]]+/gi, () => {
    record('url');
    return '[URL_REDACTED]';
  });

  // 2b. Bare blog, social, and personal domain URLs without http:// or www.
  text = text.replace(
    /(?<![@\w/.-])\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:wordpress\.com|blogspot\.(?:com|in|co\.uk)|substack\.com|medium\.com|tumblr\.com|wixsite\.com|weebly\.com|squarespace\.com|instagram\.com|facebook\.com|fb\.com|twitter\.com|x\.com|youtube\.com|youtu\.be|linktr\.ee|bit\.ly|tinyurl\.com|goo\.gl|t\.co|com|org|net|blog|info|xyz|site|online|co\.in|co\.uk)(?:\/[^\s,;<>()"'\]]*)?/gi,
    (match) => {
      if (preserveSet.has(match.toLowerCase())) return match;
      record('url');
      return '[URL_REDACTED]';
    }
  );

  // 2c. Bare short-TLD URLs (.in, .co, .io, .me, .uk, .us, .dev, .app) when paired with a path or subdomain
  text = text.replace(
    /(?<![@\w/.-])\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:in|co|io|me|uk|us|dev|app)\/[^\s,;<>()"'\]]*/gi,
    (match) => {
      if (preserveSet.has(match.toLowerCase())) return match;
      record('url');
      return '[URL_REDACTED]';
    }
  );

  // 3. Social media handles (@username)
  text = text.replace(/(^|\s)@[A-Za-z0-9_.]{2,30}\b/g, (_match, prefix: string) => {
    record('handle');
    return `${prefix}[HANDLE_REDACTED]`;
  });

  // 4. Financial / Government IDs (13-19 digit card numbers, 12-digit Aadhaar-like IDs, PAN)
  text = text.replace(
    /\b(?:\d{4}[\s-]\d{4}[\s-]\d{4}(?:[\s-]\d{4})?|[A-Z]{5}\d{4}[A-Z])\b/g,
    () => {
      record('financial_or_id');
      return '[ID_OR_PAYMENT_REDACTED]';
    }
  );

  // 5. Phone numbers (10-15 digits with optional +country code, spaces, hyphens, or parentheses)
  text = text.replace(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,5}[\s.-])\d{3,5}[\s.-]?\d{3,5}\b|\b(?:\+?\d{10,13})\b/g,
    (match) => {
      const digitsOnly = match.replace(/\D/g, '');
      if (digitsOnly.length < 7 || digitsOnly.length > 15) {
        return match;
      }
      if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(match.trim())) {
        return match;
      }
      record('phone');
      return '[PHONE_REDACTED]';
    }
  );

  // 6. Identifiable personal / medical / health-related details
  text = text.replace(
    /\b(?:(?:i\s+(?:am|was|have|had)|i'm|my|our\s+(?:son|daughter|wife|husband|mother|father|friend|child)|diagnosed\s+with|suffering\s+from|treated\s+for|admitted\s+(?:to|at|for)|hospitali[sz]ed(?:\s+(?:at|in|for|with))?)\s+(?:[a-z]+\s+){0,4}?)?(?:diabetes|diabetic|celiac\s+disease|crohn'?s(?:\s+disease)?|hypertension|high\s+blood\s+pressure|blood\s+sugar|asthma|anaphylaxis|anaphylactic(?:\s+shock)?|epipen|insulin|chemotherapy|food\s+poisoning|gastroenteritis|stomach\s+infection|ulcer|severe\s+(?:peanut|nut|shellfish|gluten|dairy)\s+allergy|(?:peanut|nut|shellfish|gluten)\s+allergy|allergic\s+reaction|lactose\s+intoleran(?:ce|t)|pregnant|pregnancy|emergency\s+room|hospitali[sz]ed|hospitalised|prescribed\s+(?:antibiotics|medication|steroids))\b/gi,
    () => {
      record('sensitive_health');
      return '[SENSITIVE_HEALTH_INFO]';
    }
  );

  // 7a. Employee / staff names preceded by hospitality role or service verb
  text = text.replace(
    /\b((?:served|attended|assisted|helped|hosted|waited\s+on|greeted|welcomed|looked\s+after|taken\s+care\s+of|handled)\s+by(?:\s+(?:our|the|a))?(?:\s+(?:waiter|waitress|server|chef|cook|manager|host|hostess|captain|steward|bartender|barista|cashier|receptionist|concierge|attendant|supervisor|staff\s+member|delivery\s+(?:boy|guy|partner|person))(?:\s+(?:named|called))?)?|(?:our|the|a)?\s*(?:waiter|waitress|server|chef|cook|manager|host|hostess|captain|steward|bartender|barista|cashier|receptionist|concierge|attendant|supervisor|staff\s+member|delivery\s+(?:boy|guy|partner|person))(?:\s+(?:named|called))?|(?:special\s+thanks|thanks|thank\s+you|kudos|shout[\s-]?out|hats\s+off|courtesy|compliments)\s+(?:to|goes\s+to|of)(?:\s+(?:our|the|a))?(?:\s+(?:waiter|waitress|server|chef|cook|manager|host|hostess|captain|steward|bartender|barista|cashier|receptionist|concierge|attendant|supervisor|staff\s+member))?)((?:\s*[,:\-]\s*|\s+))((?:(?:Mr|Mrs|Ms|Shri|Smt)\.?\s+)?[A-Za-z][A-Za-z'.-]*(?:\s+[A-Za-z][A-Za-z'.-]*){0,2})/gi,
    (fullMatch, trigger: string, sep: string, rawTail: string) => {
      const cleanedTail = rawTail.replace(/^(?:Mr|Mrs|Ms|Shri|Smt)\.?\s+/i, '');
      const hasHonorific = cleanedTail !== rawTail;
      const extracted = extractValidNamePrefix(cleanedTail, preserveSet, false);
      if (!extracted && !hasHonorific) return fullMatch;
      if (!extracted) return fullMatch;
      record('staff_name');
      return `${trigger}${sep}[STAFF NAME]${extracted.remainder}`;
    }
  );

  // 7b. Employee / staff names preceding a staff verb/role (e.g. "Ramesh served us", "Ms. Priya was our waiter")
  text = text.replace(
    /\b(?:(?:Mr|Mrs|Ms|Shri|Smt)\.?\s+)?([A-Z][a-z]{1,19}(?:\s+[A-Z][a-z]{1,19})?)\s+(was\s+(?:our|the|a)\s+(?:waiter|waitress|server|chef|manager|host|hostess|captain|steward|bartender|barista|attendant)|took\s+our\s+order|served\s+us|attended\s+(?:us|our\s+table)|handled\s+our\s+table|\(\s*(?:our\s+)?(?:waiter|waitress|server|chef|manager|host|captain)\s*\))/g,
    (fullMatch, rawName: string, actionPart: string) => {
      const extracted = extractValidNamePrefix(rawName, preserveSet, true);
      if (!extracted || extracted.remainder.trim().length > 0) return fullMatch;
      record('staff_name');
      return `[STAFF NAME] ${actionPart}`;
    }
  );

  // 8a. Self-identifying / signature person names
  text = text.replace(
    /\b(My name is|Signed,|Regards,|Thanks,|Contact\s+name\s*[:\-])\s+([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20}){0,2})/gi,
    (fullMatch, prefix: string, rawName: string) => {
      const extracted = extractValidNamePrefix(rawName, preserveSet, true);
      if (!extracted) return fullMatch;
      record('person_name');
      return `${prefix} [PERSON NAME]${extracted.remainder}`;
    }
  );

  // 8b. Companion / guest / interaction-context person names
  text = text.replace(
    /\b(my\s+(?:friend|wife|husband|partner|brother|sister|son|daughter|mother|father|colleague|cousin)|with\s+my\s+friend|spoke\s+(?:to|with)|talked\s+(?:to|with)|complained\s+to|met\s+with)\s+([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20})?)/gi,
    (fullMatch, trigger: string, rawName: string) => {
      const extracted = extractValidNamePrefix(rawName, preserveSet, true);
      if (!extracted) return fullMatch;
      record('person_name');
      return `${trigger} [PERSON NAME]${extracted.remainder}`;
    }
  );

  // 8c. Remaining honorifics + names (e.g. "Mr. Sharma", "Ms. Ananya Nair")
  text = text.replace(
    /\b(?:Mr|Mrs|Ms|Shri|Smt|Dr)\.?\s+([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20})?)/g,
    (fullMatch, rawName: string) => {
      const extracted = extractValidNamePrefix(rawName, preserveSet, true);
      if (!extracted) return fullMatch;
      record('person_name');
      return `[PERSON NAME]${extracted.remainder}`;
    }
  );

  const restored = unmaskExistingTokens(text, tokens);

  return {
    sanitizedText: restored.replace(/[ \t]{2,}/g, ' ').trim(),
    redactedCount: count,
    categories: Object.keys(categoryCounts),
    categoryCounts,
  };
}
