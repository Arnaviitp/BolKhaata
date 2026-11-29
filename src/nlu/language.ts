import { Customer, DailySummaryData, LanguageCode, ShopSettings, TransactionEntry } from '../types/ledger';

export const LANGUAGE_TO_BCP47: Record<LanguageCode, string> = {
  hi: 'hi-IN',
  hinglish: 'hi-IN',
  en: 'en-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  bn: 'bn-IN',
};

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  hi: 'हिन्दी',
  hinglish: 'Hinglish',
  en: 'English',
  mr: 'मराठी',
  gu: 'ગુજરાતી',
  pa: 'ਪੰਜਾਬੀ',
  bn: 'বাংলা',
};

/**
 * Detects language from the owner's utterance without asking them to pick one.
 * Handles Unicode scripts (Devanagari, Gujarati, Gurmukhi, Bengali) plus Romanized Hinglish & regional code-switching.
 */
export function detectLanguage(text: string, fallback: LanguageCode = 'hinglish'): LanguageCode {
  const trimmed = text.trim();
  if (!trimmed) return fallback;

  // Script detection
  if (/[\u0A80-\u0AFF]/.test(trimmed)) return 'gu'; // Gujarati
  if (/[\u0A00-\u0A7F]/.test(trimmed)) return 'pa'; // Gurmukhi (Punjabi)
  if (/[\u0980-\u09FF]/.test(trimmed)) return 'bn'; // Bengali

  if (/[\u0900-\u097F]/.test(trimmed)) {
    // Distinguish Marathi vs Hindi in Devanagari
    if (/(घेतले|दिले|आहे|किती|होय|पाहिजे|आठवण|शंभर|यांना|रुपये|बाकी आहेत)/.test(trimmed)) {
      return 'mr';
    }
    return 'hi';
  }

  const lower = trimmed.toLowerCase();

  // Romanized Marathi cues
  if (/\b(ghetle|dile|kitti|ahe|aahe|hoy|athvan|shambhar|konacha|yaanna|nako)\b/.test(lower)) {
    return 'mr';
  }
  // Romanized Gujarati cues
  if (/\b(lidha|lidhu|aapya|aapyu|chhe|ketla|ketlu|karavo|konu|nathi)\b/.test(lower)) {
    return 'gu';
  }
  // Romanized Punjabi cues
  if (/\b(litte|litta|ditta|ditte|kinne|haanji|veere|paji|karao|baki ne)\b/.test(lower)) {
    return 'pa';
  }
  // Romanized Bengali cues
  if (/\b(niyeche|diyeche|koto|taka|hyan|mone korao|baki ache|dada)\b/.test(lower)) {
    return 'bn';
  }

  // Hinglish cues
  if (
    /\b(ne|ka|ki|ke|ko|liya|li|diya|diye|de|udhaar|udhar|jama|baaki|baki|saman|saaman|paisa|paise|kitna|kiska|haan|ha|nahi|naa|sahi|galat|hatao|yaad|dilao|tha|thi|ho|gaya|sau|hazaar|hajar|sawa|dhai|dedh|sadhe|paune|ji|bhai|aur|sunein|pehle|doosra|wala)\b/.test(
      lower
    )
  ) {
    return 'hinglish';
  }

  // English cues
  if (/\b(took|paid|credit|balance|owes|owe|remind|reminder|yes|no|cancel|undo|correct|how|much|who|whose|wrong|remove|delete|goods|items)\b/.test(lower)) {
    return 'en';
  }

  return fallback;
}

/**
 * Formats an amount as a plain full number (never abbreviated like 1.5k or 2k).
 */
export function fullNumber(amount: number): string {
  return String(Math.round(amount));
}

export function msgAwaazSaafNahi(lang: LanguageCode): string {
  switch (lang) {
    case 'hi':
      return 'आवाज़ साफ़ नहीं आई, दोबारा बोलिए।';
    case 'en':
      return 'Voice was not clear, please say that again.';
    case 'mr':
      return 'आवाज नीट आला नाही, पुन्हा बोला.';
    case 'gu':
      return 'અવાજ સ્પષ્ટ આવ્યો નહીં, ફરી બોલો.';
    case 'pa':
      return 'ਆਵਾਜ਼ ਸਾਫ਼ ਨਹੀਂ ਆਈ, ਦੁਬਾਰਾ ਬੋਲੋ।';
    case 'bn':
      return 'আওয়াজ পরিষ্কার শোনা যায়নি, আবার বলুন।';
    default:
      return 'Awaaz saaf nahi aayi, dobara boliye.';
  }
}

