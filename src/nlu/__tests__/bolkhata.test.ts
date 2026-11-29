import { describe, expect, it } from 'vitest';
import { findMatchingCustomers, SEEDED_CUSTOMERS } from '../../db/ledgerDb';
import { generateQrMatrix } from '../../utils/qrSvg';
import { extractNumbersWithPositions } from '../indianNumbers';
import { buildReminderDraft, detectLanguage, msgReadbackConfirm } from '../language';
import { parseUtteranceOffline } from '../parser';

describe('Indian Spoken Numbers', () => {
  it('parses colloquial fractions, multipliers, digits, and Devanagari numerals', () => {
    expect(extractNumbersWithPositions('paanch sau')[0].value).toBe(500);
    expect(extractNumbersWithPositions('dhai sau')[0].value).toBe(250);
    expect(extractNumbersWithPositions('sawa sau')[0].value).toBe(125);
    expect(extractNumbersWithPositions('dedh sau')[0].value).toBe(150);
    expect(extractNumbersWithPositions('do hazaar')[0].value).toBe(2000);
    expect(extractNumbersWithPositions('sadhe teen sau')[0].value).toBe(350);
    expect(extractNumbersWithPositions('४५० और २००').map((n) => n.value)).toEqual([450, 200]);
  });
});

describe('BolKhata NLU & Flows', () => {
  it('extracts customer, udhaar, jama, and item note from Hinglish utterance', () => {
    const res = parseUtteranceOffline('Sharma ji ne 450 ka saman liya, 200 de diye');
    expect(res.intent).toBe('transaction');
    expect(res.customerName).toBe('Sharma ji');
    expect(res.udhaar).toBe(450);
    expect(res.jama).toBe(200);
    expect(res.itemNote).toBe('saman');
  });

  it('strips wake word "BolKhata" and parses spoken numbers', () => {
    const res = parseUtteranceOffline('BolKhata Gupta ji ne paanch sau ka doodh liya');
    expect(res.intent).toBe('transaction');
    expect(res.customerName).toBe('Gupta ji');
    expect(res.udhaar).toBe(500);
    expect(res.jama).toBe(0);
    expect(res.itemNote).toBe('doodh');
  });

  it('handles inline correction during confirmation', () => {
    const res = parseUtteranceOffline('nahi, 350 tha', { pendingMode: 'confirming_entry' });
    expect(res.intent).toBe('correct_amount');
    expect(res.correctedAmount).toBe(350);
  });

  it('handles yes, no, and post-save undo', () => {
    expect(parseUtteranceOffline('haan', { pendingMode: 'confirming_entry' }).intent).toBe('confirm_yes');
    expect(parseUtteranceOffline('sahi hai', { pendingMode: 'confirming_entry' }).intent).toBe('confirm_yes');
    expect(parseUtteranceOffline('galat hai, hatao', { pendingMode: 'confirming_entry' }).intent).toBe('confirm_no');
    expect(parseUtteranceOffline('galat hai, hatao', { pendingMode: 'idle' }).intent).toBe('undo');
  });

  it('handles disambiguation choices', () => {
    expect(parseUtteranceOffline('pehle wala', { pendingMode: 'disambiguate' }).choiceIndex).toBe(0);
    expect(parseUtteranceOffline('Ramesh', { pendingMode: 'disambiguate' }).choiceText).toBe('Ramesh');
  });

  it('returns missing amount without guessing', () => {
    const res = parseUtteranceOffline('Sharma ji ne saman liya');
    expect(res.intent).toBe('transaction');
    expect(res.customerName).toBe('Sharma ji');
    expect(res.udhaar).toBeUndefined();
    expect(res.jama).toBeUndefined();
  });

  it('rejects low-confidence or noisy input', () => {
    expect(parseUtteranceOffline('Sharma ji 200', { confidence: 0.3 }).intent).toBe('unclear');
    expect(parseUtteranceOffline('hmm...').intent).toBe('unclear');
  });

  it('parses balance queries and reminders', () => {
    expect(parseUtteranceOffline('Kiska paisa baaki hai?').intent).toBe('balance_all');

    const one = parseUtteranceOffline('Sharma ji ka kitna baaki hai?');
    expect(one.intent).toBe('balance_one');
    expect(one.customerName).toBe('Sharma ji');

    const rem = parseUtteranceOffline('Sharma ji ko yaad dilao');
    expect(rem.intent).toBe('remind');
    expect(rem.customerName).toBe('Sharma ji');
  });

  it('detects languages & formats full numbers without abbreviation', () => {
    expect(detectLanguage('Ramesh ne 500 ghetle, 200 dile')).toBe('mr');
    expect(detectLanguage('Gupta ji e 300 lidha, 100 aapya')).toBe('gu');
    expect(detectLanguage('Sharma ne 400 litte, 150 ditte')).toBe('pa');
    expect(detectLanguage('Gupta 500 taka niyeche, 200 diyeche')).toBe('bn');
    expect(detectLanguage('Sharma took 450 worth of rice, paid 200')).toBe('en');
    expect(msgReadbackConfirm('hinglish', 'Sharma ji', 450, 200, 250)).toBe(
      'Sharma ji, 450 udhaar, 200 jama, 250 baaki. Sahi hai?'
    );
  });

  it('matches seeded customers and triggers disambiguation for Sharma ji', () => {
    const sharmaMatches = findMatchingCustomers('Sharma ji', SEEDED_CUSTOMERS);
    expect(sharmaMatches.map((c) => c.displayName)).toEqual(['Ramesh Sharma', 'Suresh Sharma']);

    const devanagariSharma = findMatchingCustomers('शर्मा जी', SEEDED_CUSTOMERS);
    expect(devanagariSharma.map((c) => c.displayName)).toEqual(['Ramesh Sharma', 'Suresh Sharma']);

    const guptaMatches = findMatchingCustomers('Gupta ji', SEEDED_CUSTOMERS);
    expect(guptaMatches.map((c) => c.displayName)).toEqual(['Gupta ji']);

    const vermaMatches = findMatchingCustomers('Verma ji', SEEDED_CUSTOMERS);
    expect(vermaMatches).toHaveLength(0);

    const draft = buildReminderDraft(guptaMatches[0]);
    expect(draft.message).toContain('650');
  });

  it('handles real Hindi Devanagari STT sentences and amount-first utterances', () => {
    const tx = parseUtteranceOffline('शर्मा जी ने 450 का सामान लिया 200 दे दिए', { confidence: 0.35 });
    expect(tx.intent).toBe('transaction');
    expect(tx.customerName).toBe('शर्मा जी');
    expect(tx.udhaar).toBe(450);
    expect(tx.jama).toBe(200);
    expect(tx.itemNote).toBe('सामान');

    const balOne = parseUtteranceOffline('गुप्ता जी का कितना बाकी है');
    expect(balOne.intent).toBe('balance_one');
    expect(balOne.customerName).toBe('गुप्ता जी');

    const rem = parseUtteranceOffline('शर्मा जी को याद दिलाओ');
    expect(rem.intent).toBe('remind');
    expect(rem.customerName).toBe('शर्मा जी');

    const yesHi = parseUtteranceOffline('हाँ', { pendingMode: 'confirming_entry' });
    expect(yesHi.intent).toBe('confirm_yes');

    const amtFirst = parseUtteranceOffline('100 रुपए कर देना है मुझे');
    expect(amtFirst.intent).toBe('transaction');
    expect(amtFirst.udhaar).toBe(100);
    expect(amtFirst.customerName).toBeUndefined();

    const settle = parseUtteranceOffline('Gupta ji ne saara hisaab clear kar diya');
    expect(settle.intent).toBe('transaction');
    expect(settle.customerName).toBe('Gupta ji');
    expect(settle.settleFull).toBe(true);

    expect(extractNumbersWithPositions('₹450/-')[0].value).toBe(450);
    expect(extractNumbersWithPositions('450rs')[0].value).toBe(450);
  });

  it('parses spoken quantity × rate math and multi-item additions', () => {
    const aata = parseUtteranceOffline('Gupta ji 3 kilo aata 45 rupay kilo udhaar');
    expect(aata.intent).toBe('transaction');
    expect(aata.customerName).toBe('Gupta ji');
    expect(aata.udhaar).toBe(135);
    expect(aata.itemNote).toBe('3 kg aata @ ₹45');
    expect(aata.mathBreakdown).toEqual({
      qty: 3,
      unitLabel: 'kg',
      rate: 45,
      total: 135,
      item: 'aata',
    });

    const doodh = parseUtteranceOffline('Ramesh do packet doodh 32 ka ek');
    expect(doodh.udhaar).toBe(64);
    expect(doodh.itemNote).toBe('2 packet doodh @ ₹32');

    const chini = parseUtteranceOffline('Suresh aadha kilo chini 50 rupay kilo');
    expect(chini.udhaar).toBe(25);
    expect(chini.itemNote).toBe('0.5 kg chini @ ₹50');

    const chai = parseUtteranceOffline('Gupta ji 4 chai 15 rupay wali');
    expect(chai.udhaar).toBe(60);
    expect(chai.itemNote).toBe('4 chai @ ₹15');

    const sumItems = parseUtteranceOffline('Ramesh ne 200 ka tel aur 50 ki chini li');
    expect(sumItems.udhaar).toBe(250);
    expect(sumItems.jama).toBe(0);

    const paune = extractNumbersWithPositions('paune do sau');
    expect(paune[0].value).toBe(175);

    const sawaSplit = parseUtteranceOffline('Sharma ji ne sawa sau udhaar aur 50 jama kiya');
    expect(sawaSplit.customerName).toBe('Sharma ji');
    expect(sawaSplit.udhaar).toBe(125);
    expect(sawaSplit.jama).toBe(50);
  });

  it('parses daily_summary, customer_history, and generates UPI QR + link', () => {
    expect(parseUtteranceOffline('Aaj ka galla batao').intent).toBe('daily_summary');
    expect(parseUtteranceOffline("Today's summary").intent).toBe('daily_summary');

    const hist = parseUtteranceOffline('Gupta ji ka pichla hisaab batao');
    expect(hist.intent).toBe('customer_history');
    expect(hist.customerName).toBe('Gupta ji');

    const hist2 = parseUtteranceOffline('Suresh Sharma ki history');
    expect(hist2.intent).toBe('customer_history');
    expect(hist2.customerName).toBe('Suresh Sharma');

    const draft = buildReminderDraft(SEEDED_CUSTOMERS[2], {
      shopName: 'Sharma Kirana Store',
      upiId: 'bolkhata@upi',
    });
    expect(draft.upiLink).toContain('upi://pay?pa=bolkhata%40upi');
    expect(draft.upiLink).toContain('am=650');
    expect(draft.message).toContain('Sharma Kirana Store');

    const qr = generateQrMatrix(draft.upiLink);
    expect(qr.length).toBeGreaterThanOrEqual(21);
    expect(qr.length).toBe(qr[0].length);
  });
});
