import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createNewCustomer,
  findMatchingCustomers,
  getLastSyncMeta,
  getLedgerSnapshot,
  getShopSettings,
  initAndSeedLedger,
  resetDemoLedger,
  saveLedgerEntry,
  saveShopSettings,
  syncPendingQueue,
  undoLastSavedTransaction,
} from '../db/ledgerDb';
import {
  buildReminderDraft,
  detectLanguage,
  LANGUAGE_TO_BCP47,
  msgAskConfirmAgain,
  msgAwaazSaafNahi,
  msgBalanceList,
  msgCustomerHistory,
  msgDailySummary,
  msgDisambiguate,
  msgDiscarded,
  msgMissingAmount,
  msgMissingName,
  msgNewCustomer,
  msgNoBalanceToRemind,
  msgNotSavedTimeout,
  msgOfflineMicFallback,
  msgReadbackConfirm,
  msgSaved,
  msgSingleBalance,
  msgUndoSaved,
} from '../nlu/language';
import { parseUtterance, parseUtteranceOffline } from '../nlu/parser';
import {
  AppPhase,
  Customer,
  DailySummaryData,
  LanguageCode,
  PendingDraft,
  ShopSettings,
  TransactionEntry,
} from '../types/ledger';
import {
  isSpeechRecognitionSupported,
  speakSentence,
  stopSpeaking,
  VoiceController,
} from '../voice/speechEngine';
import { playAlertTone, playListenTone, playSavedTone } from '../voice/soundFeedback';

const SILENCE_TIMEOUT_MS = 8000;