export function msgReadbackConfirm(
  lang: LanguageCode,
  name: string,
  udhaar: number,
  jama: number,
  baaki: number,
  itemNote?: string
): string {
  const u = fullNumber(udhaar);
  const j = fullNumber(jama);
  const b = fullNumber(baaki);
  const itemPrefix = itemNote ? `${itemNote}, ` : '';

  switch (lang) {
    case 'en':
      return `${name}, ${itemPrefix}${u} credit, ${j} paid, ${b} balance. Is that right?`;
    case 'mr':
      return `${name}, ${itemPrefix}${u} उधार, ${j} जमा, ${b} बाकी. बरोबर आहे का?`;
    case 'gu':
      return `${name}, ${itemPrefix}${u} ઉધાર, ${j} જમા, ${b} બાકી. બરાબર છે?`;
    case 'pa':
      return `${name}, ${itemPrefix}${u} ਉਧਾਰ, ${j} ਜਮ੍ਹਾ, ${b} ਬਾਕੀ। ਸਹੀ ਹੈ?`;
    case 'bn':
      return `${name}, ${itemPrefix}${u} ধার, ${j} জমা, ${b} বাকি। ঠিক আছে?`;
    case 'hi':
      return `${name}, ${itemPrefix}${u} उधार, ${j} जमा, ${b} बाकी। सही है?`;
    default:
      return `${name}, ${itemPrefix}${u} udhaar, ${j} jama, ${b} baaki. Sahi hai?`;
  }
}

export function msgOfflineMicFallback(lang: LanguageCode): string {
  switch (lang) {
    case 'hi':
      return 'इंटरनेट नहीं है — Wispr या टाइप करके बोल दें।';
    case 'en':
      return 'No internet — dictate with Wispr or type below.';
    default:
      return 'Internet nahi hai — Wispr ya type karke bol dein.';
  }
}

export function msgDailySummary(lang: LanguageCode, summary: DailySummaryData): string {
  const u = fullNumber(summary.todayUdhaar);
  const j = fullNumber(summary.todayJama);
  const c = fullNumber(summary.txCount);
  const top = summary.topCustomer && summary.topCustomer.balance > 0
    ? summary.topCustomer
    : undefined;

  if (lang === 'en') {
    return top
      ? `Today: ${c} entries, ${u} credit, ${j} paid; top pending is ${top.displayName} ${fullNumber(top.balance)}.`
      : `Today: ${c} entries, ${u} credit, ${j} paid.`;
  }
  if (lang === 'hi') {
    return top
      ? `आज ${c} एंट्री: ${u} उधार, ${j} जमा; सबसे ज़्यादा ${top.displayName} के ${fullNumber(top.balance)} बाकी हैं।`
      : `आज ${c} एंट्री: ${u} उधार, ${j} जमा हुए।`;
  }
  return top
    ? `Aaj ${c} entry: ${u} udhaar, ${j} jama; sabse zyada ${top.displayName} ke ${fullNumber(top.balance)} baaki hain.`
    : `Aaj ${c} entry: ${u} udhaar, ${j} jama hue.`;
}

export function formatRelativeDay(ts: number, lang: LanguageCode): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(ts);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86400000);
  if (diffDays === 0) return lang === 'en' ? 'Today' : 'Aaj';
  if (diffDays === 1) return lang === 'en' ? 'Yesterday' : 'Kal';
  return `${diffDays}d ago`;
}

export function msgCustomerHistory(
  lang: LanguageCode,
  customer: Customer,
  entries: TransactionEntry[]
): string {
  if (entries.length === 0) {
    return lang === 'en'
      ? `No recorded entries yet for ${customer.displayName}.`
      : `${customer.displayName} ki abhi koi entry nahi hai.`;
  }

  const parts = entries.slice(0, 3).map((e) => {
    const day = formatRelativeDay(e.createdAt, lang);
    const note = e.note ? ` ${e.note}` : '';
    if (e.udhaar > 0 && e.jama > 0) {
      return `${day}${note} ${fullNumber(e.udhaar)} udhaar ${fullNumber(e.jama)} jama`;
    }
    if (e.jama > 0) {
      return `${day}${note} ${fullNumber(e.jama)} jama`;
    }
    return `${day}${note} ${fullNumber(e.udhaar)} udhaar`;
  });

  return lang === 'en'
    ? `${customer.displayName} recent: ${parts.join(', ')}.`
    : `${customer.displayName} ka pichla hisaab: ${parts.join(', ')}.`;
}

