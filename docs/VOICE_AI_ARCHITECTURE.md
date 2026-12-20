# Sentinel Voice AI Architecture

Paytm Sentinel Voice AI adds a multilingual, accessible, provider-abstracted conversational voice assistant across the existing React + Vite + Express + Firebase platform without replacing the design system or introducing unnecessary npm dependencies.

## 1. End-to-End Voice Pipeline

```text
Microphone / Keyboard
  ├─ Primary STT: Sarvam Saaras v4 (POST /api/stt, mode="codemix", Web Audio VAD auto-stop)
  └─ Fallback STT: Browser Web Speech API (streaming interim captions)
        │
        ▼  Firebase ID Token (Authorization: Bearer)
Express Backend (server.ts)
  ├─ 1. Grounded Financial & Navigation Intents (serverIntents.ts)
  │     (balance_query, today_transactions, recent_transactions,
  │      suspicious_transactions, monthly_spending, navigate)
  ├─ 2. Scam Analysis: Sentinel-SLM API → Gemini Fallback → Multilingual Rules
  └─ 3. TTS Synthesis (POST /api/tts)
        ├─ Primary: Sarvam Bulbul v3 (named Indian female speakers)
        ├─ Fallback 1: Gemini 3.8 Flash Lite TTS (v1beta)
        └─ Fallback 2: Browser SpeechSynthesis (on-device)
```

## 2. Sarvam Bulbul v3 Female Voice Evaluation Matrix

Sarvam `bulbul:v2` is deprecated. Sentinel integrates **`bulbul:v3`** (`POST https://api.sarvam.ai/text-to-speech`, header `api-subscription-key`) with allowlisted female speakers:

| Speaker ID | Tone Profile | Best Use Case | Recommended |
| :--- | :--- | :--- | :--- |
| `priya` | Warm, clear, approachable Indian female | Default safety guidance, fraud alerts, Hinglish/Hindi/Marathi/English | **Yes (Default)** |
| `kavya` | Clear, measured, articulate | Reading amounts, transaction summaries, step-by-step advice | Alternate |
| `shruti` | Soft, patient, empathetic | Complaint intake and Marathi/Hindi reassuring support | Alternate |
| `shreya` | Crisp, confident, professional | English and code-mixed banking prompts | Alternate |
| `ritu` | Bright, friendly everyday | Security education and quick payee checks | Alternate |

All speaker IDs are allowlisted server-side in `serverVoice.ts`, and speech pace is clamped to `0.6–1.5`.

## 3. LiveKit Agents Evaluation Decision

**Decision: Do NOT bundle LiveKit Agents in this single-container runtime.**

- LiveKit Agents require an external LiveKit Cloud or self-hosted SFU (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`) plus a separate long-running Python/Node worker process.
- Because none of those credentials or sidecar workers are provisioned here, adding LiveKit SDK packages would add unused bundle weight and non-functional code.
- Instead, Sentinel implements a lightweight **single-node real-time voice loop** with:
  - Web Audio VAD auto-stop (1.35s silence / 25s max capture)
  - Single-flight mic guard preventing duplicate `MediaStream` tracks
  - Instant barge-in (tapping mic interrupts active TTS playback)
  - Optional continuous hands-free turn re-arming
  - Live `aria-live="polite"` interim & final captions
  - Clean unmount teardown
- **Upgrade Path**: When a dedicated LiveKit Cloud project and worker process are provisioned, swap `startSTTSession` / TTS playback behind the existing provider interface in `src/services/voice/`.

## 4. Environment Variables (Server-Side Only)

Define these in `.env` (local) or platform secrets (never in frontend code):

```env
GEMINI_API_KEY=            # Optional: Gemini assistant + Gemini TTS fallback
SARVAM_API_KEY=            # Recommended: Sarvam Bulbul v3 TTS + Saaras v4 STT
SARVAM_TTS_MODEL=bulbul:v3 # Default: bulbul:v3
SARVAM_STT_MODEL=saaras:v4 # Default: saaras:v4
LIVEKIT_URL=               # Optional future WebRTC voice room URL
LIVEKIT_API_KEY=           # Optional future LiveKit key
LIVEKIT_API_SECRET=        # Optional future LiveKit secret
```

## 5. API Endpoints

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Overall engine + voice readiness |
| `GET` | `/api/voice/health` | Public | Voice provider flags (no secrets) |
| `GET` | `/api/voice/speakers` | Public | Allowlisted Sarvam Bulbul v3 female speakers |
| `POST` | `/api/stt` | Firebase Bearer (`401` if missing) | Sarvam Saaras v4 transcription (`7mb` route-scoped limit, `5mb` audio cap) |
| `POST` | `/api/tts` | Firebase Bearer (`401` if missing) | Sarvam Bulbul v3 → Gemini TTS fallback (`503` triggers browser fallback) |
| `POST` | `/api/assistant` | Firebase Bearer (`401` if missing) | Grounded financial/navigation intents + Sentinel AI |

## 6. Supported Grounded Financial & Navigation Intents

All financial answers derive **strictly** from the caller's passed transaction records and never fabricate bank balances:

- Balance query (`"Mera account balance kitna hai?"`) — transparently notes that no live bank ledger is connected and reports the logged transaction total.
- Today's transactions (`"Aaj kitne transactions hue?"`)
- Recent transactions (`"Show my recent transactions."`)
- Suspicious / flagged transactions (`"Mujhe suspicious transactions dikhao."`)
- Monthly spending summary (`"Last month ka spending summary batao."`)
- Voice navigation (`"Transaction history open karo."`, complaints, scam detection, payee verification, education, settings, overview) — strictly allowlisted routes executed in `AppLayout.tsx`.

## 7. Security Safeguards

- All AI/voice API keys (`SARVAM_API_KEY`, `GEMINI_API_KEY`) stay strictly server-side in `process.env`.
- `POST /api/stt`, `POST /api/tts`, and `POST /api/assistant` enforce Firebase ID token verification via Identity Toolkit (`Authorization: Bearer`).
- Audio uploads enforce a strict MIME allowlist and `128 B`–`5 MB` size cap; speaker IDs and navigation routes are strictly allowlisted.
- Text captions render via standard React JSX escaping (no raw HTML injection).

## 8. Accessibility & Keyboard Shortcuts

- `Alt+V`: Open or collapse the persistent Voice Assistant Dock from any authenticated screen.
- `Esc`: Collapse the Voice Dock.
- `aria-live="polite"` regions announce voice status and live interim transcription.
- Full manual text input remains available whenever microphone access is unavailable or muted.

## 9. Deployment

```bash
npm install
npm run build
npm start
```

Configure `SARVAM_API_KEY` (and optionally `GEMINI_API_KEY`) in the server environment to activate cloud neural voices and Saaras v4 STT automatically. When unset, the app runs seamlessly with Browser Web Speech STT, Browser `SpeechSynthesis` TTS, and the grounded multilingual intent/rule engine.
