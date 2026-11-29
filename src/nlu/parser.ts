import { LanguageCode, MathBreakdown, ParsedUtterance } from '../types/ledger';
import { extractNumbersWithPositions, NumberMatch, normalizeDigits } from './indianNumbers';
import { detectLanguage } from './language';

const WAKE_WORD_REGEX = /^\s*(bol\s*khata|bolkhata|बोल\s*खाता|बोलखाता)[\s,।:-]*/i;

const YES_PATTERNS = [
  /^(haan|ha|han|hanji|haanji|haa|yes|yeah|yep|ok|okay|ji|ho|hoy|hyan|bilkul|barabar|sahi|sahi hai|theek|theek hai|thik|thik hai|kar do|kardo|jodo|jod do|bhejo|bhej do|send|add|aur|aur sunao|aur sunein|aage|हाँ|हां|हाँ जी|हां जी|सही है|सही|ठीक है|ठीक|होय|बरोबर|कर दो|जोड़ दो|भेजो|હા|હાં|હાં|ਹਾਂ|ਹਾਂਜੀ|হ্যাঁ|ঠিক আছে)$/i,
];

const NO_PATTERNS = [
  /^(nahi|nahin|na|naa|no|nope|cancel|mat|mat likho|rehne do|chhodo|hatao|galat|galat hai|galat hai hatao|mat bhejo|band karo|नहीं|नही|ना|गलत है|गलत|हटाओ|मत लिखो|रहने दो|नाही|नको|ના|નહીં|ਨਹੀਂ|না)$/i,
];

const UNDO_PATTERNS = [
  /\b(galat hai[\s,]*hatao|pichla hatao|pichli entry hatao|last entry hatao|undo|hatao|remove last|delete last)\b/i,
  /(गलत है.*हटाओ|पिछला हटाओ|पिछली एंट्री हटाओ|हटाओ)/,
];

const BALANCE_ALL_PATTERNS = [
  /\b(kiska paisa baaki|kiska paisa baki|kiska baaki|kiska baki|kis kis ka baaki|sabka hisaab|sabka hisab|sabka baaki|sabka baki|baaki list|baki list|all balance|who owes|konacha baki|konu baki|kar koto baki)\b/i,
  /(किसका पैसा बाकी|किसका बाकी|किस किस का बाकी|सबका हिसाब|सबका बाकी|कोणाचे बाकी|कोनाचे बाकी|કોનું બાકી|ਕਿਸਦਾ ਬਾਕੀ|কার কত বাকি)/,
];

// Use non-ASCII-safe boundaries (?=\s|$) instead of \b after Devanagari/regional words
const REMIND_CUE_REGEX =
  /(?:^|\s)(yaad dilao|yaad dila|yaad karavo|yaad karao|reminder|remind|whatsapp|message bhejo|msg bhejo|athvan|mone korao|याद दिलाओ|याद दिला|आठवण|યાદ કરાવો|ਯਾਦ ਕਰਾਓ|মনে করাও)(?=\s|$|[।?!,])/i;

const BALANCE_ONE_CUE_REGEX =
  /(?:^|\s)(kitna baaki|kitna baki|kitna paisa|kitne paise|kitna dena|hisaab|hisab|kitti baki|ketla baki|ketlu baki|kinne baaki|koto baki|how much|balance|owe|owes|कितना बाकी|कितने बाकी|कितने पैसे|कितना पैसा|हिसाब|किती बाकी|કેટલા બાકી|ਕਿੰਨੇ ਬਾਕੀ|কত বাকি)(?=\s|$|[।?!,])/i;

const JAMA_KEYWORDS =
  /(?:^|\s)(jama|diya|diye|de diya|de diye|de die|paid|pay|wapas|waapas|returned|received|mile|aaye|vasool|clear|dile|aapya|aapyu|ditte|ditta|diyeche|cash|जमा|दिए|दिया|दे दिए|दे दिया|वापस|मिले|आए|वसूल|दिले|આપ્યા|ਦਿੱਤੇ|দিয়েছে)(?=\s|$|[।?!,])/i;