export function msgSaved(lang: LanguageCode): string {
  switch (lang) {
    case 'hi':
      return 'हो गया।';
    case 'en':
      return 'Saved.';
    case 'mr':
      return 'झाले.';
    case 'gu':
      return 'થઈ ગયું.';
    case 'pa':
      return 'ਹੋ ਗਿਆ।';
    case 'bn':
      return 'হয়ে গেছে।';
    default:
      return 'Ho gaya.';
  }
}

export function msgDiscarded(lang: LanguageCode): string {
  switch (lang) {
    case 'hi':
      return 'हटा दिया।';
    case 'en':
      return 'Removed.';
    case 'mr':
      return 'काढून टाकले.';
    case 'gu':
      return 'કાઢી નાખ્યું.';
    case 'pa':
      return 'ਹਟਾ ਦਿੱਤਾ।';
    case 'bn':
      return 'মুছে দেওয়া হয়েছে।';
    default:
      return 'Hata diya.';
  }
}

export function msgUndoSaved(lang: LanguageCode): string {
  switch (lang) {
    case 'hi':
      return 'पिछली एंट्री हटा दी।';
    case 'en':
      return 'Last entry removed.';
    case 'mr':
      return 'शेवटची नोंद काढली.';
    case 'gu':
      return 'છેલ્લી નોંધ કાઢી નાખી.';
    case 'pa':
      return 'ਪਿਛਲੀ ਐਂਟਰੀ ਹਟਾ ਦਿੱਤੀ।';
    case 'bn':
      return 'শেষ এন্ট্রি মুছে দেওয়া হয়েছে।';
    default:
      return 'Pichli entry hata di.';
  }
}

export function msgNotSavedTimeout(lang: LanguageCode): string {
  switch (lang) {
    case 'hi':
      return 'सेव नहीं किया।';
    case 'en':
      return 'Not saved.';
    case 'mr':
      return 'सेव्ह केले नाही.';
    case 'gu':
      return 'સેવ કર્યું નથી.';
    case 'pa':
      return 'ਸੇਵ ਨਹੀਂ ਕੀਤਾ।';
    case 'bn':
      return 'সেভ করা হয়নি।';
    default:
      return 'Save nahi kiya.';
  }
}

export function msgAskConfirmAgain(lang: LanguageCode): string {
  switch (lang) {
    case 'hi':
      return 'समझ नहीं आया, सही है? हाँ या नहीं बोलिए।';
    case 'en':
      return 'Did not catch that, is it right? Say yes or no.';
    case 'mr':
      return 'समजले नाही, बरोबर आहे का? होय किंवा नाही बोला.';
    case 'gu':
      return 'સમજાયું નહીં, બરાબર છે? હા કે ના બોલો.';
    case 'pa':
      return 'ਸਮਝ ਨਹੀਂ ਆਇਆ, ਸਹੀ ਹੈ? ਹਾਂ ਜਾਂ ਨਹੀਂ ਬੋਲੋ।';
    case 'bn':
      return 'বুঝতে পারিনি, ঠিক আছে? হ্যাঁ বা না বলুন।';
    default:
      return 'Samajh nahi aaya, sahi hai? Haan ya nahi boliye.';
  }
}

export function msgMissingAmount(lang: LanguageCode, attempt: number): string {
  if (attempt >= 2) {
    switch (lang) {
      case 'hi':
        return 'धीरे-धीरे बोलिए, या नीचे से चुनिए।';
      case 'en':
        return 'Speak slowly, or tap an amount below.';
      case 'mr':
        return 'हळू बोला, किंवा खालील रक्कम निवडा.';
      case 'gu':
        return 'ધીમે બોલો, અથવા નીચેથી રકમ પસંદ કરો.';
      case 'pa':
        return 'ਹੌਲੀ ਬੋਲੋ, ਜਾਂ ਹੇਠਾਂ ਤੋਂ ਰਕਮ ਚੁਣੋ।';
      case 'bn':
        return 'ধীরে বলুন, অথবা নিচ থেকে টাকা বাছুন।';
      default:
        return 'Dheere dheere boliye, ya neeche se chuniye.';
    }
  }
  switch (lang) {
    case 'hi':
      return 'कितने का? दोबारा बोलिए।';
    case 'en':
      return 'How much was it? Please say again.';
    case 'mr':
      return 'किती रुपयांचे? पुन्हा बोला.';
    case 'gu':
      return 'કેટલાનું? ફરી બોલો.';
    case 'pa':
      return 'ਕਿੰਨੇ ਦਾ? ਦੁਬਾਰਾ ਬੋਲੋ।';
    case 'bn':
      return 'কত টাকার? আবার বলুন।';
    default:
      return 'Kitne ka? Dobara boliye.';
  }
}

