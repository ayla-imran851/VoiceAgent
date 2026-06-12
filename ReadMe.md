# Densmore Insurance – Voice Agent

A real-time voice assistant using **OpenAI Realtime API** (speech-to-text via Whisper + VAD) and **ElevenLabs** (text-to-speech). Users can speak directly or type; the agent responds with synthesized voice.

---

## Architecture

```
Browser mic (PCM16)
    │
    ▼ WebSocket (/ws/realtime)
Node.js Server
    ├── → OpenAI Realtime API (VAD + Whisper transcription)
    ├── → GPT-4o Chat Completion (knowledge base + system prompt)
    └── → ElevenLabs TTS (audio/mpeg base64)
    │
    ▼ WebSocket back to browser
Browser (plays audio)
```

**Two interaction modes:**

1. **Voice** – Browser mic → OpenAI Realtime (transcription) → GPT-4o → ElevenLabs → audio playback
2. **Text** – Type → POST /api/voice → GPT-4o → ElevenLabs → audio playback

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```
OPENAI_API_KEY=sk-your-openai-key-here
ELEVENLABS_API_KEY=your-elevenlabs-key-here
ELEVENLABS_VOICE_ID=EXAVITQu4vr4xnSDxMaL
PORT=3001
```

### 3. Run

```bash
npm start
# or for development with auto-reload:
npm run dev
```

Open **http://localhost:3001**

---

## API Keys

### OpenAI

- Get at: https://platform.openai.com/api-keys
- Requires access to `gpt-4o-realtime-preview` model
- Enable at: https://platform.openai.com/account/limits

### ElevenLabs

- Get at: https://elevenlabs.io → Profile → API Key
- Default voice: **Sarah** (`EXAVITQu4vr4xnSDxMaL`) – warm, professional
- Browse voices: https://elevenlabs.io/voice-library
- List your voices: `GET /api/voices` once server is running

---

## Voice ID Options (ElevenLabs)

| Voice ID               | Name   | Style                        |
| ---------------------- | ------ | ---------------------------- |
| `EXAVITQu4vr4xnSDxMaL` | Sarah  | Warm, professional (default) |
| `21m00Tcm4TlvDq8ikWAM` | Rachel | Calm, friendly               |
| `AZnzlk1XvdvUeBnXmlld` | Domi   | Confident, strong            |
| `pNInz6obpgDQGcFmaJgB` | Adam   | Authoritative                |

---

## REST Endpoints

| Method | Path                   | Description                   |
| ------ | ---------------------- | ----------------------------- |
| POST   | `/api/chat`            | Text-only chat (no audio)     |
| POST   | `/api/voice`           | Text → GPT → ElevenLabs audio |
| GET    | `/api/voices`          | List ElevenLabs voices        |
| DELETE | `/api/chat/:sessionId` | Clear session history         |

### WebSocket

`ws://localhost:3001/ws/realtime?sessionId=YOUR_ID`

**Client → Server:**

- Binary frames: raw PCM16 audio at 24kHz mono
- `{ type: "commit_audio" }` – manually commit buffer
- `{ type: "clear_audio" }` – clear audio buffer
- `{ type: "clear_session" }` – reset conversation

**Server → Client:**

- `{ type: "ready", sessionId }` – WS ready
- `{ type: "speech_started" }` – VAD detected speech
- `{ type: "speech_stopped" }` – VAD detected silence
- `{ type: "transcript", text }` – user speech transcribed
- `{ type: "text_reply", text }` – GPT-4o response text
- `{ type: "audio_reply", audioBase64 }` – ElevenLabs MP3 base64
- `{ type: "error", message }` – error notification
- `{ type: "session_cleared" }` – session cleared

---

## Production Notes

- **HTTPS required** for microphone access in production (use nginx + certbot)
- **Session storage**: currently in-memory; use Redis for multi-instance deployments
- **Rate limiting**: add `express-rate-limit` for public-facing deployments
- **ElevenLabs latency**: `eleven_turbo_v2_5` model gives ~400ms TTFB
- **OpenAI Realtime**: uses server-side VAD with 1s silence detection

---

## File Structure

```
densmore-voice-agent/
├── server.js          # Main server (Express + WebSocket)
├── knowledgeBase.js   # Insurance knowledge base
├── package.json
├── .env.example       # Environment template
└── public/
    └── index.html     # Voice agent UI
```
