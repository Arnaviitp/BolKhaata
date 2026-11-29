# BolKhata — बोलखाता

**Voice-first, offline-capable udhaar (credit) ledger for kirana, paan, and vegetable shopkeepers.**

Built for counter use where hands are busy and eyes are on the customer—no menus, no forms, just speaking and listening in Hindi, Hinglish, English, Marathi, Gujarati, Punjabi, and Bengali.

---

## 1-Command Docker Start

Requires **no `.env` file** and **no API keys**:

```bash
docker compose up --build
```

Open **`http://localhost:3000`** (works best in Chrome/Edge on mobile or desktop, or use the built-in **Wispr Ready** strip and **Bol kar dekho** pills without a microphone).

---

## Zero-Key Guarantee

- BolKhata runs **100% offline** out of the box with zero secrets or cloud dependencies.
- All customers, transactions, and pending sync actions are persisted locally in **IndexedDB** (`bolkhata_ledger_db`) and cached by the PWA Service Worker ([public/sw.js](public/sw.js)).
- When offline entries accumulate, an **Offline** badge appears and queued items automatically flush to `POST /api/sync` when connectivity returns.
- `VITE_GEMINI_API_KEY` in [`.env.example`](.env.example) is strictly optional—if unset, BolKhata uses its built-in deterministic multilingual NLU and spoken number parser.

---

## Key Voice Features

- **Giant Mic + `"BolKhata"` Wake Word + Wispr Flow Dictation**: Tap the mic, say `"BolKhata"`, or dictate directly into the **Wispr Ready** strip (auto-submits on Enter or after a 1.3s pause).
- **Two-Customer Disambiguation**: Seeded with **Ramesh Sharma**, **Suresh Sharma**, and **Gupta ji**—saying *"Sharma ji..."* asks *"Kaun se Sharma ji: Ramesh ya Suresh?"* and accepts speech (`"Ramesh"`, `"pehle wala"`) or taps.
- **Spoken Indian Numbers & Devanagari Numerals**: Understands `sawa sau` (125), `dedh sau` (150), `dhai sau` (250), `paune do sau` (175), `paanch sau` (500), `do hazaar` (2000), and `४५०` / `२००`.
- **Voice Quantity × Rate Math**: Understands *"3 kilo aata 45 rupay kilo"*, *"do packet doodh 32 ka ek"*, *"aadha kilo chini 50 rupay kilo"*, *"4 chai 15 rupay wali"*, and multi-item additions.
- **Confirmation, Inline Correction, 8s Timeout & Undo**: Reads back with a visual `Pehle + Udhaar − Jama = Baaki` equation; supports *"nahi, 350 tha"*, *"galat hai, hatao"* (before or after saving), and discards after 8s of silence.
- **"Aaj ka Galla" & Customer History**: Daily closing summary with WhatsApp self-backup, plus last-3 transaction history per customer.
- **Multilingual WhatsApp + UPI QR Reminders**: Drafts reminders in the customer's saved language with an actionable `upi://pay` link and a scannable pure-SVG QR code—only opened after explicit `"haan"`.

---

## 4 Sample Commands to Try Immediately

1. **`Sharma ji ne sawa sau udhaar aur 50 jama kiya`** — tests disambiguation, Indian fractions, split credit/payment, and visual math equation.
2. **`Gupta ji 3 kilo aata 45 rupay kilo udhaar`** — tests spoken `qty × rate` calculation (`3 kg × ₹45 = ₹135`).
3. **`Aaj ka galla batao`** — tests daily closing summary and WhatsApp self-backup.
4. **`Suresh Sharma ko yaad dilao`** — tests Hindi/regional WhatsApp reminder + UPI link + scannable QR code.

---

## Local Development Commands

```bash
npm install        # install dependencies
npm run dev        # start Vite dev server (http://localhost:5173)
npm test           # run Vitest parser & NLU test suite
npm run build      # typecheck (tsc) and build production bundle to ./dist
node server.mjs    # serve ./dist + POST /api/sync on http://localhost:3000
```