const UDHAAR_KEYWORDS =
  /(?:^|\s)(udhaar|udhar|liya|li|liye|le gaya|le gayi|le liya|saman|saaman|likh do|daal do|ke naam|bill|took|bought|credit|ghetle|ghetla|lidha|lidhu|litte|litta|niyeche|kharida|ka|ki|ke|उधार|लिया|ली|लिए|सामान|लिख दो|डाल दो|के नाम|का|की|के|घेतले|લીધા|ਲਿੱਤੇ|নিয়েছে|ধার)(?=\s|$|[।?!,])/i;

const DAILY_SUMMARY_PATTERNS = [
  /\b(aaj ka hisaab|aaj ka hisab|aaj ka galla|today'?s? summary|aaj kitna udhaar|aaj kitna jama|aaj ki kamai|aaj ka khata|daily summary)\b/i,
  /(आज का हिसाब|आज का गल्ला|आज कितना उधार|आज कितना जमा)/,
];

const CUSTOMER_HISTORY_PATTERNS = [
  /(?:^|\s)(pichla hisaab|pichla hisab|pichli entry|history|transactions|kab paisa diya|kab diya|kab liya|kab aaya|ledger history|पिछला हिसाब|पिछली एंट्री|कब पैसा दिया|कब दिया|कब लिया)(?=\s|$|[।?!,])/i,
];

const UNIT_CANONICAL: Record<string, string> = {
  kilo: 'kg', kg: 'kg', kilogram: 'kg', किलो: 'kg',
  gram: 'g', gm: 'g', ग्राम: 'g',
  liter: 'L', litre: 'L', l: 'L', लीटर: 'L',
  packet: 'packet', pkt: 'packet', pack: 'packet', पैकेट: 'packet',
  bottle: 'bottle', बोतल: 'bottle',
  box: 'box', dabba: 'dabba', डब्बा: 'dabba',
  dozen: 'dozen', darjan: 'dozen', दर्जन: 'dozen',
  piece: 'pc', pieces: 'pc', pc: 'pc', pcs: 'pc', nag: 'pc', पीस: 'pc',
};

const RATE_CUE_REGEX =
  /^\s*(?:rupay|rupaye|rupees|rs|₹)?\s*(?:kilo|kg|liter|litre|packet|pkt|bottle|dozen|darjan|ka ek|ki ek|ke hisaab|ke hisab|wali|wala|each|per|प्रती|प्रति|किलो|का एक|की एक|वाली|वाला)(?=\s|$|[।?!,])/i;

function detectQuantityRateMath(
  normalizedText: string,
  numbers: NumberMatch[]
): { breakdown: MathBreakdown; consumedIndices: number[] } | null {
  for (let i = 0; i < numbers.length - 1; i++) {
    const qtyNum = numbers[i];
    const rateNum = numbers[i + 1];
    const between = normalizedText.slice(qtyNum.end, rateNum.start).trim();
    const afterRate = normalizedText.slice(rateNum.end, Math.min(normalizedText.length, rateNum.end + 35));

    if (!between || !RATE_CUE_REGEX.test(afterRate)) continue;
    // Skip if "between" explicitly signals a payment/split transaction rather than qty+item
    if (/(?:^|\s)(udhaar|udhar|jama|diya|diye|liya|aur|and|,)(?=\s|$)/i.test(between)) continue;

    const betweenWords = between
      .replace(/[।?!,;:"']/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (betweenWords.length === 0 || betweenWords.length > 4) continue;

    let unitLabel = 'pc';
    const itemWords: string[] = [];
    for (const w of betweenWords) {
      const lower = w.toLowerCase();
      if (UNIT_CANONICAL[lower]) {
        unitLabel = UNIT_CANONICAL[lower];
      } else if (!STOP_NOTE_WORDS.has(lower)) {
        itemWords.push(w);
      }
    }

    if (itemWords.length === 0) continue;
    const item = itemWords.join(' ');
    const total = Math.round(qtyNum.value * rateNum.value * 100) / 100;
    if (total <= 0) continue;

    const consumedIndices = [i, i + 1];
    const nextAfterRate = numbers[i + 2];
    if (
      nextAfterRate &&
      nextAfterRate.value === 1 &&
      /^\s*(?:ka|ki|का|की)\s+(?:ek|एक)(?=\s|$)/i.test(
        normalizedText.slice(rateNum.end, nextAfterRate.end + 1)
      )
    ) {
      consumedIndices.push(i + 2);
    }

    return {
      breakdown: {
        qty: qtyNum.value,
        unitLabel,
        rate: rateNum.value,
        total,
        item,
      },
      consumedIndices,
    };
  }
  return null;
}

const SETTLE_FULL_REGEX =
  /(?:^|\s)(saara|sara|poora|pura|full|sab|all|सारा|पूरा|सब)(?:\s+\w+){0,2}\s+(?:hisaab|hisab|baaki|baki|paisa|paise|udhaar|udhar|jama|clear|de diya|de diye|हिसाब|बाकी|पैसा|पैसे|उधार|जमा|दे दिया|दे दिए)(?=\s|$|[।?!,])/i;

const STOP_NOTE_WORDS = new Set([
  'ka', 'ki', 'ke', 'ko', 'ne', 'se', 'me', 'mein', 'par', 'pe',
  'liya', 'li', 'liye', 'diya', 'diye', 'de', 'di', 'tha', 'thi', 'the',
  'hai', 'hain', 'ho', 'gaya', 'gayi', 'udhaar', 'udhar', 'jama', 'kar', 'dena', 'mujhe',
  'rupaye', 'rupees', 'rs', 'inr', 'taka', 'paisa', 'paise',
  'aur', 'or', 'and', 'worth', 'of', 'for', 'paid', 'took', 'credit',
  'ghetle', 'dile', 'lidha', 'aapya', 'litte', 'ditte', 'niyeche', 'diyeche',
  'लिया', 'ली', 'लिए', 'दिया', 'दिए', 'का', 'की', 'के', 'को', 'ने', 'से', 'में', 'पर',
  'उधार', 'जमा', 'रुपये', 'रुपए', 'पैसे', 'पैसा', 'कर', 'देना', 'है', 'हैं', 'मुझे', 'था', 'थी',
]);

const NON_NAME_WORDS = new Set([
  'udhaar', 'udhar', 'jama', 'saman', 'saaman', 'paisa', 'paise', 'rupaye', 'rupees',
  'kitna', 'kiska', 'nahi', 'haan', 'kar', 'dena', 'mujhe', 'aaj', 'kal', 'abhi',
  'उधार', 'जमा', 'सामान', 'पैसा', 'पैसे', 'रुपए', 'रुपये', 'कितना', 'किसका',
  'नहीं', 'हाँ', 'कर', 'देना', 'मुझे', 'लिख', 'दो', 'दे', 'दिया', 'लिया', 'करना',
]);

function stripWakeWord(text: string): string {
  return text.replace(WAKE_WORD_REGEX, '').trim();
}

function cleanCustomerName(raw: string): string {
  let s = raw
    .replace(/[।?!,;:"']/g, ' ')
    .replace(/(?:^|\s)(sahab|shri|mr|mrs|श्री|साहब)(?=\s|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(aaj|kal|abhi|please|pls|bhai|आज|कल|अभी)\s+/i, '')
    .replace(/\s+(ne|ko|ka|ki|ke|se|e|la|yaanna|nu|na|da|di|de|er|ने|को|का|की|के|यांना|ला)$/i, '')
    .trim();

  // Title-case Latin words while keeping 'ji' lowercase
  s = s
    .split(' ')
    .filter(Boolean)
    .map((w) => {
      if (/^[a-z]+$/i.test(w)) {
        if (w.toLowerCase() === 'ji') return 'ji';
        return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      }
      return w;
    })
    .join(' ');

  return s;
}

function isUsableName(candidate: string): boolean {
  if (!candidate || candidate.length < 2) return false;
  if (/^\d+$/.test(candidate)) return false;
  const tokens = candidate.toLowerCase().split(/\s+/).filter(Boolean);
  // Reject if every token is a generic ledger/filler word
  if (tokens.every((t) => NON_NAME_WORDS.has(t))) return false;
  return true;
}

function extractCustomerFromClause(text: string, firstNumStart?: number): string | undefined {
  // 1. Check explicit Hindi/Marathi/Gujarati/Punjabi/Bengali subject markers: "<Name> ne/ko/e/la/nu"
  // Note: use (?=\s|$) instead of \b so Devanagari ने/को/का match!
  const subjectMatch = text.match(
    /^(.{2,40}?)\s+(?:ne|ko|e|la|yaanna|nu|na|da|di|de|er|ने|को|का|की|के|यांना|ला|એ)(?=\s|$)/i
  );
  if (subjectMatch) {
    const candidate = cleanCustomerName(subjectMatch[1]);
    if (isUsableName(candidate)) return candidate;
  }

  // 2. If there is text before the first number, that's usually the customer name in shop speech
  if (firstNumStart !== undefined && firstNumStart > 1) {
    const prefix = text.slice(0, firstNumStart).trim();
    const cleanedPrefix = prefix
      .replace(/(?:^|\s)(ne|ko|ka|ki|ke|took|paid|gave|owes|for|rs|rupees|₹|ने|को|का|की|के|रुपए|रुपये)$/i, '')
      .trim();
    const candidate = cleanCustomerName(cleanedPrefix);
    if (isUsableName(candidate)) {
      return candidate;
    }
  }

  // 3. Check English patterns: "Sharma took 450", "remind Sharma", "how much does Sharma owe"
  const engTook = text.match(/^([a-zA-Z\u0900-\u0DFF\s]{2,30}?)\s+(?:took|paid|owes|owe|gave)\b/i);
  if (engTook) {
    const candidate = cleanCustomerName(engTook[1]);
    if (isUsableName(candidate)) return candidate;
  }

  // 4. Check "<Name> ne saman liya" (missing amount case)
  const noNumSubject = text.match(
    /^([a-zA-Z\u0900-\u0DFF\s]{2,40}?)\s+(?:ne|ko|e|ने|को)\s+/i
  );
  if (noNumSubject) {
    const candidate = cleanCustomerName(noNumSubject[1]);
    if (isUsableName(candidate)) return candidate;
  }

  return undefined;
}

function extractItemNote(text: string): string | undefined {
  const norm = normalizeDigits(text);
  // Common pattern: "<num> ka <item> liya" or "<num> का <item> लिया"
  const kaMatch = norm.match(
    /\d+\s+(?:ka|ki|ke|rupaye ka|rupaye ki|worth of|of|का|की|के|रुपए का|रुपये का|रुपए की|रुपये की)\s+([^\d,।?!]+?)(?:\s+(?:liya|li|liye|ghetle|lidha|litte|niyeche|diya|diye|tha|hai|aur|लिया|ली|लिए|दिया|दिए|था|और|,)|$)/i
  );
  if (kaMatch && kaMatch[1]) {
    const words = kaMatch[1]
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 1 && !STOP_NOTE_WORDS.has(w.toLowerCase()));
    if (words.length > 0) {
      return words.slice(0, 3).join(' ');
    }
  }

  // Fallback: check known kirana/paan/sabzi items mentioned anywhere (Latin + Devanagari)
  const knownItems = norm.match(
    /(?:^|\s)(saman|saaman|doodh|sabzi|sabji|paan|supari|chai|chini|atta|aata|tel|chawal|dal|daal|biscuit|bread|namkeen|tambaku|gutkha|bidi|cigarette|kela|aam|aloo|pyaz|tamatar|milk|rice|sugar|oil|goods|ration|सामान|दूध|सब्ज़ी|सब्जी|पान|चाय|चीनी|आटा|तेल|चावल|दाल)(?=\s|$|[।?!,])/i
  );
  if (knownItems) {
    return knownItems[1].toLowerCase();
  }

  return undefined;
}

export interface ParseOptions {
  pendingMode?:
    | 'idle'
    | 'confirming_entry'
    | 'new_customer_confirm'
    | 'need_amount'
    | 'need_name'
    | 'disambiguate'
    | 'confirming_reminder'
    | 'balance_list';
  fallbackLanguage?: LanguageCode;
  confidence?: number;
}

/**
 * Deterministic, 100% offline NLU parser supporting Hindi, Hinglish, English,
 * Marathi, Gujarati, Punjabi, Bengali, and mixed code-switching.
 */
export function parseUtteranceOffline(rawInput: string, options: ParseOptions = {}): ParsedUtterance {
  const confidence = options.confidence ?? 1.0;
  const fallbackLang = options.fallbackLanguage ?? 'hinglish';
  const stripped = stripWakeWord(rawInput);
  const language = detectLanguage(stripped, fallbackLang);

  // Genuine noise / ultra-low confidence guard
  if (confidence > 0 && confidence < 0.32) {
    return { intent: 'unclear', language, confidence, rawText: rawInput };
  }
  const compact = stripped.replace(/[.,?!।\-_\s]+/g, '');
  if (!compact || compact.length < 2 || /^(hmm+|uh+|ah+|er+|hello|hi|test|ok\.\.\.)$/i.test(stripped.trim())) {
    return { intent: 'unclear', language, confidence, rawText: rawInput };
  }

  const normalized = normalizeDigits(stripped)
    .replace(/,/g, '')
    .replace(/₹/g, ' ')
    .replace(/\/-/g, ' ')
    .replace(/(\d)(rs|rupaye|rupees|taka|रुपए|रुपये)(?=\s|$)/gi, '$1 ')
    .trim();
  const numbers = extractNumbersWithPositions(normalized);
  const mode = options.pendingMode ?? 'idle';

  // 1. Disambiguation state ("Kaun se Sharma ji: Ramesh ya Suresh?")
  if (mode === 'disambiguate') {
    if (/(?:^|\s)(pehle|pehla|first|1|ek|one|पहले|पहला)(?=\s|$)/i.test(normalized)) {
      return { intent: 'disambiguate', language, choiceIndex: 0, confidence, rawText: rawInput };
    }
    if (/(?:^|\s)(doosra|dusra|doosre|dusre|second|2|do|two|दूसरा|दूसरे)(?=\s|$)/i.test(normalized)) {
      return { intent: 'disambiguate', language, choiceIndex: 1, confidence, rawText: rawInput };
    }
    if (NO_PATTERNS.some((p) => p.test(normalized))) {
      return { intent: 'confirm_no', language, confidence, rawText: rawInput };
    }
    return {
      intent: 'disambiguate',
      language,
      choiceText: cleanCustomerName(normalized),
      confidence,
      rawText: rawInput,
    };
  }

  // 2. Waiting for missing amount ("Kitne ka? Dobara boliye.")
  if (mode === 'need_amount') {
    if (NO_PATTERNS.some((p) => p.test(normalized))) {
      return { intent: 'confirm_no', language, confidence, rawText: rawInput };
    }
    if (numbers.length > 0) {
      const isJama = JAMA_KEYWORDS.test(normalized) && !UDHAAR_KEYWORDS.test(normalized);
      return {
        intent: 'transaction',
        language,
        udhaar: isJama ? 0 : numbers[0].value,
        jama: isJama ? numbers[0].value : 0,
        confidence,
        rawText: rawInput,
      };
    }
    return { intent: 'unclear', language, confidence, rawText: rawInput };
  }

  // 3. Waiting for missing customer name ("Kiska naam likhun? Naam boliye.")
  if (mode === 'need_name') {
    if (NO_PATTERNS.some((p) => p.test(normalized))) {
      return { intent: 'confirm_no', language, confidence, rawText: rawInput };
    }
    const candidate = cleanCustomerName(normalized);
    if (isUsableName(candidate)) {
      return {
        intent: 'transaction',
        language,
        customerName: candidate,
        confidence,
        rawText: rawInput,
      };
    }
    return { intent: 'unclear', language, confidence, rawText: rawInput };
  }

  // 4. Confirmation states ("Sahi hai?", "Jodun?", "Bhejun?", "Aur sunein?")
  if (
    mode === 'confirming_entry' ||
    mode === 'new_customer_confirm' ||
    mode === 'confirming_reminder' ||
    mode === 'balance_list'
  ) {
    // Check inline correction FIRST: e.g., "nahi, 350 tha" or "200 jama tha"
    if (mode === 'confirming_entry' && numbers.length > 0) {
      const correctedVal = numbers[numbers.length - 1].value;
      const isJamaCorrection = JAMA_KEYWORDS.test(normalized);
      return {
        intent: 'correct_amount',
        language,
        correctedAmount: correctedVal,
        correctedField: isJamaCorrection ? 'jama' : 'udhaar',
        confidence,
        rawText: rawInput,
      };
    }

    const hasYes =
      YES_PATTERNS.some((p) => p.test(normalized)) ||
      /(?:^|\s)(haan|ha|hanji|haanji|sahi hai|theek hai|yes|ok|bhej|jod|aur|हाँ|हां|सही है|ठीक है|जी|होय|बरोबर|હા|હાં|ਹਾਂ|হ্যাঁ)(?=\s|$|[।?!,])/i.test(
        normalized
      );
    const hasNo =
      NO_PATTERNS.some((p) => p.test(normalized)) ||
      /(?:^|\s)(galat|hatao|nahi|nahin|cancel|mat|no|rehne do|गलत|हटाओ|नहीं|नही|ना|मत|नाही|नको|ના|નહીં|ਨਹੀਂ|না)(?=\s|$|[।?!,])/i.test(
        normalized
      );

    if (hasYes && !hasNo) {
      return { intent: 'confirm_yes', language, confidence, rawText: rawInput };
    }
    if (hasNo) {
      return { intent: 'confirm_no', language, confidence, rawText: rawInput };
    }

    return { intent: 'unclear', language, confidence, rawText: rawInput };
  }

  // 5. Global Undo (outside pending confirmation)
  if (UNDO_PATTERNS.some((p) => p.test(normalized))) {
    return { intent: 'undo', language, confidence, rawText: rawInput };
  }

  // 6. Balance All Query ("Kiska paisa baaki hai?")
  if (BALANCE_ALL_PATTERNS.some((p) => p.test(normalized))) {
    return { intent: 'balance_all', language, confidence, rawText: rawInput };
  }

  // 6b. Daily Summary ("Aaj ka galla", "Aaj ka hisaab batao")
  if (DAILY_SUMMARY_PATTERNS.some((p) => p.test(normalized))) {
    return { intent: 'daily_summary', language, confidence, rawText: rawInput };
  }

  // 6c. Customer Dispute History ("Gupta ji ka pichla hisaab batao", "Suresh Sharma ki history")
  if (CUSTOMER_HISTORY_PATTERNS.some((p) => p.test(normalized))) {
    const beforeCue = normalized.split(CUSTOMER_HISTORY_PATTERNS[0])[0] ?? '';
    let name = extractCustomerFromClause(beforeCue);
    if (!name && beforeCue.trim().length >= 2) {
      const cand = cleanCustomerName(beforeCue);
      if (isUsableName(cand)) name = cand;
    }
    if (name) {
      return {
        intent: 'customer_history',
        language,
        customerName: name,
        confidence,
        rawText: rawInput,
      };
    }
  }

  // 7. Reminder Query ("Sharma ji ko yaad dilao")
  if (REMIND_CUE_REGEX.test(normalized)) {
    const beforeCue = normalized.split(REMIND_CUE_REGEX)[0] ?? '';
    let name = extractCustomerFromClause(beforeCue);
    if (!name) {
      const afterRemind = normalized.match(/\bremind\s+([a-zA-Z\u0900-\u0DFF\s]{2,30})/i);
      if (afterRemind) name = cleanCustomerName(afterRemind[1]);
    }
    if (!name && beforeCue.trim().length >= 2) {
      const cand = cleanCustomerName(beforeCue);
      if (isUsableName(cand)) name = cand;
    }
    if (!name) {
      return { intent: 'unclear', language, confidence, rawText: rawInput };
    }
    return {
      intent: 'remind',
      language,
      customerName: name,
      confidence,
      rawText: rawInput,
    };
  }

  // 8. Single Customer Balance Query ("Sharma ji ka kitna baaki hai?")
  if (BALANCE_ONE_CUE_REGEX.test(normalized) && numbers.length === 0 && !SETTLE_FULL_REGEX.test(normalized)) {
    const beforeCue = normalized.split(BALANCE_ONE_CUE_REGEX)[0] ?? '';
    let name = extractCustomerFromClause(beforeCue);
    if (!name) {
      const engOwe = normalized.match(/(?:does|is)\s+([a-zA-Z\u0900-\u0DFF\s]{2,25}?)\s+(?:owe|balance)/i);
      if (engOwe) {
        const cand = cleanCustomerName(engOwe[1]);
        if (isUsableName(cand)) name = cand;
      }
    }
    if (!name && beforeCue.trim().length >= 2) {
      const cand = cleanCustomerName(beforeCue);
      if (isUsableName(cand)) name = cand;
    }
    if (!name) {
      return { intent: 'balance_all', language, confidence, rawText: rawInput };
    }
    return {
      intent: 'balance_one',
      language,
      customerName: name,
      confidence,
      rawText: rawInput,
    };
  }

  // 9. Transaction Intent
  const firstNumStart = numbers.length > 0 ? numbers[0].start : undefined;
  let customerName = extractCustomerFromClause(normalized, firstNumStart);

  // Handle "450 ka saman Sharma ji ne liya" or "100 rupaye Ramesh ko"
  if (!customerName) {
    const midSubject = normalized.match(
      /(?:^|\s)([A-Za-z\u0900-\u0DFF]+(?:\s+(?:ji|जी|bhai|भाई|sharma|शर्मा|gupta|गुप्ता|verma|वर्मा|patel|पटेल))?)\s+(?:ne|ko|e|ने|को|का|की|के)(?=\s|$)/i
    );
    if (midSubject) {
      const cand = cleanCustomerName(midSubject[1]);
      if (isUsableName(cand)) customerName = cand;
    }
  }

  // If neither name nor number is usable (and not a full settlement), reject as unclear noise
  const isSettleFull = numbers.length === 0 && SETTLE_FULL_REGEX.test(normalized);
  if (!customerName && numbers.length === 0 && !isSettleFull) {
    return { intent: 'unclear', language, confidence, rawText: rawInput };
  }

  // If confidence is mediocre (0.32-0.44) AND no clear customer name was extracted, reject as noise
  if (confidence > 0 && confidence < 0.45 && !customerName) {
    return { intent: 'unclear', language, confidence, rawText: rawInput };
  }

  if (isSettleFull && customerName) {
    return {
      intent: 'transaction',
      language,
      customerName,
      settleFull: true,
      confidence,
      rawText: rawInput,
    };
  }

  // Assign numbers to udhaar / jama (handling spoken rate × qty math first)
  let udhaar: number | undefined;
  let jama: number | undefined;
  let mathBreakdown: MathBreakdown | undefined;
  let computedNote: string | undefined;

  const rateMath = numbers.length >= 2 ? detectQuantityRateMath(normalized, numbers) : null;

  if (rateMath) {
    const { breakdown, consumedIndices } = rateMath;
    mathBreakdown = breakdown;
    computedNote =
      breakdown.unitLabel === 'pc'
        ? `${breakdown.qty} ${breakdown.item} @ ₹${breakdown.rate}`
        : `${breakdown.qty} ${breakdown.unitLabel} ${breakdown.item} @ ₹${breakdown.rate}`;

    const afterMath = normalized.slice(numbers[consumedIndices[1]].end);
    const isPureJama = JAMA_KEYWORDS.test(afterMath) && !UDHAAR_KEYWORDS.test(afterMath);
    udhaar = isPureJama ? 0 : breakdown.total;
    jama = isPureJama ? breakdown.total : 0;

    // Handle any remaining payment number after the rate expression
    numbers.forEach((num, idx) => {
      if (consumedIndices.includes(idx)) return;
      const afterSlice = normalized.slice(num.end);
      if (JAMA_KEYWORDS.test(afterSlice)) {
        jama = (jama || 0) + num.value;
      } else {
        udhaar = (udhaar || 0) + num.value;
      }
    });
  } else if (numbers.length === 1) {
    const num = numbers[0];
    const windowAfter = normalized.slice(num.end, Math.min(normalized.length, num.end + 40));
    const windowBefore = normalized.slice(Math.max(0, num.start - 25), num.start);
    const context = `${windowBefore} ${windowAfter}`;

    if (
      JAMA_KEYWORDS.test(context) &&
      !/(?:^|\s)(ka saman|ka doodh|का सामान|का दूध|udhaar|udhar|उधार|liya|लिया|took|ghetle|lidha|litte|niyeche)(?=\s|$)/i.test(
        context
      )
    ) {
      udhaar = 0;
      jama = num.value;
    } else {
      udhaar = num.value;
      jama = 0;
    }
  } else if (numbers.length >= 2) {
    let assignedUdhaar = 0;
    let assignedJama = 0;

    numbers.forEach((num, idx) => {
      const prevEnd = idx === 0 ? 0 : numbers[idx - 1].end;
      const nextStart = idx + 1 < numbers.length ? numbers[idx + 1].start : normalized.length;
      const afterSlice = normalized.slice(num.end, nextStart);
      // Only consider before-clause words after a separator ('aur'/'and'/','), so previous number's label doesn't bleed over
      const rawBefore = normalized.slice(prevEnd, num.start);
      const beforeParts = rawBefore.split(/(?:\b(?:aur|and)\b|,|और)/i);
      const beforeSlice = beforeParts[beforeParts.length - 1] || '';

      const afterHasJama = JAMA_KEYWORDS.test(afterSlice);
      const afterHasUdhaar = UDHAAR_KEYWORDS.test(afterSlice);

      let isJama = false;
      let isUdhaar = false;
      if (afterHasJama && !afterHasUdhaar) {
        isJama = true;
      } else if (afterHasUdhaar && !afterHasJama) {
        isUdhaar = true;
      } else {
        const beforeHasJama = /(?:^|\s)(jama|जमा)(?=\s|$)/i.test(beforeSlice);
        const beforeHasUdhaar = /(?:^|\s)(udhaar|udhar|उधार)(?=\s|$)/i.test(beforeSlice);
        isJama = afterHasJama || beforeHasJama;
        isUdhaar = afterHasUdhaar || beforeHasUdhaar;
      }

      if (isJama && !isUdhaar) {
        assignedJama += num.value;
      } else if (idx === 1 && assignedUdhaar > 0 && !isUdhaar) {
        assignedJama += num.value;
      } else {
        assignedUdhaar += num.value;
      }
    });

    udhaar = assignedUdhaar;
    jama = assignedJama;
  }

  const itemNote = computedNote || extractItemNote(normalized);

  // If a clear amount was spoken (e.g. "100 rupaye kar dena hai") but no customer name,
  // return transaction with customerName undefined so the app asks "Kiska naam likhun?"
  return {
    intent: 'transaction',
    language,
    customerName,
    udhaar,
    jama,
    mathBreakdown,
    itemNote,
    confidence,
    rawText: rawInput,
  };
}

/**
 * Hybrid NLU entry point: uses optional Gemini/LLM endpoint when online & configured,
 * and seamlessly uses/falls back to our deterministic offline parser.
 */
export async function parseUtterance(
  rawInput: string,
  options: ParseOptions & { isOnline?: boolean; llmApiKey?: string } = {}
): Promise<ParsedUtterance> {
  const offlineResult = parseUtteranceOffline(rawInput, options);

  const apiKey = options.llmApiKey?.trim();
  if (!options.isOnline || !apiKey || (options.pendingMode && options.pendingMode !== 'idle')) {
    return offlineResult;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    const prompt = `Extract JSON for Indian kirana udhaar ledger from: "${rawInput}".
Return ONLY valid JSON with keys:
{"intent":"transaction|balance_all|balance_one|remind|undo|unclear","customerName":string|null,"udhaar":number|null,"jama":number|null,"itemNote":string|null}
Understand Hindi, Hinglish, Marathi, Gujarati, Punjabi, Bengali, spoken numbers (sawa sau=125, dhai sau=250, dedh sau=150, paanch sau=500, do hazaar=2000), and Devanagari digits.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, responseMimeType: 'application/json' },
        }),
      }
    );
    clearTimeout(timeoutId);

    if (!res.ok) return offlineResult;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return offlineResult;
    const parsed = JSON.parse(text);

    if (parsed && parsed.intent) {
      return {
        ...offlineResult,
        intent: parsed.intent,
        customerName: parsed.customerName ?? offlineResult.customerName,
        udhaar: typeof parsed.udhaar === 'number' ? parsed.udhaar : offlineResult.udhaar,
        jama: typeof parsed.jama === 'number' ? parsed.jama : offlineResult.jama,
        itemNote: parsed.itemNote ?? offlineResult.itemNote,
      };
    }
  } catch {
    // Silent instant fallback to offline parser
  }

  return offlineResult;
}
