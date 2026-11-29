# BolKhata — YouTube Demo Video Script (Under 3 Minutes)

Target length: **2 min 30 sec** (strictly under 3:00). Record in a mobile-sized browser window (`390×844` or Chrome DevTools mobile view) at `http://localhost:3000` (or `http://localhost:5173`) with sound on so TTS voice replies are audible.

---

### 0:00 – 0:25 | The Hook & Home Screen
- **Visual**: Show the clean BolKhata mobile screen (no menus, no forms—just the giant mic button, 1-line status, Wispr Ready strip, and 4 "Bol kar dekho" pills).
- **Voiceover**: *"In small-town India, kirana and paan shopkeepers give udhaar dozens of times an hour with busy hands and eyes on the customer. Typing into ledger apps slows them down. Meet BolKhata—a voice-first, offline udhaar ledger."*

### 0:25 – 1:05 | Live Voice/Wispr Entry, Disambiguation & Correction
- **Action**: Tap the mic (or click Pill #1 `"Sharma ji ne sawa sau udhaar aur 50 jama kiya"` / dictate via Wispr Flow).
- **Show**:
  1. **Disambiguation**: App asks *"Kaun se Sharma ji: Suresh ya Ramesh?"* → say or tap **Ramesh**.
  2. **Visual Math Equation**: Shows `Pehle ₹0 + Udhaar ₹125 − Jama ₹50 = Baaki ₹75` and asks *"Sahi hai?"*.
  3. **Inline Correction**: Say or type `"nahi, 350 tha"` → updates live to `Udhaar ₹350, Baaki ₹300` and reads back again.
  4. **Confirm & Undo**: Say `"haan"` → *"Ho gaya."* and show the **Hatao** (Undo) button.

### 1:05 – 1:35 | Spoken Rate × Quantity Math & "Aaj ka Galla"
- **Action**: Click Pill #2 `"Gupta ji 3 kilo aata 45 rupay kilo udhaar"` → confirm `"haan"`.
- **Show**: Rate pill `3 kg × ₹45 = ₹135` added to Gupta ji's ₹650 → `Baaki ₹785`.
- **Action**: Click Pill #3 `"Aaj ka galla batao"`.
- **Show**: **Aaj ka Galla** daily closing summary card + **WhatsApp Self-Backup** button.

### 1:35 – 2:05 | Multilingual WhatsApp Reminder + Scannable UPI QR
- **Action**: Click Pill #4 `"Suresh Sharma ko yaad dilao"`.
- **Show**: Polite Hindi reminder drafted in Suresh's saved language, actionable `upi://pay` link, scannable **UPI QR Code**, and **"Bhejo (WhatsApp)"** button (never sent without `"haan"`).

### 2:05 – 2:30 | Offline Persistence & Auto-Sync
- **Action**: Open Demo Simulator (`/`), toggle **Offline Simulated** → enter `"Verma ji ne 200 ka doodh liya"` → `"haan"` → `"haan"`.
- **Show**: Header **OFFLINE (2)** badge. Toggle back to **Online** → toast `"2 offline entries synced"` appears and Queue resets to `0`.
- **Closing line**: *"Runs 100% offline with zero API keys required—Docker compose up and it's ready on any shop counter."*
