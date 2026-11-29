export type LanguageCode = 'hi' | 'hinglish' | 'en' | 'mr' | 'gu' | 'pa' | 'bn';

export type SyncStatus = 'synced' | 'pending';

export interface ShopSettings {
  shopName: string;
  upiId: string;
}

export interface MathBreakdown {
  qty: number;
  unitLabel: string;
  rate: number;
  total: number;
  item: string;
}

export interface DailySummaryData {
  todayUdhaar: number;
  todayJama: number;
  netChange: number;
  txCount: number;
  topCustomer?: Customer;
}

export interface Customer {
  id: string;
  displayName: string;
  /** Lowercased search tokens / aliases, e.g. ['sharma ji', 'ramesh', 'ramesh sharma'] */
  aliases: string[];
  preferredLang: LanguageCode;
  phone?: string;
  balance: number;
  updatedAt: number;
  syncStatus: SyncStatus;
}

export interface TransactionEntry {
  id: string;
  customerId: string;
  customerName: string;
  udhaar: number;
  jama: number;
  balanceAfter: number;
  note?: string;
  rawTranscript: string;
  language: LanguageCode;
  createdAt: number;
  syncStatus: SyncStatus;
  deleted?: boolean;
}

export interface SyncQueueItem {
  id: string;
  kind: 'customer' | 'transaction' | 'undo';
  payload: unknown;
  createdAt: number;
  attempts: number;
}

export type UtteranceIntent =
  | 'transaction'
  | 'balance_all'
  | 'balance_one'
  | 'daily_summary'
  | 'customer_history'
  | 'remind'
  | 'confirm_yes'
  | 'confirm_no'
  | 'correct_amount'
  | 'undo'
  | 'disambiguate'
  | 'unclear';

export interface ParsedUtterance {
  intent: UtteranceIntent;
  language: LanguageCode;
  customerName?: string;
  udhaar?: number;
  jama?: number;
  settleFull?: boolean;
  mathBreakdown?: MathBreakdown;
  correctedAmount?: number;
  correctedField?: 'udhaar' | 'jama';
  itemNote?: string;
  choiceIndex?: number;
  choiceText?: string;
  confidence: number;
  rawText: string;
}

export interface PendingDraft {
  mode:
    | 'transaction'
    | 'new_customer_confirm'
    | 'need_amount'
    | 'need_name'
    | 'disambiguate'
    | 'remind'
    | 'balance_list'
    | 'history';
  language: LanguageCode;
  rawTranscript: string;
  customerNameInput?: string;
  resolvedCustomer?: Customer;
  candidates?: Customer[];
  isNewCustomer?: boolean;
  udhaar: number;
  jama: number;
  note?: string;
  mathBreakdown?: MathBreakdown;
  nextActionAfterDisambiguate?: 'transaction' | 'balance_one' | 'remind' | 'history';
  missingAmountAttempts: number;
  unclearConfirmAttempts: number;
  reminderText?: string;
  upiLink?: string;
  balanceList?: Customer[];
  balanceOffset?: number;
  historyEntries?: TransactionEntry[];
}

export type AppPhase =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'disambiguating'
  | 'confirming_new_customer'
  | 'asking_amount'
  | 'asking_name'
  | 'confirming_entry'
  | 'confirming_reminder'
  | 'showing_balances'
  | 'showing_daily_summary'
  | 'showing_history'
  | 'showing_result';
