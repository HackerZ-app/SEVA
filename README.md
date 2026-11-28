# SEVA — Spoken Eligibility & Verification Assistant

 Voice-First Welfare Navigator & Anti-Middleman Form Co-Pilot

SEVA helps citizens navigate Indian central and state welfare schemes in **Telugu** and **Hindi** (with English subtitles) through a guided flow:

`Language Lock (Telugu/Hindi) -> Conversational Intake -> Rejection-Proof Document Audit -> Live Form Mirror -> Offline PDF & Privacy-Safe QR Action Packet`

## 1-Command Quickstart (Docker Compose)

No `.env` file or API keys are required—SEVA boots and runs **100% keyless out of the box**:

```bash
docker compose up --build
```

Open **`http://localhost:3000`** in your browser.

---

## Keyless Demo Mode vs. Keyed Upgrade Mode

| Capability | Keyless Demo Mode (Default) | Keyed Upgrade Mode (Optional `.env`) |
| :--- | :--- | :--- |
| **Voice Input (STT)** | Browser Web Speech API (`te-IN` / `hi-IN`) + One-Click Sample Scenarios | `WISPR_FLOW_API_KEY` enables streaming Wispr Flow STT via `/api/stt/ws` |
| **Slot Extraction (NLU)** | Deterministic Telugu, Hindi & code-mixed rule engine | `GEMINI_API_KEY` upgrades slot extraction with silent fallback on error |
| **Voice Readback (TTS)** | Browser `window.speechSynthesis` (`te-IN` / `hi-IN`) | Browser `window.speechSynthesis` (`te-IN` / `hi-IN`) |
| **Action Packet & PDF** | Offline WeasyPrint PDF (Noto Telugu/Devanagari) + Privacy-Safe QR | Offline WeasyPrint PDF (Noto Telugu/Devanagari) + Privacy-Safe QR |

To enable optional cloud upgrades, copy `.env.example` to `.env` and fill in `WISPR_FLOW_API_KEY` or `GEMINI_API_KEY`.

---

## Privacy & Anti-Middleman Architecture

- **15-Minute Ephemeral RAM Sessions:** Citizen session state lives strictly in RAM (`SESSION_TTL_MINUTES=15` default) with automatic inactivity eviction and instant wipe via `DELETE /api/session/{session_id}` (or the **Wipe Data** header button).
- **Zero Database PII Persistence:** No citizen names, ages, household details, or form fields are written to SQLite, Postgres, Redis, or disk logs.
- **Privacy-Safe QR Codes:** QR payloads encode only `scheme_ids`, `audit_passed`, `missing_docs`, and `masked_summary`—never raw Aadhaar, PAN, voter ID, or bank account numbers.
- **Anti-Middleman Fee Transparency:** Every matched scheme displays `₹0` self-service portal fees alongside exact government-capped CSC assisted submission notes.

---

## Local Development (Without Docker)

**Backend (`port 8000`):**
```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```

**Frontend (`port 3000`):**
```bash
cd frontend
npm install
npm run dev
```

**Run Backend Tests:**
```bash
pytest backend/tests/test_flow.py -v
```
