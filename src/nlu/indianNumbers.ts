/**
 * Parses Indian spoken numbers, digits, Devanagari/regional numerals,
 * and colloquial Hindi/regional fractions (sawa, dedh, dhai, sadhe, paune).
 */

const REGIONAL_DIGIT_MAP: Record<string, string> = {
  // Devanagari
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  // Gujarati
  '૦': '0', '૧': '1', '૨': '2', '૩': '3', '૪': '4',
  '૫': '5', '૬': '6', '૭': '7', '૮': '8', '૯': '9',
  // Gurmukhi (Punjabi)
  '੦': '0', '੧': '1', '੨': '2', '੩': '3', '੪': '4',
  '੫': '5', '੬': '6', '੭': '7', '੮': '8', '੯': '9',
  // Bengali
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

export function normalizeDigits(input: string): string {
  return input.replace(/[०-९૦-૯੦-੯০-৯]/g, (ch) => REGIONAL_DIGIT_MAP[ch] ?? ch);
}

const UNIT_WORDS: Record<string, number> = {
  // Hindi / Hinglish / Urdu / Regional transliterations
  // Fractions standalone support (for qty like "aadha kilo", "pao kilo")
  aadha: 0.5, adha: 0.5, half: 0.5, आधा: 0.5, आधे: 0.5,
  pao: 0.25, paav: 0.25, quarter: 0.25, पाव: 0.25,
  zero: 0, shunya: 0,
  ek: 1, ekk: 1, one: 1, ik: 1, ikk: 1, एक: 1,
  do: 2, don: 2, be: 2, dui: 2, two: 2, दो: 2, दोन: 2, বে: 2, দুই: 2,
  teen: 3, tin: 3, tran: 3, three: 3, तीन: 3, तीनें: 3, তিন: 3,
  chaar: 4, char: 4, chyar: 4, four: 4, चार: 4, च्यर: 4, চার: 4,
  paanch: 5, panch: 5, paach: 5, panj: 5, five: 5, पांच: 5, पाँच: 5, पाच: 5, পাঁচ: 5,
  chhe: 6, che: 6, chhah: 6, chha: 6, saha: 6, six: 6, छह: 6, छः: 6, सहा: 6, ছয়: 6,
  saat: 7, sat: 7, seven: 7, सात: 7, সাত: 7,
  aath: 8, ath: 8, eight: 8, आठ: 8, আট: 8,
  nau: 9, nav: 9, no: 9, nine: 9, नौ: 9, नऊ: 9, নয়: 9,
  das: 10, daha: 10, ten: 10, दस: 10, दहा: 10, দশ: 10,
  gyarah: 11, gyara: 11, akra: 11, eleven: 11, ग्यारह: 11,
  barah: 12, bara: 12, twelve: 12, बारह: 12,
  terah: 13, tera: 13, thirteen: 13, तेरह: 13,
  chaudah: 14, chauda: 14, fourteen: 14, चौदह: 14,
  pandrah: 15, pandra: 15, fifteen: 15, पंद्रह: 15,
  solah: 16, sola: 16, sixteen: 16, सोलह: 16,
  satrah: 17, satra: 17, seventeen: 17, सत्रह: 17,
  atharah: 18, athara: 18, eighteen: 18, अठारह: 18,
  unnees: 19, unnis: 19, nineteen: 19, उन्नीस: 19,
  bees: 20, bis: 20, vees: 20, twenty: 20, बीस: 20, वीस: 20,
  ikkees: 21, ikkis: 21, इक्कीस: 21,
  baaees: 22, bais: 22, बाईस: 22,
  teees: 23, teis: 23, तेईस: 23,
  chaubees: 24, chaubis: 24, चौबीस: 24,
  pachees: 25, pachis: 25, pachchis: 25, पच्चीस: 25,
  chabbees: 26, chhabis: 26, छब्बीस: 26,
  sattaees: 27, sattais: 27, सत्ताईस: 27,
  athhaees: 28, athais: 28, अठाईस: 28,
  untees: 29, untis: 29, उनतीस: 29,
  tees: 30, tis: 30, thirty: 30, तीस: 30,
  iktees: 31, iktis: 31, इकतीस: 31,
  battees: 32, battis: 32, बत्तीस: 32,
  tentees: 33, taintis: 33, तैंतीस: 33,
  chautees: 34, chautis: 34, चौंतीस: 34,
  paintees: 35, paintis: 35, पैंतीस: 35,
  chhattees: 36, chhatis: 36, छत्तीस: 36,
  saintees: 37, saintis: 37, सैंतीस: 37,
  adtees: 38, adtis: 38, अड़तीस: 38,
  untalees: 39, untalis: 39, उनतालीस: 39,
  chalees: 40, chalis: 40, forty: 40, चालीस: 40,
  iktalees: 41, इकतालीस: 41,
  bayalees: 42, बयालीस: 42,
  tentalees: 43, तैंतालीस: 43,
  chawalees: 44, चौवालीस: 44,
  paintalees: 45, पैंतालीस: 45,
  chhiyalees: 46, छियालीस: 46,
  saintalees: 47, सैंतालीस: 47,
  adtalees: 48, अड़तालीस: 48,
  unchaas: 49, unchas: 49, उनचास: 49,
  pachaas: 50, pachas: 50, pannas: 50, fifty: 50, पचास: 50, पन्नास: 50,
  ikyawan: 51, इक्यावन: 51,
  bawan: 52, बावन: 52,
  tirpan: 53, तिरपन: 53,
  chauwan: 54, चौवन: 54,
  pachpan: 55, पचपन: 55,
  chhappan: 56, छप्पन: 56,
  sattawan: 57, सत्तावन: 57,
  athhawan: 58, अट्ठावन: 58,
  unsath: 59, उनसठ: 59,
  saath: 60, sath: 60, sixty: 60, साठ: 60,
  iksath: 61, इकसठ: 61,
  basath: 62, बासठ: 62,
  tirsath: 63, तिरसठ: 63,
  chausath: 64, चौंसठ: 64,
  painsath: 65, पैंसठ: 65,
  chhiyasath: 66, छियासठ: 66,
  sarsath: 67, सड़सठ: 67,
  adsath: 68, अड़सठ: 68,
  unhattar: 69, उनहत्तर: 69,
  sattar: 70, seventy: 70, सत्तर: 70,
  ikhattar: 71, इकहत्तर: 71,
  bahattar: 72, बहत्तर: 72,
  tihattar: 73, तिहत्तर: 73,
  chauhattar: 74, चौहत्तर: 74,
  pachhattar: 75, pachattar: 75, पचहत्तर: 75,
  chihattar: 76, छिहत्तर: 76,
  satattar: 77, सतहत्तर: 77,
  athhattar: 78, अठहत्तर: 78,
  unyasi: 79, unyasee: 79, उनासी: 79,
  assi: 80, assee: 80, eighty: 80, अस्सी: 80,
  ikyasi: 81, इक्यासी: 81,
  bayasi: 82, बयासी: 82,
  tirasi: 83, तिरासी: 83,
  chaurasi: 84, चौरासी: 84,
  pachasi: 85, पचासी: 85,
  chhiyasi: 86, छियासी: 86,
  satasi: 87, सतासी: 87,
  athasi: 88, अठासी: 88,
  nawasi: 89, नवासी: 89,
  nabbe: 90, ninety: 90, नब्बे: 90,
  ikyanwe: 91, इक्यानवे: 91,
  banwe: 92, बानवे: 92,
  tiranwe: 93, तिरानवे: 93,
  chauranwe: 94, चौरानवे: 94,
  panchanwe: 95, पचानवे: 95,
  chhiyanwe: 96, छियानवे: 96,
  sattanwe: 97, सत्तानवे: 97,
  athhanwe: 98, अठानवे: 98,
  ninyanwe: 99, निन्यानवे: 99,
};

const MULTIPLIER_WORDS: Record<string, number> = {
  sau: 100, so: 100, sho: 100, shambhar: 100, hundred: 100, सौ: 100, शंभर: 100, শত: 100,
  hazaar: 1000, hajar: 1000, hazar: 1000, thousand: 1000, हजार: 1000, हज़ार: 1000, হাজার: 1000,
  lakh: 100000, lac: 100000, लाख: 100000,
};

const FRACTION_PREFIXES = new Set([
  'sawa', 'sava', 'सवा',
  'dedh', 'derh', 'डेढ़', 'डेढ',
  'dhai', 'adhai', 'ढाई', 'अढ़ाई',
  'sadhe', 'saadhe', 'साढ़े', 'साढे',
  'paune', 'pau', 'पौने',
]);

export interface NumberMatch {
  value: number;
  start: number;
  end: number;
  raw: string;
}

function isFractionToken(tok: string): 'sawa' | 'dedh' | 'dhai' | 'sadhe' | 'paune' | null {
  if (tok === 'sawa' || tok === 'sava' || tok === 'सवा') return 'sawa';
  if (tok === 'dedh' || tok === 'derh' || tok === 'डेढ़' || tok === 'डेढ') return 'dedh';
  if (tok === 'dhai' || tok === 'adhai' || tok === 'ढाई' || tok === 'अढ़ाई') return 'dhai';
  if (tok === 'sadhe' || tok === 'saadhe' || tok === 'साढ़े' || tok === 'साढे') return 'sadhe';
  if (tok === 'paune' || tok === 'पौने') return 'paune';
  return null;
}

/**
 * Extracts all numeric expressions (digits, Devanagari/regional digits, spoken Indian number phrases)
 * in left-to-right order with their positions in the normalized string.
 */
export function extractNumbersWithPositions(rawInput: string): NumberMatch[] {
  const normalized = normalizeDigits(rawInput)
    .toLowerCase()
    .replace(/,/g, '')
    .replace(/₹/g, ' ')
    .replace(/\/-/g, ' ')
    .replace(/(\d)(rs|rupaye|rupees|taka|रुपए|रुपये)(?=\s|$)/gi, '$1 ');

  // Tokenize keeping character spans
  const tokens: { text: string; start: number; end: number }[] = [];
  const tokenRegex = /[^\s।?!,;:\-]+/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(normalized)) !== null) {
    tokens.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }

  const results: NumberMatch[] = [];
  let i = 0;

  while (i < tokens.length) {
    const tok = tokens[i].text;
    const isDigitTok = /^\d+(\.\d+)?$/.test(tok);
    const isUnit = UNIT_WORDS[tok] !== undefined;
    const isMult = MULTIPLIER_WORDS[tok] !== undefined;
    const frac = isFractionToken(tok);

    if (!isDigitTok && !isUnit && !isMult && !frac) {
      i++;
      continue;
    }

    // Consume contiguous number phrase starting at i
    const startIdx = i;
    let total = 0;
    let current = 0;
    let consumed = 0;

    while (i < tokens.length) {
      const t = tokens[i].text;
      const f = isFractionToken(t);

      // Handle fraction prefix followed by unit/multiplier (e.g. "dhai sau", "sawa do sau", "sadhe teen hazaar", "dedh hazaar", "paune do sau")
      if (f) {
        const nextTok = tokens[i + 1]?.text;
        const nextNextTok = tokens[i + 2]?.text;
        const nextVal = nextTok
          ? /^\d+$/.test(nextTok)
            ? Number(nextTok)
            : UNIT_WORDS[nextTok]
          : undefined;
        const nextMult = nextTok ? MULTIPLIER_WORDS[nextTok] : undefined;
        const thirdMult = nextNextTok ? MULTIPLIER_WORDS[nextNextTok] : undefined;

        if (f === 'dedh') {
          if (nextMult) {
            total += 1.5 * nextMult;
            i += 2;
            consumed += 2;
            continue;
          }
          current += 150; // colloquial "dedh" without sau in small shop? Only if standalone? Actually wait: dedh without mult = 1.5
          // Better: only treat standalone dedh/dhai as 1.5/2.5 unless followed by multiplier
          current = current - 150 + 1.5;
          i += 1;
          consumed += 1;
          continue;
        }
        if (f === 'dhai') {
          if (nextMult) {
            total += 2.5 * nextMult;
            i += 2;
            consumed += 2;
            continue;
          }
          current += 2.5;
          i += 1;
          consumed += 1;
          continue;
        }
        if (f === 'sawa') {
          if (nextMult) {
            total += 1.25 * nextMult;
            i += 2;
            consumed += 2;
            continue;
          }
          if (nextVal !== undefined && thirdMult) {
            total += (nextVal + 0.25) * thirdMult;
            i += 3;
            consumed += 3;
            continue;
          }
          if (nextVal !== undefined) {
            current += nextVal + 0.25;
            i += 2;
            consumed += 2;
            continue;
          }
        }
        if (f === 'sadhe') {
          if (nextVal !== undefined && thirdMult) {
            total += (nextVal + 0.5) * thirdMult;
            i += 3;
            consumed += 3;
            continue;
          }
          if (nextVal !== undefined) {
            current += nextVal + 0.5;
            i += 2;
            consumed += 2;
            continue;
          }
        }
        if (f === 'paune') {
          if (nextMult) {
            total += 0.75 * nextMult;
            i += 2;
            consumed += 2;
            continue;
          }
          if (nextVal !== undefined && thirdMult) {
            total += (nextVal - 0.25) * thirdMult;
            i += 3;
            consumed += 3;
            continue;
          }
          if (nextVal !== undefined) {
            current += Math.max(0, nextVal - 0.25);
            i += 2;
            consumed += 2;
            continue;
          }
        }
        break;
      }

      if (/^\d+(\.\d+)?$/.test(t)) {
        // If we already have a standalone digit number and another digit number appears right next (unlikely unless separated), break so two numbers aren't merged unless followed by multiplier
        if (consumed > 0 && current > 0) {
          // e.g. "200 50" -> treat as separate unless previous was multiplier
          break;
        }
        current += Number(t);
        i++;
        consumed++;
        continue;
      }

      if (UNIT_WORDS[t] !== undefined) {
        current += UNIT_WORDS[t];
        i++;
        consumed++;
        continue;
      }

      if (MULTIPLIER_WORDS[t] !== undefined) {
        const mult = MULTIPLIER_WORDS[t];
        const base = current > 0 ? current : 1;
        total += base * mult;
        current = 0;
        i++;
        consumed++;
        continue;
      }

      break;
    }

    const finalValue = Math.round((total + current) * 100) / 100;
    if (consumed > 0 && finalValue > 0 && Number.isFinite(finalValue)) {
      const start = tokens[startIdx].start;
      const end = tokens[i - 1].end;
      results.push({
        value: finalValue,
        start,
        end,
        raw: normalized.slice(start, end),
      });
    } else if (consumed === 0) {
      i++;
    }
  }

  return results;
}

export function extractFirstNumber(input: string): number | undefined {
  const found = extractNumbersWithPositions(input);
  return found.length > 0 ? found[0].value : undefined;
}

export function hasFractionWord(input: string): boolean {
  const norm = input.toLowerCase();
  return Array.from(FRACTION_PREFIXES).some((w) => norm.includes(w));
}
