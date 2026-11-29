import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CloudOff,
  Copy,
  Ear,
  Keyboard,
  MessageCircle,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Undo2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useBolKhata } from './hooks/useBolKhata';
import { formatRelativeDay, fullNumber } from './nlu/language';
import { generateQrMatrix } from './utils/qrSvg';

const TAP_AMOUNTS = [50, 100, 150, 200, 250, 500, 1000, 1500, 2000];

const JUDGE_TRY_PILLS = [
  'Sharma ji ne sawa sau udhaar aur 50 jama kiya',
  'Gupta ji 3 kilo aata 45 rupay kilo udhaar',
  'Aaj ka galla batao',
  'Suresh Sharma ko yaad dilao',
];

const DEMO_UTTERANCES = [
  'Sharma ji ne 450 ka saman liya, 200 de diye',
  'Ramesh',
  'haan',
  'nahi, 350 tha',
  'galat hai, hatao',
  'Kiska paisa baaki hai?',
  'Gupta ji ka kitna baaki hai?',
  'Gupta ji ka pichla hisaab batao',
  'Aaj ka galla batao',
  'Sharma ji ko yaad dilao',
  'Verma ji ne paanch sau ka doodh liya',
  'रमेश ने ४५० का सामान लिया, २०० दे दिए',
];

function QrSvg({ value }: { value: string }) {
  const matrix = useMemo(() => generateQrMatrix(value), [value]);
  const size = matrix.length;
  return (
    <svg
      className="upi-qr-svg"
      viewBox={`-2 -2 ${size + 4} ${size + 4}`}
      role="img"
      aria-label="UPI Payment QR Code"
    >
      <rect x={-2} y={-2} width={size + 4} height={size + 4} fill="#ffffff" rx={2} />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111317" /> : null
        )
      )}
    </svg>
  );
}