export function msgMissingName(lang: LanguageCode): string {
  switch (lang) {
    case 'hi':
      return 'किसका नाम लिखूँ? नाम बोलिए।';
    case 'en':
      return 'Which customer? Please say the name.';
    case 'mr':
      return 'कोणाचे नाव लिहू? नाव बोला.';
    case 'gu':
      return 'કોનું નામ લખું? નામ બોલો.';
    case 'pa':
      return 'ਕਿਸਦਾ ਨਾਮ ਲਿਖਾਂ? ਨਾਮ ਬੋਲੋ।';
    case 'bn':
      return 'কার নাম লিখব? নাম বলুন।';
    default:
      return 'Kiska naam likhun? Naam boliye.';
  }
}

export function msgDisambiguate(lang: LanguageCode, queryName: string, candidates: Customer[]): string {
  const first = candidates[0]?.displayName.split(' ')[0] ?? 'pehle';
  const second = candidates[1]?.displayName.split(' ')[0] ?? 'doosra';
  switch (lang) {
    case 'en':
      return `Which ${queryName}: ${first} or ${second}?`;
    case 'mr':
      return `कोणते ${queryName}: ${first} की ${second}?`;
    case 'gu':
      return `કયા ${queryName}: ${first} કે ${second}?`;
    case 'pa':
      return `ਕਿਹੜੇ ${queryName}: ${first} ਜਾਂ ${second}?`;
    case 'bn':
      return `কোন ${queryName}: ${first} না ${second}?`;
    case 'hi':
      return `कौन से ${queryName}: ${first} या ${second}?`;
    default:
      return `Kaun se ${queryName}: ${first} ya ${second}?`;
  }
}

export function msgNewCustomer(lang: LanguageCode, name: string): string {
  switch (lang) {
    case 'en':
      return `New name, ${name}. Add them?`;
    case 'mr':
      return `नवीन नाव, ${name}. जोडू का?`;
    case 'gu':
      return `નવું નામ, ${name}. ઉમેરું?`;
    case 'pa':
      return `ਨਵਾਂ ਨਾਮ, ${name}। ਜੋੜਾਂ?`;
    case 'bn':
      return `নতুন নাম, ${name}। যোগ করব?`;
    case 'hi':
      return `नया नाम, ${name}। जोड़ूं?`;
    default:
      return `Naya naam, ${name}. Jodun?`;
  }
}

export function msgSingleBalance(lang: LanguageCode, name: string, balance: number): string {
  const b = fullNumber(balance);
  if (balance <= 0) {
    switch (lang) {
      case 'en':
        return `${name} has zero balance due.`;
      case 'mr':
        return `${name} यांचे काहीही बाकी नाही.`;
      case 'gu':
        return `${name} નું કોઈ બાકી નથી.`;
      case 'pa':
        return `${name} ਦਾ ਕੋਈ ਬਾਕੀ ਨਹੀਂ ਹੈ।`;
      case 'bn':
        return `${name}-এর কোনো বাকি নেই।`;
      case 'hi':
        return `${name} का कोई पैसा बाकी नहीं है।`;
      default:
        return `${name} ka koi paisa baaki nahi hai.`;
    }
  }
  switch (lang) {
    case 'en':
      return `${name} owes ${b} rupees.`;
    case 'mr':
      return `${name} यांचे ${b} रुपये बाकी आहेत.`;
    case 'gu':
      return `${name} ના ${b} રૂપિયા બાકી છે.`;
    case 'pa':
      return `${name} ਦੇ ${b} ਰੁਪਏ ਬਾਕੀ ਹਨ।`;
    case 'bn':
      return `${name}-এর ${b} টাকা বাকি আছে।`;
    case 'hi':
      return `${name} के ${b} रुपये बाकी हैं।`;
    default:
      return `${name} ke ${b} rupaye baaki hain.`;
  }
}