export function useBolKhata() {
  const [phase, setPhase] = useState<AppPhase>('idle');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [transactions, setTransactions] = useState<TransactionEntry[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [wakeWordActive, setWakeWordActive] = useState(false);

  const [lastLang, setLastLang] = useState<LanguageCode>('hinglish');
  const [statusLine, setStatusLine] = useState('Boliye... ya "BolKhata" kahein');
  const [spokenReply, setSpokenReply] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null);
  const [lastSavedEntry, setLastSavedEntry] = useState<TransactionEntry | null>(null);
  const [activeBalanceCard, setActiveBalanceCard] = useState<Customer | null>(null);
  const [silenceProgress, setSilenceProgress] = useState<number | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMode, setSyncMode] = useState<'cloud' | 'demo'>(() => getLastSyncMeta().mode);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [offlineFocusNonce, setOfflineFocusNonce] = useState(0);
  const [shopSettings, setShopSettings] = useState<ShopSettings>(() => getShopSettings());
  const [dailySummary, setDailySummary] = useState<DailySummaryData | null>(null);
  const [llmApiKey, setLlmApiKey] = useState<string>(
    () => (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) || ''
  );

  const effectiveOnline = browserOnline && !simulatedOffline;
  const lastInputWasVoiceRef = useRef(false);
  const transactionsRef = useRef(transactions);
  transactionsRef.current = transactions;
  const shopSettingsRef = useRef(shopSettings);
  shopSettingsRef.current = shopSettings;

  const voiceRef = useRef<VoiceController | null>(null);
  if (!voiceRef.current) {
    voiceRef.current = new VoiceController();
  }

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const draftRef = useRef(pendingDraft);
  draftRef.current = pendingDraft;
  const customersRef = useRef(customers);
  customersRef.current = customers;
  const langRef = useRef(lastLang);
  langRef.current = lastLang;
  const onlineRef = useRef(effectiveOnline);
  onlineRef.current = effectiveOnline;

  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (silenceIntervalRef.current) {
      clearInterval(silenceIntervalRef.current);
      silenceIntervalRef.current = null;
    }
    setSilenceProgress(null);
  }, []);

  const refreshSnapshot = useCallback(async () => {
    const snap = await getLedgerSnapshot();
    setCustomers(snap.customers);
    setTransactions(snap.transactions);
    setPendingSyncCount(snap.pendingSyncCount);
  }, []);

  const runSync = useCallback(async (showToast = false) => {
    if (!onlineRef.current) return;
    setIsSyncing(true);
    try {
      const res = await syncPendingQueue(true);
      setSyncMode(res.syncMode);
      await refreshSnapshot();
      if (showToast && res.syncedCount > 0) {
        const label = res.syncMode === 'demo' ? ' (Demo Sync)' : '';
        setSyncToast(
          `${res.syncedCount} offline ${res.syncedCount === 1 ? 'entry' : 'entries'} synced${label}`
        );
        setTimeout(() => setSyncToast(null), 3800);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [refreshSnapshot]);

  const updateShopSettings = useCallback((next: ShopSettings) => {
    const saved = saveShopSettings(next);
    setShopSettings(saved);
  }, []);

  // Initialize IndexedDB & online/offline listeners
  useEffect(() => {
    initAndSeedLedger().then((snap) => {
      setCustomers(snap.customers);
      setTransactions(snap.transactions);
      setPendingSyncCount(snap.pendingSyncCount);
      if (navigator.onLine) {
        syncPendingQueue(true).then(() => refreshSnapshot());
      }
    });

    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearSilenceTimer();
      voiceRef.current?.stopAll();
      stopSpeaking();
    };
  }, [clearSilenceTimer, refreshSnapshot]);

  // Auto-sync whenever network comes back online with queued offline entries
  const wasOfflineRef = useRef(!effectiveOnline);
  useEffect(() => {
    const cameBackOnline = wasOfflineRef.current && effectiveOnline;
    wasOfflineRef.current = !effectiveOnline;
    if (effectiveOnline && pendingSyncCount > 0) {
      runSync(cameBackOnline);
    }
  }, [effectiveOnline, pendingSyncCount, runSync]);

  const speakAndThen = useCallback(
    async (text: string, lang: LanguageCode, after?: () => void) => {
      setSpokenReply(text);
      voiceRef.current?.setSpeaking(true);
      await speakSentence(text, lang);
      voiceRef.current?.setSpeaking(false);
      after?.();
    },
    []
  );

  const startSilenceCountdown = useCallback(
    (lang: LanguageCode) => {
      clearSilenceTimer();
      const startedAt = Date.now();
      setSilenceProgress(100);

      silenceIntervalRef.current = setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const pct = Math.max(0, 100 - (elapsed / SILENCE_TIMEOUT_MS) * 100);
        setSilenceProgress(pct);
      }, 100);

      silenceTimerRef.current = setTimeout(() => {
        clearSilenceTimer();
        voiceRef.current?.stopActiveListen();
        const currentPhase = phaseRef.current;
        if (
          currentPhase === 'confirming_entry' ||
          currentPhase === 'confirming_new_customer' ||
          currentPhase === 'confirming_reminder' ||
          currentPhase === 'disambiguating' ||
          currentPhase === 'asking_amount' ||
          currentPhase === 'asking_name'
        ) {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgNotSavedTimeout(lang);
          setStatusLine(msg);
          speakAndThen(msg, lang);
        }
      }, SILENCE_TIMEOUT_MS);
    },
    [clearSilenceTimer, speakAndThen]
  );

  // Forward declaration via ref so active listen callback always hits latest processor
  const processUtteranceRef = useRef<(text: string, confidence?: number, fromVoice?: boolean) => Promise<void>>(
    async () => {}
  );

  const startListeningNow = useCallback(
    (langOverride?: LanguageCode) => {
      clearSilenceTimer();
      stopSpeaking();
      setInterimTranscript('');

      if (!isSpeechRecognitionSupported()) {
        setStatusLine('Mic browser me uplabdh nahi — niche demo box use karein');
        return;
      }

      setPhase('listening');
      setStatusLine('Sun raha hoon...');
      playListenTone();
      lastInputWasVoiceRef.current = true;

      const activeLang = langOverride || langRef.current;
      // Keep STT on hi-IN for Hindi/Hinglish/English so mixed Indian speech isn't forced into English-only STT
      const sttLang =
        activeLang === 'mr' || activeLang === 'gu' || activeLang === 'pa' || activeLang === 'bn'
          ? LANGUAGE_TO_BCP47[activeLang]
          : 'hi-IN';

      voiceRef.current?.startActiveListen({
        lang: sttLang,
        onInterim: (txt) => setInterimTranscript(txt),
        onAudioLevel: (lvl) => setAudioLevel(lvl),
        onFinal: (transcript, conf) => {
          setInterimTranscript('');
          setAudioLevel(0);
          processUtteranceRef.current(transcript, conf, true);
        },
        onError: (err) => {
          setInterimTranscript('');
          setAudioLevel(0);
          if (err === 'network-offline' || !onlineRef.current) {
            playAlertTone();
            const msg = msgOfflineMicFallback(langRef.current);
            setPhase('idle');
            setStatusLine(msg);
            setOfflineFocusNonce((n) => n + 1);
            speakAndThen(msg, langRef.current);
          } else if (err === 'no-speech') {
            playAlertTone();
            const msg = msgAwaazSaafNahi(langRef.current);
            setPhase('idle');
            setStatusLine(msg);
            speakAndThen(msg, langRef.current);
          } else if (err === 'not-allowed') {
            playAlertTone();
            setPhase('idle');
            setStatusLine('Mic permission chahiye (ya Wispr / Demo box kholein)');
          } else {
            setPhase('idle');
            setStatusLine('Dobara tap karein');
          }
        },
        onEnd: () => {
          setAudioLevel(0);
          if (phaseRef.current === 'listening') {
            setPhase('idle');
          }
        },
      });
    },
    [clearSilenceTimer, speakAndThen]
  );

  // Start confirmation + 8-second silence countdown + auto-listen for hands-free reply
  const enterConfirmationPhase = useCallback(
    (
      nextPhase: AppPhase,
      draft: PendingDraft,
      spokenText: string,
      lang: LanguageCode,
      useEightSecondTimeout = true
    ) => {
      setPendingDraft(draft);
      setPhase(nextPhase);
      setStatusLine(spokenText);

      speakAndThen(spokenText, lang, () => {
        if (useEightSecondTimeout) {
          startSilenceCountdown(lang);
        }
        // Automatically listen hands-free after a prompt whenever initiated by voice or Wake Word
        if ((wakeWordActive || lastInputWasVoiceRef.current) && isSpeechRecognitionSupported()) {
          const listenLang =
            lang === 'mr' || lang === 'gu' || lang === 'pa' || lang === 'bn'
              ? LANGUAGE_TO_BCP47[lang]
              : 'hi-IN';
          voiceRef.current?.startActiveListen({
            lang: listenLang,
            onInterim: (t) => setInterimTranscript(t),
            onAudioLevel: (lvl) => setAudioLevel(lvl),
            onFinal: (t, c) => {
              setInterimTranscript('');
              setAudioLevel(0);
              processUtteranceRef.current(t, c, true);
            },
            onError: () => {
              setAudioLevel(0);
              // Let the 8-second timer handle silence gracefully
            },
          });
        }
      });
    },
    [speakAndThen, startSilenceCountdown, wakeWordActive]
  );

  const commitTransactionDraft = useCallback(
    async (draft: PendingDraft, lang: LanguageCode) => {
      if (!draft.resolvedCustomer) return;
      clearSilenceTimer();
      const { entry } = await saveLedgerEntry({
        customer: draft.resolvedCustomer,
        udhaar: draft.udhaar,
        jama: draft.jama,
        note: draft.note,
        rawTranscript: draft.rawTranscript,
        language: lang,
      });
      await refreshSnapshot();
      if (onlineRef.current) {
        runSync();
      }
      setPendingDraft(null);
      setLastSavedEntry(entry);
      setActiveBalanceCard(null);
      setPhase('showing_result');
      playSavedTone();
      const okMsg = msgSaved(lang);
      setStatusLine(okMsg);
      speakAndThen(okMsg, lang);
    },
    [clearSilenceTimer, refreshSnapshot, runSync, speakAndThen]
  );

  const handleUndo = useCallback(
    async (lang: LanguageCode) => {
      clearSilenceTimer();
      // If a pending draft is open, discard it first
      if (draftRef.current) {
        setPendingDraft(null);
        setPhase('idle');
        const msg = msgDiscarded(lang);
        setStatusLine(msg);
        speakAndThen(msg, lang);
        return;
      }

      const res = await undoLastSavedTransaction();
      if (!res.removedEntry) {
        const emptyMsg = lang === 'en' ? 'Nothing to undo.' : 'Koi entry nahi hai.';
        setStatusLine(emptyMsg);
        speakAndThen(emptyMsg, lang);
        return;
      }
      await refreshSnapshot();
      if (onlineRef.current) {
        runSync();
      }
      setLastSavedEntry(null);
      setPhase('idle');
      const msg = msgUndoSaved(lang);
      setStatusLine(msg);
      speakAndThen(msg, lang);
    },
    [clearSilenceTimer, refreshSnapshot, runSync, speakAndThen]
  );

  const proceedWithCustomer = useCallback(
    (
      customer: Customer,
      action: 'transaction' | 'balance_one' | 'remind' | 'history',
      draftBase: Omit<PendingDraft, 'mode' | 'resolvedCustomer'>,
      lang: LanguageCode
    ) => {
      if (action === 'history') {
        const custTxs = transactionsRef.current
          .filter((t) => t.customerId === customer.id)
          .slice(0, 3);
        setLastSavedEntry(null);
        setActiveBalanceCard(null);
        setDailySummary(null);
        setPendingDraft({
          ...draftBase,
          mode: 'history',
          resolvedCustomer: customer,
          historyEntries: custTxs,
        });
        setPhase('showing_history');
        const msg = msgCustomerHistory(lang, customer, custTxs);
        setStatusLine(msg);
        speakAndThen(msg, lang);
        return;
      }

      if (action === 'balance_one') {
        setPendingDraft(null);
        setLastSavedEntry(null);
        setDailySummary(null);
        setActiveBalanceCard(customer);
        setPhase('showing_result');
        const msg = msgSingleBalance(lang, customer.displayName, customer.balance);
        setStatusLine(msg);
        speakAndThen(msg, lang);
        return;
      }

      if (action === 'remind') {
        if (customer.balance <= 0) {
          setPendingDraft(null);
          setActiveBalanceCard(customer);
          setPhase('showing_result');
          const msg = msgNoBalanceToRemind(lang, customer.displayName);
          setStatusLine(msg);
          speakAndThen(msg, lang);
          return;
        }
        const { message, spokenAsk, upiLink } = buildReminderDraft(
          customer,
          shopSettingsRef.current
        );
        enterConfirmationPhase(
          'confirming_reminder',
          {
            ...draftBase,
            mode: 'remind',
            resolvedCustomer: customer,
            reminderText: message,
            upiLink,
          },
          spokenAsk,
          customer.preferredLang || lang,
          true
        );
        return;
      }

      // Transaction action
      if (draftBase.udhaar <= 0 && draftBase.jama <= 0) {
        const askAmt = msgMissingAmount(lang, 1);
        enterConfirmationPhase(
          'asking_amount',
          {
            ...draftBase,
            mode: 'need_amount',
            resolvedCustomer: customer,
            missingAmountAttempts: 1,
          },
          askAmt,
          lang,
          true
        );
        return;
      }

      const newBaaki = customer.balance + draftBase.udhaar - draftBase.jama;
      const readback = msgReadbackConfirm(
        lang,
        customer.displayName,
        draftBase.udhaar,
        draftBase.jama,
        newBaaki,
        draftBase.mathBreakdown ? draftBase.note : undefined
      );
      enterConfirmationPhase(
        'confirming_entry',
        {
          ...draftBase,
          mode: 'transaction',
          resolvedCustomer: customer,
        },
        readback,
        lang,
        true
      );
    },
    [enterConfirmationPhase, speakAndThen]
  );

  const openWhatsAppReminder = useCallback(
    (customer: Customer, message: string, lang: LanguageCode) => {
      clearSilenceTimer();
      const phone = (customer.phone || '').replace(/\D/g, '');
      const url = phone
        ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
      setPendingDraft(null);
      setPhase('idle');
      const msg = lang === 'en' ? 'Opening WhatsApp.' : 'WhatsApp khol diya.';
      setStatusLine(msg);
      speakAndThen(msg, lang);
    },
    [clearSilenceTimer, speakAndThen]
  );

  const processUtterance = useCallback(
    async (rawText: string, confidence = 1.0, fromVoice = false) => {
      clearSilenceTimer();
      lastInputWasVoiceRef.current = fromVoice;
      const trimmed = rawText.trim();
      setLastTranscript(trimmed);
      const detected = detectLanguage(trimmed, langRef.current);
      setLastLang(detected);

      const currentPhase = phaseRef.current;
      const currentDraft = draftRef.current;

      // 1. Handle active sub-flows first
      if (currentDraft && currentPhase === 'confirming_entry') {
        const parsed = parseUtteranceOffline(trimmed, {
          pendingMode: 'confirming_entry',
          fallbackLanguage: detected,
          confidence,
        });

        if (parsed.intent === 'confirm_yes') {
          await commitTransactionDraft(currentDraft, detected);
          return;
        }
        if (parsed.intent === 'confirm_no' || parsed.intent === 'undo') {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgDiscarded(detected);
          setStatusLine(msg);
          speakAndThen(msg, detected);
          return;
        }
        if (parsed.intent === 'correct_amount' && parsed.correctedAmount !== undefined && currentDraft.resolvedCustomer) {
          const nextUdhaar =
            parsed.correctedField === 'jama' ? currentDraft.udhaar : parsed.correctedAmount;
          const nextJama =
            parsed.correctedField === 'jama' ? parsed.correctedAmount : currentDraft.jama;
          const newBaaki = currentDraft.resolvedCustomer.balance + nextUdhaar - nextJama;
          const readback = msgReadbackConfirm(
            detected,
            currentDraft.resolvedCustomer.displayName,
            nextUdhaar,
            nextJama,
            newBaaki
          );
          enterConfirmationPhase(
            'confirming_entry',
            {
              ...currentDraft,
              udhaar: nextUdhaar,
              jama: nextJama,
              unclearConfirmAttempts: 0,
            },
            readback,
            detected,
            true
          );
          return;
        }

        // Unclear answer to "Sahi hai?": ask once more, else discard
        if (currentDraft.unclearConfirmAttempts === 0) {
          const askAgain = msgAskConfirmAgain(detected);
          enterConfirmationPhase(
            'confirming_entry',
            { ...currentDraft, unclearConfirmAttempts: 1 },
            askAgain,
            detected,
            true
          );
        } else {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgNotSavedTimeout(detected);
          setStatusLine(msg);
          speakAndThen(msg, detected);
        }
        return;
      }

      if (currentDraft && currentPhase === 'confirming_new_customer') {
        const parsed = parseUtteranceOffline(trimmed, {
          pendingMode: 'new_customer_confirm',
          fallbackLanguage: detected,
          confidence,
        });

        if (parsed.intent === 'confirm_yes' && currentDraft.customerNameInput) {
          const newCust = await createNewCustomer(currentDraft.customerNameInput, detected);
          await refreshSnapshot();
          proceedWithCustomer(
            newCust,
            'transaction',
            { ...currentDraft, isNewCustomer: false },
            detected
          );
          return;
        }
        if (parsed.intent === 'confirm_no') {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgDiscarded(detected);
          setStatusLine(msg);
          speakAndThen(msg, detected);
          return;
        }
        if (currentDraft.unclearConfirmAttempts === 0) {
          const askAgain = msgNewCustomer(detected, currentDraft.customerNameInput || '');
          enterConfirmationPhase(
            'confirming_new_customer',
            { ...currentDraft, unclearConfirmAttempts: 1 },
            askAgain,
            detected,
            true
          );
        } else {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgNotSavedTimeout(detected);
          setStatusLine(msg);
          speakAndThen(msg, detected);
        }
        return;
      }

      if (currentDraft && currentPhase === 'disambiguating' && currentDraft.candidates) {
        const parsed = parseUtteranceOffline(trimmed, {
          pendingMode: 'disambiguate',
          fallbackLanguage: detected,
          confidence,
        });

        if (parsed.intent === 'confirm_no') {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgDiscarded(detected);
          setStatusLine(msg);
          speakAndThen(msg, detected);
          return;
        }

        let chosen: Customer | undefined;
        if (parsed.choiceIndex !== undefined) {
          chosen = currentDraft.candidates[parsed.choiceIndex];
        } else if (parsed.choiceText) {
          const matched = findMatchingCustomers(parsed.choiceText, currentDraft.candidates);
          chosen = matched[0];
        }

        if (chosen) {
          proceedWithCustomer(
            chosen,
            currentDraft.nextActionAfterDisambiguate || 'transaction',
            currentDraft,
            detected
          );
          return;
        }

        const retry = msgDisambiguate(
          detected,
          currentDraft.customerNameInput || '',
          currentDraft.candidates
        );
        enterConfirmationPhase('disambiguating', currentDraft, retry, detected, true);
        return;
      }

      if (currentDraft && currentPhase === 'asking_name') {
        const parsed = parseUtteranceOffline(trimmed, {
          pendingMode: 'need_name',
          fallbackLanguage: detected,
          confidence,
        });

        if (parsed.intent === 'confirm_no') {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgDiscarded(detected);
          setStatusLine(msg);
          speakAndThen(msg, detected);
          return;
        }

        if (parsed.customerName) {
          const nameMatches = findMatchingCustomers(parsed.customerName, customersRef.current);
          if (nameMatches.length === 0) {
            const askNew = msgNewCustomer(detected, parsed.customerName);
            enterConfirmationPhase(
              'confirming_new_customer',
              {
                ...currentDraft,
                mode: 'new_customer_confirm',
                customerNameInput: parsed.customerName,
                isNewCustomer: true,
              },
              askNew,
              detected,
              true
            );
            return;
          }
          if (nameMatches.length > 1) {
            const ask = msgDisambiguate(detected, parsed.customerName, nameMatches);
            enterConfirmationPhase(
              'disambiguating',
              {
                ...currentDraft,
                mode: 'disambiguate',
                customerNameInput: parsed.customerName,
                candidates: nameMatches,
                nextActionAfterDisambiguate: 'transaction',
              },
              ask,
              detected,
              true
            );
            return;
          }
          proceedWithCustomer(nameMatches[0], 'transaction', currentDraft, detected);
          return;
        }

        const retryMsg = msgMissingName(detected);
        enterConfirmationPhase('asking_name', currentDraft, retryMsg, detected, true);
        return;
      }

      if (currentDraft && currentPhase === 'asking_amount') {
        const parsed = parseUtteranceOffline(trimmed, {
          pendingMode: 'need_amount',
          fallbackLanguage: detected,
          confidence,
        });

        if (parsed.intent === 'confirm_no') {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgDiscarded(detected);
          setStatusLine(msg);
          speakAndThen(msg, detected);
          return;
        }

        const gotUdhaar = parsed.udhaar ?? 0;
        const gotJama = parsed.jama ?? 0;

        if ((gotUdhaar > 0 || gotJama > 0) && currentDraft.resolvedCustomer) {
          const newBaaki = currentDraft.resolvedCustomer.balance + gotUdhaar - gotJama;
          const readback = msgReadbackConfirm(
            detected,
            currentDraft.resolvedCustomer.displayName,
            gotUdhaar,
            gotJama,
            newBaaki
          );
          enterConfirmationPhase(
            'confirming_entry',
            {
              ...currentDraft,
              mode: 'transaction',
              udhaar: gotUdhaar,
              jama: gotJama,
            },
            readback,
            detected,
            true
          );
          return;
        }

        const nextAttempts = currentDraft.missingAmountAttempts + 1;
        const msg = msgMissingAmount(detected, nextAttempts);
        enterConfirmationPhase(
          'asking_amount',
          { ...currentDraft, missingAmountAttempts: nextAttempts },
          msg,
          detected,
          true
        );
        return;
      }

      if (currentDraft && currentPhase === 'confirming_reminder' && currentDraft.resolvedCustomer) {
        const parsed = parseUtteranceOffline(trimmed, {
          pendingMode: 'confirming_reminder',
          fallbackLanguage: detected,
          confidence,
        });
        if (parsed.intent === 'confirm_yes') {
          openWhatsAppReminder(
            currentDraft.resolvedCustomer,
            currentDraft.reminderText || '',
            detected
          );
          return;
        }
        if (parsed.intent === 'confirm_no') {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgDiscarded(detected);
          setStatusLine(msg);
          speakAndThen(msg, detected);
          return;
        }
        const { spokenAsk } = buildReminderDraft(
          currentDraft.resolvedCustomer,
          shopSettingsRef.current
        );
        enterConfirmationPhase('confirming_reminder', currentDraft, spokenAsk, detected, true);
        return;
      }

      if (currentDraft && currentPhase === 'showing_balances' && currentDraft.balanceList) {
        const checkYesNo = parseUtteranceOffline(trimmed, {
          pendingMode: 'balance_list',
          fallbackLanguage: detected,
          confidence,
        });
        if (checkYesNo.intent === 'confirm_yes') {
          const nextOffset = (currentDraft.balanceOffset || 0) + 5;
          const chunk = currentDraft.balanceList.slice(nextOffset, nextOffset + 5);
          const hasMore = nextOffset + 5 < currentDraft.balanceList.length;
          const msg = msgBalanceList(detected, chunk, hasMore);
          setPendingDraft({
            ...currentDraft,
            balanceOffset: nextOffset,
          });
          setStatusLine(msg);
          speakAndThen(msg, detected);
          return;
        }
        if (checkYesNo.intent === 'confirm_no') {
          setPendingDraft(null);
          setPhase('idle');
          const msg = msgSaved(detected);
          setStatusLine(msg);
          return;
        }
        // Otherwise fall through to parse as a brand new command!
      }

      // 2. Fresh Command Parsing
      setPhase('processing');
      const parsed = await parseUtterance(trimmed, {
        pendingMode: 'idle',
        fallbackLanguage: detected,
        confidence,
        isOnline: onlineRef.current,
        llmApiKey,
      });

      if (parsed.intent === 'unclear') {
        setPhase('idle');
        const msg = msgAwaazSaafNahi(detected);
        setStatusLine(msg);
        speakAndThen(msg, detected);
        return;
      }

      if (parsed.intent === 'undo') {
        await handleUndo(detected);
        return;
      }

      if (parsed.intent === 'daily_summary') {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const todayTxs = transactionsRef.current.filter(
          (t) => t.createdAt >= startOfDay.getTime()
        );
        const todayUdhaar = todayTxs.reduce((acc, t) => acc + t.udhaar, 0);
        const todayJama = todayTxs.reduce((acc, t) => acc + t.jama, 0);
        const sortedCustomers = [...customersRef.current].sort((a, b) => b.balance - a.balance);
        const summary: DailySummaryData = {
          todayUdhaar,
          todayJama,
          netChange: todayUdhaar - todayJama,
          txCount: todayTxs.length,
          topCustomer: sortedCustomers[0],
        };
        setPendingDraft(null);
        setLastSavedEntry(null);
        setActiveBalanceCard(null);
        setDailySummary(summary);
        setPhase('showing_daily_summary');
        const msg = msgDailySummary(detected, summary);
        setStatusLine(msg);
        speakAndThen(msg, detected);
        return;
      }

      if (parsed.intent === 'balance_all') {
        const owing = customersRef.current
          .filter((c) => c.balance > 0)
          .sort((a, b) => b.balance - a.balance);
        const chunk = owing.slice(0, 5);
        const hasMore = owing.length > 5;
        const msg = msgBalanceList(detected, chunk, hasMore);
        setLastSavedEntry(null);
        setActiveBalanceCard(null);
        setPendingDraft({
          mode: 'balance_list',
          language: detected,
          rawTranscript: trimmed,
          udhaar: 0,
          jama: 0,
          missingAmountAttempts: 0,
          unclearConfirmAttempts: 0,
          balanceList: owing,
          balanceOffset: 0,
        });
        setPhase('showing_balances');
        setStatusLine(msg);
        speakAndThen(msg, detected);
        return;
      }

      // Customer-targeted intents: transaction, balance_one, remind, customer_history
      const nameQuery = parsed.customerName || '';
      const matches = findMatchingCustomers(nameQuery, customersRef.current);

      if (
        parsed.intent === 'balance_one' ||
        parsed.intent === 'remind' ||
        parsed.intent === 'customer_history'
      ) {
        if (matches.length === 0) {
          setPhase('idle');
          const msg =
            detected === 'en'
              ? `No customer named ${nameQuery} found.`
              : `${nameQuery} naam ka koi khata nahi mila.`;
          setStatusLine(msg);
          speakAndThen(msg, detected);
          return;
        }
        const mappedAction =
          parsed.intent === 'customer_history' ? 'history' : parsed.intent;
        if (matches.length > 1) {
          const ask = msgDisambiguate(detected, nameQuery, matches);
          enterConfirmationPhase(
            'disambiguating',
            {
              mode: 'disambiguate',
              language: detected,
              rawTranscript: trimmed,
              customerNameInput: nameQuery,
              candidates: matches,
              udhaar: 0,
              jama: 0,
              nextActionAfterDisambiguate: mappedAction,
              missingAmountAttempts: 0,
              unclearConfirmAttempts: 0,
            },
            ask,
            detected,
            true
          );
          return;
        }
        proceedWithCustomer(
          matches[0],
          mappedAction,
          {
            language: detected,
            rawTranscript: trimmed,
            udhaar: 0,
            jama: 0,
            missingAmountAttempts: 0,
            unclearConfirmAttempts: 0,
          },
          detected
        );
        return;
      }

      // Transaction intent
      const udhaar = parsed.udhaar ?? 0;
      const jama = parsed.jama ?? 0;

      // Amount heard without customer name (e.g. "100 rupaye kar dena hai mujhe")
      if (!nameQuery && (udhaar > 0 || jama > 0)) {
        const askName = msgMissingName(detected);
        enterConfirmationPhase(
          'asking_name',
          {
            mode: 'need_name',
            language: detected,
            rawTranscript: trimmed,
            udhaar,
            jama,
            note: parsed.itemNote,
            mathBreakdown: parsed.mathBreakdown,
            missingAmountAttempts: 0,
            unclearConfirmAttempts: 0,
          },
          askName,
          detected,
          true
        );
        return;
      }

      if (matches.length === 0) {
        const askNew = msgNewCustomer(detected, nameQuery);
        enterConfirmationPhase(
          'confirming_new_customer',
          {
            mode: 'new_customer_confirm',
            language: detected,
            rawTranscript: trimmed,
            customerNameInput: nameQuery,
            isNewCustomer: true,
            udhaar,
            jama,
            note: parsed.itemNote,
            mathBreakdown: parsed.mathBreakdown,
            missingAmountAttempts: 0,
            unclearConfirmAttempts: 0,
          },
          askNew,
          detected,
          true
        );
        return;
      }

      if (matches.length > 1) {
        const ask = msgDisambiguate(detected, nameQuery, matches);
        enterConfirmationPhase(
          'disambiguating',
          {
            mode: 'disambiguate',
            language: detected,
            rawTranscript: trimmed,
            customerNameInput: nameQuery,
            candidates: matches,
            udhaar,
            jama,
            note: parsed.itemNote,
            mathBreakdown: parsed.mathBreakdown,
            nextActionAfterDisambiguate: 'transaction',
            missingAmountAttempts: 0,
            unclearConfirmAttempts: 0,
          },
          ask,
          detected,
          true
        );
        return;
      }

      const effectiveJama = parsed.settleFull && matches[0].balance > 0 ? matches[0].balance : jama;

      proceedWithCustomer(
        matches[0],
        'transaction',
        {
          language: detected,
          rawTranscript: trimmed,
          udhaar,
          jama: effectiveJama,
          note: parsed.itemNote,
          mathBreakdown: parsed.mathBreakdown,
          missingAmountAttempts: 0,
          unclearConfirmAttempts: 0,
        },
        detected
      );
    },
    [
      clearSilenceTimer,
      commitTransactionDraft,
      enterConfirmationPhase,
      handleUndo,
      llmApiKey,
      openWhatsAppReminder,
      proceedWithCustomer,
      refreshSnapshot,
      speakAndThen,
    ]
  );

  processUtteranceRef.current = processUtterance;

  // Tap handlers for zero-reading button interactions
  const confirmCurrentYes = useCallback(() => {
    processUtterance('haan', 1.0);
  }, [processUtterance]);

  const confirmCurrentNo = useCallback(() => {
    processUtterance('nahi', 1.0);
  }, [processUtterance]);

  const pickDisambiguateCandidate = useCallback(
    (customer: Customer) => {
      if (!pendingDraft) return;
      clearSilenceTimer();
      proceedWithCustomer(
        customer,
        pendingDraft.nextActionAfterDisambiguate || 'transaction',
        pendingDraft,
        lastLang
      );
    },
    [clearSilenceTimer, lastLang, pendingDraft, proceedWithCustomer]
  );

  const pickTapAmount = useCallback(
    (amount: number) => {
      processUtterance(String(amount), 1.0);
    },
    [processUtterance]
  );

  const toggleMic = useCallback(() => {
    if (phase === 'listening') {
      voiceRef.current?.stopActiveListen();
      setPhase('idle');
      setStatusLine('Boliye... ya "BolKhata" kahein');
      return;
    }
    startListeningNow();
  }, [phase, startListeningNow]);

  const toggleWakeWord = useCallback(() => {
    const next = !wakeWordActive;
    setWakeWordActive(next);
    voiceRef.current?.enableWakeWord(next, (remainder) => {
      lastInputWasVoiceRef.current = true;
      if (remainder) {
        processUtteranceRef.current(remainder, 0.95, true);
      } else {
        startListeningNow();
      }
    });
  }, [startListeningNow, wakeWordActive]);

  const handleResetDemo = useCallback(async () => {
    clearSilenceTimer();
    stopSpeaking();
    await resetDemoLedger();
    await refreshSnapshot();
    setPendingDraft(null);
    setLastSavedEntry(null);
    setActiveBalanceCard(null);
    setDailySummary(null);
    setLastTranscript('');
    setSpokenReply('');
    setPhase('idle');
    setStatusLine('Boliye... ya "BolKhata" kahein');
  }, [clearSilenceTimer, refreshSnapshot]);

  return {
    phase,
    customers,
    transactions,
    pendingSyncCount,
    effectiveOnline,
    simulatedOffline,
    setSimulatedOffline,
    wakeWordActive,
    toggleWakeWord,
    lastLang,
    statusLine,
    spokenReply,
    interimTranscript,
    lastTranscript,
    pendingDraft,
    lastSavedEntry,
    activeBalanceCard,
    dailySummary,
    shopSettings,
    updateShopSettings,
    syncMode,
    syncToast,
    offlineFocusNonce,
    silenceProgress,
    audioLevel,
    isSyncing,
    llmApiKey,
    setLlmApiKey,
    toggleMic,
    processUtterance,
    confirmCurrentYes,
    confirmCurrentNo,
    pickDisambiguateCandidate,
    pickTapAmount,
    handleUndo,
    runSync,
    handleResetDemo,
  };
}