export function App() {
  const {
    phase,
    customers,
    transactions,
    pendingSyncCount,
    effectiveOnline,
    simulatedOffline,
    setSimulatedOffline,
    wakeWordActive,
    toggleWakeWord,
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
  } = useBolKhata();

  const [demoOpen, setDemoOpen] = useState(false);
  const [demoTab, setDemoTab] = useState<'simulate' | 'ledger'>('simulate');
  const [demoText, setDemoText] = useState('');
  const [wisprText, setWisprText] = useState('');
  const [copiedMsg, setCopiedMsg] = useState(false);

  const wisprInputRef = useRef<HTMLInputElement | null>(null);
  const wisprTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-focus Wispr Flow dictation strip when offline mic fallback triggers
  useEffect(() => {
    if (offlineFocusNonce > 0) {
      wisprInputRef.current?.focus();
    }
  }, [offlineFocusNonce]);

  // 1.3s pause auto-submit for hands-free Wispr Flow dictation injection
  useEffect(() => {
    if (wisprTimerRef.current) clearTimeout(wisprTimerRef.current);
    const trimmed = wisprText.trim();
    if (!trimmed) return;
    wisprTimerRef.current = setTimeout(() => {
      setWisprText('');
      processUtterance(trimmed, 1.0);
    }, 1300);
    return () => {
      if (wisprTimerRef.current) clearTimeout(wisprTimerRef.current);
    };
  }, [wisprText, processUtterance]);

  const handleWisprSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (wisprTimerRef.current) clearTimeout(wisprTimerRef.current);
    const trimmed = wisprText.trim();
    if (!trimmed) return;
    setWisprText('');
    processUtterance(trimmed, 1.0);
  };

  // Press '/' to open hidden demo simulator quickly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        setDemoOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleDemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoText.trim()) return;
    const text = demoText.trim();
    setDemoText('');
    processUtterance(text, 1.0);
  };

  const renderCard = () => {
    // 1. Disambiguation Card ("Kaun se Sharma ji: Ramesh ya Suresh?")
    if (phase === 'disambiguating' && pendingDraft?.candidates) {
      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <h2 className="customer-title">{pendingDraft.customerNameInput}</h2>
            <button
              type="button"
              className="undo-btn"
              onClick={confirmCurrentNo}
              aria-label="Cancel"
            >
              <X size={18} /> Hatao
            </button>
          </div>

          <div className="action-pair">
            {pendingDraft.candidates.slice(0, 2).map((cand) => (
              <button
                key={cand.id}
                type="button"
                className="big-choice-btn btn-candidate"
                onClick={() => pickDisambiguateCandidate(cand)}
              >
                <span>{cand.displayName.split(' ')[0]}</span>
                <span className="candidate-sub">
                  {cand.displayName} • ₹{fullNumber(cand.balance)}
                </span>
              </button>
            ))}
          </div>

          {silenceProgress !== null && (
            <div className="silence-bar-track">
              <div className="silence-bar-fill" style={{ width: `${silenceProgress}%` }} />
            </div>
          )}
        </section>
      );
    }

    // 2. New Customer Confirmation ("Naya naam, Verma ji. Jodun?")
    if (phase === 'confirming_new_customer' && pendingDraft) {
      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <div>
              <h2 className="customer-title">{pendingDraft.customerNameInput}</h2>
              {pendingDraft.note && <span className="note-chip">{pendingDraft.note}</span>}
            </div>
            <button type="button" className="undo-btn" onClick={confirmCurrentNo}>
              <Undo2 size={18} /> Hatao
            </button>
          </div>

          {(pendingDraft.udhaar > 0 || pendingDraft.jama > 0) && (
            <div className="amounts-grid">
              <div className="amount-box udhaar">
                <span className="amount-label">Udhaar</span>
                <span className="amount-value">₹{fullNumber(pendingDraft.udhaar)}</span>
              </div>
              <div className="amount-box jama">
                <span className="amount-label">Jama</span>
                <span className="amount-value">₹{fullNumber(pendingDraft.jama)}</span>
              </div>
            </div>
          )}

          {silenceProgress !== null && (
            <div className="silence-bar-track">
              <div className="silence-bar-fill" style={{ width: `${silenceProgress}%` }} />
            </div>
          )}

          <div className="action-pair">
            <button type="button" className="big-choice-btn btn-haan" onClick={confirmCurrentYes}>
              <Check size={26} strokeWidth={3} /> Haan
            </button>
            <button type="button" className="big-choice-btn btn-nahi" onClick={confirmCurrentNo}>
              <X size={26} strokeWidth={3} /> Nahi
            </button>
          </div>
        </section>
      );
    }

    // 3. Missing Amount Card (with large tap-to-pick buttons after 2 failures)
    if (phase === 'asking_amount' && pendingDraft?.resolvedCustomer) {
      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <div>
              <h2 className="customer-title">{pendingDraft.resolvedCustomer.displayName}</h2>
              {pendingDraft.note && <span className="note-chip">{pendingDraft.note}</span>}
            </div>
            <button type="button" className="undo-btn" onClick={confirmCurrentNo}>
              <X size={18} /> Hatao
            </button>
          </div>

          {pendingDraft.missingAmountAttempts >= 2 && (
            <div className="amount-pick-grid">
              {TAP_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className="amount-pick-btn"
                  onClick={() => pickTapAmount(amt)}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          )}

          {silenceProgress !== null && (
            <div className="silence-bar-track">
              <div className="silence-bar-fill" style={{ width: `${silenceProgress}%` }} />
            </div>
          )}
        </section>
      );
    }

    // 3b. Missing Customer Name Card (e.g. amount heard first without a name)
    if (phase === 'asking_name' && pendingDraft) {
      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <h2 className="customer-title">Kiska Naam?</h2>
            <button type="button" className="undo-btn" onClick={confirmCurrentNo}>
              <X size={18} /> Hatao
            </button>
          </div>

          <div className="amounts-grid">
            <div className="amount-box udhaar">
              <span className="amount-label">Udhaar</span>
              <span className="amount-value">₹{fullNumber(pendingDraft.udhaar)}</span>
            </div>
            <div className="amount-box jama">
              <span className="amount-label">Jama</span>
              <span className="amount-value">₹{fullNumber(pendingDraft.jama)}</span>
            </div>
          </div>

          <div className="action-pair">
            {customers.slice(0, 4).map((cust) => (
              <button
                key={cust.id}
                type="button"
                className="big-choice-btn btn-candidate"
                onClick={() => processUtterance(cust.displayName, 1.0)}
              >
                <span>{cust.displayName}</span>
                <span className="candidate-sub">₹{fullNumber(cust.balance)}</span>
              </button>
            ))}
          </div>

          {silenceProgress !== null && (
            <div className="silence-bar-track">
              <div className="silence-bar-fill" style={{ width: `${silenceProgress}%` }} />
            </div>
          )}
        </section>
      );
    }

    // 4. Confirming Transaction Entry ("Sharma ji, 450 udhaar, 200 jama, 250 baaki. Sahi hai?")
    if (phase === 'confirming_entry' && pendingDraft?.resolvedCustomer) {
      const cust = pendingDraft.resolvedCustomer;
      const prevBal = cust.balance;
      const newBaaki = prevBal + pendingDraft.udhaar - pendingDraft.jama;
      const mb = pendingDraft.mathBreakdown;

      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <div>
              <h2 className="customer-title">{cust.displayName}</h2>
              {pendingDraft.note && <span className="note-chip">{pendingDraft.note}</span>}
              {mb && (
                <span className="math-sub-pill">
                  {mb.qty} {mb.unitLabel} × ₹{fullNumber(mb.rate)} = ₹{fullNumber(mb.total)}
                </span>
              )}
            </div>
            <button type="button" className="undo-btn" onClick={confirmCurrentNo}>
              <Undo2 size={18} /> Hatao
            </button>
          </div>

          {/* Visual Math Equation */}
          <div className="math-equation" aria-label="Balance calculation">
            <div className="math-step neutral">
              <span className="math-op">Pehle</span>
              <span className="math-num">₹{fullNumber(prevBal)}</span>
            </div>
            <div className="math-step udhaar">
              <span className="math-op">+ Udhaar</span>
              <span className="math-num">₹{fullNumber(pendingDraft.udhaar)}</span>
            </div>
            <div className="math-step jama">
              <span className="math-op">− Jama</span>
              <span className="math-num">₹{fullNumber(pendingDraft.jama)}</span>
            </div>
            <div className="math-step baaki">
              <span className="math-op">= Baaki</span>
              <span className="math-num">₹{fullNumber(newBaaki)}</span>
            </div>
          </div>

          {silenceProgress !== null && (
            <div className="silence-bar-track">
              <div className="silence-bar-fill" style={{ width: `${silenceProgress}%` }} />
            </div>
          )}

          <div className="action-pair">
            <button type="button" className="big-choice-btn btn-haan" onClick={confirmCurrentYes}>
              <Check size={26} strokeWidth={3} /> Haan
            </button>
            <button type="button" className="big-choice-btn btn-nahi" onClick={confirmCurrentNo}>
              <X size={26} strokeWidth={3} /> Nahi
            </button>
          </div>
        </section>
      );
    }

    // 5. Reminder Draft Card ("Bhejun?") + Pure-SVG UPI QR
    if (phase === 'confirming_reminder' && pendingDraft?.resolvedCustomer) {
      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <div>
              <h2 className="customer-title">{pendingDraft.resolvedCustomer.displayName}</h2>
              <span className="note-chip">
                Baaki: ₹{fullNumber(pendingDraft.resolvedCustomer.balance)}
              </span>
            </div>
            <button type="button" className="undo-btn" onClick={confirmCurrentNo}>
              <X size={18} /> Hatao
            </button>
          </div>

          <div className="reminder-qr-row">
            {pendingDraft.upiLink && (
              <div className="upi-qr-box">
                <QrSvg value={pendingDraft.upiLink} />
                <span className="upi-qr-caption">Scan &amp; Pay UPI</span>
              </div>
            )}
            <div className="reminder-preview" style={{ flex: 1 }}>
              <div>{pendingDraft.reminderText}</div>
              <button
                type="button"
                className="copy-msg-btn"
                onClick={() => {
                  navigator.clipboard?.writeText(pendingDraft.reminderText || '').catch(() => {});
                  setCopiedMsg(true);
                  setTimeout(() => setCopiedMsg(false), 1800);
                }}
              >
                <Copy size={14} /> {copiedMsg ? 'Copied' : 'Copy text'}
              </button>
            </div>
          </div>

          {silenceProgress !== null && (
            <div className="silence-bar-track">
              <div className="silence-bar-fill" style={{ width: `${silenceProgress}%` }} />
            </div>
          )}

          <div className="action-pair">
            <button type="button" className="big-choice-btn btn-haan" onClick={confirmCurrentYes}>
              <MessageCircle size={24} /> Bhejo (WhatsApp)
            </button>
            <button type="button" className="big-choice-btn btn-nahi" onClick={confirmCurrentNo}>
              <X size={26} strokeWidth={3} /> Nahi
            </button>
          </div>
        </section>
      );
    }

    // 5b. Aaj ka Galla (Daily Summary) Card
    if (phase === 'showing_daily_summary' && dailySummary) {
      const backupText = `${shopSettings.shopName} — Aaj ka Galla:\nEntries: ${dailySummary.txCount}\nUdhaar: ₹${fullNumber(dailySummary.todayUdhaar)}\nJama: ₹${fullNumber(dailySummary.todayJama)}\nNet: ₹${fullNumber(dailySummary.netChange)}${
        dailySummary.topCustomer && dailySummary.topCustomer.balance > 0
          ? `\nTop Pending: ${dailySummary.topCustomer.displayName} (₹${fullNumber(dailySummary.topCustomer.balance)})`
          : ''
      }`;

      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <div>
              <h2 className="customer-title">Aaj ka Galla</h2>
              <span className="note-chip">{dailySummary.txCount} entries today</span>
            </div>
            <button type="button" className="undo-btn" onClick={confirmCurrentNo}>
              <X size={18} /> Band
            </button>
          </div>

          <div className="amounts-grid">
            <div className="amount-box udhaar">
              <span className="amount-label">Aaj Udhaar</span>
              <span className="amount-value">₹{fullNumber(dailySummary.todayUdhaar)}</span>
            </div>
            <div className="amount-box jama">
              <span className="amount-label">Aaj Jama</span>
              <span className="amount-value">₹{fullNumber(dailySummary.todayJama)}</span>
            </div>
            <div className="amount-box baaki">
              <span className="amount-label">
                Net {dailySummary.topCustomer && dailySummary.topCustomer.balance > 0 ? `• Top: ${dailySummary.topCustomer.displayName}` : ''}
              </span>
              <span className="amount-value">₹{fullNumber(dailySummary.netChange)}</span>
            </div>
          </div>

          <button
            type="button"
            className="big-choice-btn btn-haan"
            onClick={() => {
              window.open(
                `https://wa.me/?text=${encodeURIComponent(backupText)}`,
                '_blank',
                'noopener,noreferrer'
              );
            }}
          >
            <MessageCircle size={22} /> WhatsApp Self-Backup
          </button>
        </section>
      );
    }

    // 5c. Customer Dispute History (Last 3 Entries)
    if (phase === 'showing_history' && pendingDraft?.resolvedCustomer) {
      const cust = pendingDraft.resolvedCustomer;
      const entries = pendingDraft.historyEntries || [];
      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <div>
              <h2 className="customer-title">{cust.displayName}</h2>
              <span className="note-chip">Baaki: ₹{fullNumber(cust.balance)}</span>
            </div>
            <button type="button" className="undo-btn" onClick={confirmCurrentNo}>
              <X size={18} /> Band
            </button>
          </div>

          <div className="balance-rows">
            {entries.length === 0 ? (
              <div className="balance-row">
                <span className="balance-row-name">Abhi koi entry nahi</span>
              </div>
            ) : (
              entries.map((entry) => (
                <div key={entry.id} className="balance-row">
                  <div>
                    <div className="balance-row-name">
                      {formatRelativeDay(entry.createdAt, 'hinglish')}
                      {entry.note ? ` • ${entry.note}` : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    {entry.udhaar > 0 && (
                      <div className="balance-row-amt">+₹{fullNumber(entry.udhaar)}</div>
                    )}
                    {entry.jama > 0 && (
                      <div className="balance-row-amt" style={{ color: 'var(--jama)' }}>
                        −₹{fullNumber(entry.jama)}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      );
    }

    // 6. Balance List ("Kiska paisa baaki hai?")
    if (phase === 'showing_balances' && pendingDraft?.balanceList) {
      const offset = pendingDraft.balanceOffset || 0;
      const chunk = pendingDraft.balanceList.slice(offset, offset + 5);
      const hasMore = offset + 5 < pendingDraft.balanceList.length;

      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <h2 className="customer-title">Baaki Hisaab</h2>
            <button type="button" className="undo-btn" onClick={confirmCurrentNo}>
              <X size={18} /> Band
            </button>
          </div>

          <div className="balance-rows">
            {chunk.length === 0 ? (
              <div className="balance-row">
                <span className="balance-row-name">Sab clear hai</span>
                <span className="balance-row-amt" style={{ color: 'var(--jama)' }}>
                  ₹0
                </span>
              </div>
            ) : (
              chunk.map((c) => (
                <div key={c.id} className="balance-row">
                  <span className="balance-row-name">{c.displayName}</span>
                  <span className="balance-row-amt">₹{fullNumber(c.balance)}</span>
                </div>
              ))
            )}
          </div>

          {hasMore && (
            <div className="action-pair">
              <button type="button" className="big-choice-btn btn-haan" onClick={confirmCurrentYes}>
                <Check size={24} /> Aur
              </button>
              <button type="button" className="big-choice-btn btn-nahi" onClick={confirmCurrentNo}>
                <X size={24} /> Nahi
              </button>
            </div>
          )}
        </section>
      );
    }

    // 7. Saved Entry Card (with Undo button!)
    if (phase === 'showing_result' && lastSavedEntry) {
      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <div>
              <h2 className="customer-title">{lastSavedEntry.customerName}</h2>
              {lastSavedEntry.note && <span className="note-chip">{lastSavedEntry.note}</span>}
            </div>
            <button
              type="button"
              className="undo-btn"
              onClick={() => handleUndo(lastSavedEntry.language)}
            >
              <Undo2 size={18} /> Hatao
            </button>
          </div>

          <div className="amounts-grid">
            <div className="amount-box udhaar">
              <span className="amount-label">Udhaar</span>
              <span className="amount-value">₹{fullNumber(lastSavedEntry.udhaar)}</span>
            </div>
            <div className="amount-box jama">
              <span className="amount-label">Jama</span>
              <span className="amount-value">₹{fullNumber(lastSavedEntry.jama)}</span>
            </div>
            <div className="amount-box baaki">
              <span className="amount-label">Baaki</span>
              <span className="amount-value">₹{fullNumber(lastSavedEntry.balanceAfter)}</span>
            </div>
          </div>
        </section>
      );
    }

    // 8. Single Customer Balance Card
    if (phase === 'showing_result' && activeBalanceCard) {
      return (
        <section className="mirror-card" aria-live="polite">
          <div className="card-header">
            <h2 className="customer-title">{activeBalanceCard.displayName}</h2>
          </div>
          <div className="amounts-grid">
            <div className="amount-box baaki">
              <span className="amount-label">Kul Baaki</span>
              <span className="amount-value">₹{fullNumber(activeBalanceCard.balance)}</span>
            </div>
          </div>
        </section>
      );
    }

    return null;
  };

  return (
    <div className="app-shell">
      {/* Minimal Status Bar — no menus, no forms */}
      <header className="top-bar">
        <div className="brand-pill">
          <span className="brand-dot" />
          <span>BolKhata</span>
        </div>

        <div className="top-badges">
          {!effectiveOnline ? (
            <span className="offline-badge" role="status">
              <CloudOff size={14} /> Offline
              {pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
            </span>
          ) : pendingSyncCount > 0 ? (
            <button type="button" className="sync-badge" onClick={() => runSync(true)}>
              <RefreshCw size={13} className={isSyncing ? 'spin' : ''} /> Sync ({pendingSyncCount})
            </button>
          ) : null}

          <button
            type="button"
            className={`wake-pill ${wakeWordActive ? 'active' : ''}`}
            onClick={toggleWakeWord}
            title='Hands-free "BolKhata" wake word'
          >
            <Ear size={14} />
            <span>{wakeWordActive ? 'BolKhata ON' : 'Wake'}</span>
          </button>

          <button
            type="button"
            className={`demo-trigger ${demoOpen ? 'open' : ''}`}
            onClick={() => setDemoOpen((v) => !v)}
            aria-label="Toggle demo simulator"
            title="Demo Simulator (/)"
          >
            <Keyboard size={16} />
          </button>
        </div>
      </header>

      {/* Transient Auto-Sync Toast */}
      {syncToast && (
        <div className="sync-toast" role="status" aria-live="polite">
          <Check size={15} /> {syncToast}
        </div>
      )}

      <main className="stage">
        {/* One-line status mirroring spoken reply */}
        <div className="status-banner" aria-live="polite">
          <p className="status-line">{statusLine}</p>
          <p className="transcript-echo">
            {interimTranscript
              ? `"${interimTranscript}..."`
              : lastTranscript && spokenReply
              ? `"${lastTranscript}"`
              : ''}
          </p>
        </div>

        {/* Dynamic Large-Text Card (only shown when active) */}
        {renderCard()}

        {/* One Large Microphone Button + Wispr Flow Dictation + Discovery Strip */}
        <div className="mic-dock">
          <div className={`mic-ring-wrap ${phase === 'listening' ? 'listening' : ''}`}>
            <span className="pulse-ring" />
            <span className="pulse-ring second" />
            <button
              type="button"
              className={`mic-btn ${phase === 'listening' ? 'listening' : ''}`}
              style={
                phase === 'listening' && audioLevel > 0.04
                  ? { transform: `scale(${1 + audioLevel * 0.12})` }
                  : undefined
              }
              onClick={toggleMic}
              aria-label={phase === 'listening' ? 'Stop listening' : 'Tap to speak'}
            >
              {phase === 'listening' ? <MicOff size={46} strokeWidth={2.5} /> : <Mic size={48} strokeWidth={2.5} />}
            </button>
          </div>
          <span className="mic-hint">
            {phase === 'listening'
              ? 'Sun raha hoon...'
              : wakeWordActive
              ? '"BolKhata" kahein ya mic dabayein'
              : 'Bolne ke liye mic dabayein'}
          </span>

          {/* First-Class Wispr Flow Dictation Strip */}
          <form className="wispr-strip" onSubmit={handleWisprSubmit}>
            <span className="wispr-badge">
              <Sparkles size={12} /> Wispr Ready
            </span>
            <input
              ref={wisprInputRef}
              className="wispr-input"
              type="text"
              value={wisprText}
              onChange={(e) => setWisprText(e.target.value)}
              placeholder="Dictate with Wispr Flow or type…"
              aria-label="Wispr Flow Dictation"
            />
            {wisprText.trim() && (
              <button type="submit" className="wispr-go" aria-label="Send dictation">
                <Send size={14} />
              </button>
            )}
          </form>

          {/* Subtle Horizontal Judge Discovery Strip */}
          <div className="try-strip" aria-label="Bol kar dekho">
            <span className="try-label">Bol kar dekho:</span>
            {JUDGE_TRY_PILLS.map((pill) => (
              <button
                key={pill}
                type="button"
                className="try-pill"
                onClick={() => processUtterance(pill, 1.0)}
              >
                {pill}
              </button>
            ))}
          </div>
        </div>
      </main>

      {/* Hidden Demo Simulator Drawer (for testing without a microphone) */}
      {demoOpen && (
        <aside className="demo-drawer" aria-label="Demo voice simulator">
          <div className="demo-header">
            <div className="demo-tabs">
              <button
                type="button"
                className={`demo-tab ${demoTab === 'simulate' ? 'active' : ''}`}
                onClick={() => setDemoTab('simulate')}
              >
                Simulate
              </button>
              <button
                type="button"
                className={`demo-tab ${demoTab === 'ledger' ? 'active' : ''}`}
                onClick={() => setDemoTab('ledger')}
              >
                Ledger ({customers.length})
              </button>
            </div>
            <button
              type="button"
              className="demo-ctrl-btn"
              onClick={() => setDemoOpen(false)}
              aria-label="Close demo"
            >
              <X size={14} />
            </button>
          </div>

          {demoTab === 'simulate' ? (
            <>
              <form className="demo-form" onSubmit={handleDemoSubmit}>
                <input
                  className="demo-input"
                  type="text"
                  value={demoText}
                  onChange={(e) => setDemoText(e.target.value)}
                  placeholder='Simulate spoken sentence (e.g. Sharma ji ne 450 ka saman liya...)'
                  autoFocus
                />
                <button type="submit" className="demo-send" aria-label="Simulate speech">
                  <Send size={16} />
                </button>
              </form>

              <div className="demo-chips">
                {DEMO_UTTERANCES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    className="demo-chip"
                    onClick={() => processUtterance(sample, 1.0)}
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="demo-ledger-view">
              <div className="demo-sync-meta">
                <span>Sync: {syncMode === 'demo' ? 'Demo Sync (Local)' : 'Cloud API'}</span>
                <span>Queue: {pendingSyncCount}</span>
              </div>
              <div className="demo-ledger-list">
                {customers.map((c) => (
                  <div key={c.id} className="demo-ledger-item">
                    <span>
                      {c.displayName}{' '}
                      <em className={`sync-tag ${c.syncStatus}`}>
                        {c.syncStatus === 'synced' && syncMode === 'demo' ? 'Demo Sync' : c.syncStatus}
                      </em>
                    </span>
                    <strong>₹{fullNumber(c.balance)}</strong>
                  </div>
                ))}
              </div>
              {transactions.length > 0 && (
                <div className="demo-tx-summary">
                  Recent: {transactions[0].customerName} (+₹{transactions[0].udhaar} / -₹{transactions[0].jama})
                </div>
              )}
              <div className="demo-settings-row">
                <input
                  className="demo-input"
                  type="text"
                  value={shopSettings.shopName}
                  onChange={(e) =>
                    updateShopSettings({ ...shopSettings, shopName: e.target.value })
                  }
                  placeholder="Shop Name"
                />
                <input
                  className="demo-input"
                  type="text"
                  value={shopSettings.upiId}
                  onChange={(e) =>
                    updateShopSettings({ ...shopSettings, upiId: e.target.value })
                  }
                  placeholder="UPI ID (e.g. shop@upi)"
                />
              </div>
              <input
                className="demo-input"
                type="password"
                value={llmApiKey}
                onChange={(e) => setLlmApiKey(e.target.value)}
                placeholder="Optional Gemini API key (offline parser active by default)"
              />
              <div className="demo-tx-summary">
                {llmApiKey.trim()
                  ? 'Optional Cloud Gemini NLU enabled (with offline fallback)'
                  : 'Gemini API key not set — running in Offline Mode'}
              </div>
            </div>
          )}

          <div className="demo-controls">
            <button
              type="button"
              className={`demo-ctrl-btn ${simulatedOffline ? 'warn' : ''}`}
              onClick={() => setSimulatedOffline((v) => !v)}
            >
              {simulatedOffline ? <WifiOff size={13} /> : <Wifi size={13} />}
              {simulatedOffline ? 'Offline Simulated' : 'Online'}
            </button>

            <span style={{ fontSize: '0.74rem', color: '#a1a1aa' }}>
              Queue: {pendingSyncCount}
            </span>

            <button type="button" className="demo-ctrl-btn" onClick={handleResetDemo}>
              <RotateCcw size={13} /> Reset Seed
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}

export default App;