export function msgBalanceList(lang: LanguageCode, chunk: Customer[], hasMore: boolean): string {
  if (chunk.length === 0) {
    switch (lang) {
      case 'en':
        return 'No pending balances right now.';
      case 'mr':
        return 'सध्या कोणाचेही पैसे बाकी नाहीत.';
      case 'gu':
        return 'હાલમાં કોઈના પૈસા બાકી નથી.';
      case 'pa':
        return 'ਇਸ ਵੇਲੇ ਕਿਸੇ ਦੇ ਪੈਸੇ ਬਾਕੀ ਨਹੀਂ ਹਨ।';
      case 'bn':
        return 'এখন কারও টাকা বাকি নেই।';
      case 'hi':
        return 'अभी किसी का पैसा बाकी नहीं है।';
      default:
        return 'Abhi kisi ka paisa baaki nahi hai.';
    }
  }

  const parts = chunk.map((c) => `${c.displayName} ${fullNumber(c.balance)}`);
  const joined = parts.join(', ');

  if (!hasMore) {
    switch (lang) {
      case 'en':
        return `Pending: ${joined}.`;
      default:
        return `Baaki: ${joined}.`;
    }
  }

  switch (lang) {
    case 'en':
      return `${joined}. Hear more?`;
    case 'mr':
      return `${joined}. आणखी ऐकायचे का?`;
    case 'gu':
      return `${joined}. વધુ સાંભળવું છે?`;
    case 'pa':
      return `${joined}। ਹੋਰ ਸੁਣੋਗੇ?`;
    case 'bn':
      return `${joined}। আরও শুনবেন?`;
    case 'hi':
      return `${joined}। और सुनें?`;
    default:
      return `${joined}. Aur sunein?`;
  }
}

export function buildUpiPayLink(settings: ShopSettings, amount: number): string {
  const pa = settings.upiId.trim() || 'bolkhata@upi';
  const pn = settings.shopName.trim() || 'BolKhata Shop';
  const am = fullNumber(Math.max(1, amount));
  return `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${am}&cu=INR`;
}

export function buildReminderDraft(
  customer: Customer,
  settings: ShopSettings = { shopName: 'Sharma Kirana Store', upiId: 'bolkhata@upi' }
): { message: string; spokenAsk: string; upiLink: string } {
  const b = fullNumber(customer.balance);
  const name = customer.displayName;
  const shop = settings.shopName.trim() || 'Sharma Kirana Store';
  const upiLink = buildUpiPayLink(settings, customer.balance);

  switch (customer.preferredLang) {
    case 'en':
      return {
        message: `Namaste ${name}, gentle reminder from ${shop}: ${b} rupees is pending. Pay via UPI: ${upiLink} Thank you!`,
        spokenAsk: `Message for ${name}: ${b} rupees pending. Shall I send?`,
        upiLink,
      };
    case 'mr':
      return {
        message: `नमस्कार ${name}, ${shop} चे ${b} रुपये बाकी आहेत. UPI ने भरा: ${upiLink} धन्यवाद!`,
        spokenAsk: `${name} साठी संदेश: तुमचे ${b} रुपये बाकी आहेत. पाठवू का?`,
        upiLink,
      };
    case 'gu':
      return {
        message: `નમસ્તે ${name}, ${shop} ના ${b} રૂપિયા બાકી છે. UPI થી ચૂકવો: ${upiLink} આભાર!`,
        spokenAsk: `${name} માટે સંદેશ: તમારા ${b} રૂપિયા બાકી છે. મોકલું?`,
        upiLink,
      };
    case 'pa':
      return {
        message: `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${name}, ${shop} ਦੇ ${b} ਰੁਪਏ ਬਾਕੀ ਹਨ। UPI ਲਿੰਕ: ${upiLink} ਧੰਨਵਾਦ!`,
        spokenAsk: `${name} ਲਈ ਸੁਨੇਹਾ: ਤੁਹਾਡੇ ${b} ਰੁਪਏ ਬਾਕੀ ਹਨ। ਭੇਜਾਂ?`,
        upiLink,
      };
    case 'bn':
      return {
        message: `নমস্কার ${name}, ${shop}-এ আপনার ${b} টাকা বাকি আছে। UPI লিংক: ${upiLink} ধন্যবাদ!`,
        spokenAsk: `${name}-এর জন্য বার্তা: আপনার ${b} টাকা বাকি আছে। পাঠাবো?`,
        upiLink,
      };
    case 'hi':
      return {
        message: `नमस्ते ${name}, ${shop} पर आपके ${b} रुपये बाकी हैं। UPI से भेजें: ${upiLink} धन्यवाद!`,
        spokenAsk: `${name} के लिए संदेश: आपके ${b} रुपये बाकी हैं। भेजूं?`,
        upiLink,
      };
    default:
      return {
        message: `Namaste ${name}, ${shop} par aapke ${b} rupaye baaki hain. UPI se pay karein: ${upiLink} Dhanyavaad!`,
        spokenAsk: `${name} ke liye message: aapke ${b} rupaye baaki hain. Bhejun?`,
        upiLink,
      };
  }
}

export function msgNoBalanceToRemind(lang: LanguageCode, name: string): string {
  switch (lang) {
    case 'en':
      return `${name} has no pending balance to remind.`;
    default:
      return `${name} ka koi paisa baaki nahi hai.`;
  }
}
