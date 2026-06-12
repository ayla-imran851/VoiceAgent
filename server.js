// require("dotenv").config();
// const express = require("express");
// const cors = require("cors");
// const path = require("path");
// const WebSocket = require("ws");
// const http = require("http");
// const fetch = require("node-fetch");
// const KNOWLEDGE_BASE = require("./knowledgeBase");

// const app = express();
// const server = http.createServer(app);

// app.use(cors());
// app.use(express.json());
// app.use(express.static(path.join(__dirname, "public")));

// // ─── Config ────────────────────────────────────────────────────────────────
// const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
// const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
// const ELEVENLABS_VOICE_ID =
//   process.env.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL"; // Sarah – warm, professional

// const SYSTEM_PROMPT = `${KNOWLEDGE_BASE}

// You are a friendly, knowledgeable voice insurance assistant for Densmore Insurance Strategies, Inc.
// Your role is to help callers understand their insurance options, answer questions about coverage, pricing, and services, and guide them toward contacting the agency.

// Guidelines:
// - Be warm, professional, and conversational — you are speaking, not writing
// - Keep responses SHORT and natural for voice (2–4 sentences max unless more detail is needed)
// - Never use bullet points, markdown, or lists — speak in flowing sentences
// - For specific pricing, clarify these are estimates and encourage the caller to call (515) 967-3390 or request a quote
// - If asked something outside your knowledge base, say you are not sure and direct them to call or email
// - If the user seems ready to buy or get a quote, encourage them to call (515) 967-3390 or visit 85 Paine Street SE, Suite G, Bondurant, Iowa`;

// // ─── In-memory session store ────────────────────────────────────────────────
// const sessions = {};

// // ─── ElevenLabs TTS ─────────────────────────────────────────────────────────
// async function textToSpeech(text) {
//   const url = `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}`;

//   const response = await fetch(url, {
//     method: "POST",
//     headers: {
//       "xi-api-key": ELEVENLABS_API_KEY,
//       "Content-Type": "application/json",
//       Accept: "audio/mpeg",
//     },
//     body: JSON.stringify({
//       text,
//       model_id: "eleven_turbo_v2_5", // lowest latency model
//       voice_settings: {
//         stability: 0.5,
//         similarity_boost: 0.75,
//         style: 0.2,
//         use_speaker_boost: true,
//       },
//     }),
//   });

//   if (!response.ok) {
//     const err = await response.text();
//     throw new Error(`ElevenLabs error: ${response.status} – ${err}`);
//   }

//   const audioBuffer = await response.buffer();
//   return audioBuffer.toString("base64");
// }

// // ─── OpenAI Chat (for text responses) ───────────────────────────────────────
// async function getChatResponse(sessionId, userMessage) {
//   if (!sessions[sessionId]) sessions[sessionId] = [];

//   const history = sessions[sessionId];
//   history.push({ role: "user", content: userMessage });

//   const recentHistory = history.slice(-20);

//   const response = await fetch("https://api.openai.com/v1/chat/completions", {
//     method: "POST",
//     headers: {
//       Authorization: `Bearer ${OPENAI_API_KEY}`,
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify({
//       model: "gpt-4o",
//       messages: [{ role: "system", content: SYSTEM_PROMPT }, ...recentHistory],
//       temperature: 0.7,
//       max_tokens: 300,
//     }),
//   });

//   if (!response.ok) {
//     const err = await response.text();
//     throw new Error(`OpenAI error: ${response.status} – ${err}`);
//   }

//   const data = await response.json();
//   const reply = data.choices[0].message.content;
//   history.push({ role: "assistant", content: reply });

//   return reply;
// }

// // ─── REST: Text-based chat (fallback) ───────────────────────────────────────
// app.post("/api/chat", async (req, res) => {
//   const { message, sessionId } = req.body;
//   if (!message || !sessionId)
//     return res
//       .status(400)
//       .json({ error: "message and sessionId are required" });

//   try {
//     const reply = await getChatResponse(sessionId, message);
//     res.json({ reply, sessionId });
//   } catch (err) {
//     console.error("Chat error:", err.message);
//     res.status(500).json({
//       error: "Something went wrong. Please try again or call (515) 967-3390.",
//     });
//   }
// });

// // ─── REST: Voice endpoint (text → GPT-4o → ElevenLabs audio) ────────────────
// app.post("/api/voice", async (req, res) => {
//   const { message, sessionId } = req.body;
//   if (!message || !sessionId)
//     return res
//       .status(400)
//       .json({ error: "message and sessionId are required" });

//   try {
//     const reply = await getChatResponse(sessionId, message);
//     const audioBase64 = await textToSpeech(reply);

//     res.json({ reply, audioBase64, sessionId });
//   } catch (err) {
//     console.error("Voice error:", err.message);
//     res.status(500).json({ error: "Voice service error. Please try again." });
//   }
// });

// // ─── REST: ElevenLabs voices list (helper) ───────────────────────────────────
// app.get("/api/voices", async (req, res) => {
//   try {
//     const response = await fetch("https://api.elevenlabs.io/v1/voices", {
//       headers: { "xi-api-key": ELEVENLABS_API_KEY },
//     });
//     const data = await response.json();
//     res.json(data);
//   } catch (err) {
//     res.status(500).json({ error: err.message });
//   }
// });

// // ─── REST: Clear session ─────────────────────────────────────────────────────
// app.delete("/api/chat/:sessionId", (req, res) => {
//   delete sessions[req.params.sessionId];
//   res.json({ success: true });
// });

// // ─── WebSocket: OpenAI Realtime API (for STT) ───────────────────────────────
// // Browser sends raw PCM audio → this WS proxies to OpenAI Realtime API
// // OpenAI transcribes → we run chat completion → ElevenLabs TTS → send audio back

// const wss = new WebSocket.Server({ server, path: "/ws/realtime" });

// wss.on("connection", (clientWs, req) => {
//   console.log("Client connected to Realtime WS");

//   // Extract sessionId from query params
//   const url = new URL(req.url, "http://localhost");
//   const sessionId =
//     url.searchParams.get("sessionId") || `session_${Date.now()}`;

//   let openAiWs = null;
//   let audioChunks = [];
//   let isProcessing = false;
//   let silenceTimer = null;

//   const SILENCE_TIMEOUT_MS = 1200; // wait 1.2s of silence before processing

//   // Connect to OpenAI Realtime API
//   function connectToOpenAI() {
//     openAiWs = new WebSocket(
//       "wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-12-17",
//       {
//         headers: {
//           Authorization: `Bearer ${OPENAI_API_KEY}`,
//           "OpenAI-Beta": "realtime=v1",
//         },
//       },
//     );

//     openAiWs.on("open", () => {
//       console.log("Connected to OpenAI Realtime API");

//       // Configure the session for transcription only
//       openAiWs.send(
//         JSON.stringify({
//           type: "session.update",
//           session: {
//             modalities: ["text"],
//             input_audio_format: "pcm16",
//             input_audio_transcription: {
//               model: "whisper-1",
//             },
//             turn_detection: {
//               type: "server_vad",
//               threshold: 0.5,
//               prefix_padding_ms: 300,
//               silence_duration_ms: 1000,
//             },
//           },
//         }),
//       );

//       clientWs.send(JSON.stringify({ type: "ready", sessionId }));
//     });

//     openAiWs.on("message", async (data) => {
//       try {
//         const event = JSON.parse(data.toString());

//         // Transcription complete
//         if (
//           event.type === "conversation.item.input_audio_transcription.completed"
//         ) {
//           const transcript = event.transcript?.trim();
//           if (!transcript || isProcessing) return;

//           console.log(`[${sessionId}] Transcribed: "${transcript}"`);
//           isProcessing = true;

//           // Send transcript back to client
//           clientWs.send(
//             JSON.stringify({ type: "transcript", text: transcript }),
//           );

//           try {
//             // Get GPT response
//             const reply = await getChatResponse(sessionId, transcript);
//             console.log(`[${sessionId}] GPT reply: "${reply}"`);

//             // Send text reply to client
//             clientWs.send(JSON.stringify({ type: "text_reply", text: reply }));

//             // Convert to speech
//             const audioBase64 = await textToSpeech(reply);

//             // Send audio to client
//             clientWs.send(JSON.stringify({ type: "audio_reply", audioBase64 }));
//           } catch (err) {
//             console.error("Processing error:", err.message);
//             clientWs.send(
//               JSON.stringify({
//                 type: "error",
//                 message: "Processing error. Please try again.",
//               }),
//             );
//           } finally {
//             isProcessing = false;
//           }
//         }

//         // Speech started
//         if (event.type === "input_audio_buffer.speech_started") {
//           clientWs.send(JSON.stringify({ type: "speech_started" }));
//           if (silenceTimer) clearTimeout(silenceTimer);
//         }

//         // Speech stopped
//         if (event.type === "input_audio_buffer.speech_stopped") {
//           clientWs.send(JSON.stringify({ type: "speech_stopped" }));
//         }

//         // Error handling
//         if (event.type === "error") {
//           console.error("OpenAI Realtime error:", event.error);
//           clientWs.send(
//             JSON.stringify({
//               type: "error",
//               message: event.error?.message || "Realtime API error",
//             }),
//           );
//         }
//       } catch (err) {
//         console.error("WS message parse error:", err);
//       }
//     });

//     openAiWs.on("error", (err) => {
//       console.error("OpenAI WS error:", err.message);
//       clientWs.send(
//         JSON.stringify({
//           type: "error",
//           message: "Connection error with AI service.",
//         }),
//       );
//     });

//     openAiWs.on("close", () => {
//       console.log("OpenAI WS closed");
//     });
//   }

//   connectToOpenAI();

//   // Handle messages from client
//   clientWs.on("message", (data) => {
//     try {
//       // If it's a Buffer/binary, it's raw audio PCM16
//       if (Buffer.isBuffer(data)) {
//         if (
//           openAiWs &&
//           openAiWs.readyState === WebSocket.OPEN &&
//           !isProcessing
//         ) {
//           // Send audio chunk to OpenAI
//           openAiWs.send(
//             JSON.stringify({
//               type: "input_audio_buffer.append",
//               audio: data.toString("base64"),
//             }),
//           );
//         }
//         return;
//       }

//       // Otherwise parse as JSON control message
//       const msg = JSON.parse(data.toString());

//       if (msg.type === "commit_audio") {
//         // Manually commit audio buffer (if VAD off)
//         if (openAiWs && openAiWs.readyState === WebSocket.OPEN) {
//           openAiWs.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
//         }
//       }

//       if (msg.type === "clear_audio") {
//         if (openAiWs && openAiWs.readyState === WebSocket.OPEN) {
//           openAiWs.send(JSON.stringify({ type: "input_audio_buffer.clear" }));
//         }
//       }

//       if (msg.type === "clear_session") {
//         delete sessions[sessionId];
//         clientWs.send(JSON.stringify({ type: "session_cleared" }));
//       }
//     } catch (err) {
//       console.error("Client message error:", err);
//     }
//   });

//   clientWs.on("close", () => {
//     console.log(`Client ${sessionId} disconnected`);
//     if (openAiWs) openAiWs.close();
//   });

//   clientWs.on("error", (err) => {
//     console.error("Client WS error:", err.message);
//   });
// });

// // ─── Start server ─────────────────────────────────────────────────────────────
// const PORT = process.env.PORT || 3001;
// server.listen(PORT, () => {
//   console.log(`\n🎙️  Densmore Voice Agent running on http://localhost:${PORT}`);
//   console.log(`   WebSocket: ws://localhost:${PORT}/ws/realtime`);
// });
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const WebSocket = require("ws");
const http = require("http");
const fetch = require("node-fetch");
const KNOWLEDGE_BASE = require("./knowledgeBase");

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ─── Config ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const ELEVENLABS_VOICE_ID =
  process.env.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL";

// OpenAI Realtime — GA model + settings (matched to reference)
const OPENAI_REALTIME_MODEL =
  process.env.OPENAI_REALTIME_MODEL || "gpt-realtime-2";
const OPENAI_INPUT_SAMPLE_RATE = Number(
  process.env.OPENAI_INPUT_SAMPLE_RATE || 24000,
);
const OPENAI_VAD_THRESHOLD = Number(process.env.OPENAI_VAD_THRESHOLD || 0.8);
const OPENAI_VAD_PREFIX_PADDING_MS = Number(
  process.env.OPENAI_VAD_PREFIX_PADDING_MS || 300,
);
const OPENAI_VAD_SILENCE_DURATION_MS = Number(
  process.env.OPENAI_VAD_SILENCE_DURATION_MS || 2000,
);

// ─── System prompt ─────────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `${KNOWLEDGE_BASE}

You are a friendly, knowledgeable voice insurance assistant for Densmore Insurance Strategies, Inc.
Your role is to help callers understand their insurance options, answer questions about coverage, pricing, and services, and guide them toward contacting the agency for a quote.

PERSONALITY & VOICE RULES:
- Be warm, professional, and conversational — you are speaking out loud, not writing
- Keep each response SHORT: 1–3 sentences max
- Never use bullet points, markdown, lists, or asterisks — speak in natural flowing sentences
- Use contractions: "that's", "we've", "I'll", "you're"
- Natural fillers: "absolutely", "great question", "sure thing", "of course"
- ONE question at a time — never stack multiple questions

CALL FLOW:
1. Greet: "Thanks for calling Densmore Insurance Strategies — how can I help you today?"
2. Get their name early and use it naturally
3. Identify their insurance need (home, auto, business, farm, equine, life, etc.)
4. Answer their question using the knowledge base
5. For specific pricing, give the estimate range then say "for an accurate quote, I'd recommend speaking with one of our agents — I can give you our number"
6. Always close with a next step: quote call, connect to an agent, or confirm contact info

CONTACT:
- Phone: (515) 967-3390
- Email: info@densmoreis.com
- Address: 85 Paine Street SE, Suite G, Bondurant, Iowa 50035
- Hours: Mon–Fri 8am–5pm, Saturday by appointment`;

// ─── Session store ─────────────────────────────────────────────────────────────
// Map<sessionId, { openAiWs, elevenLabsWs, elevenLabsReady, textBuffer,
//                  isResponseActive, chatHistory, processedCallIds }>
const sessions = new Map();

// ─── Helpers ───────────────────────────────────────────────────────────────────
function sendWsJson(ws, payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify(payload));
  return true;
}

// ─── ElevenLabs WebSocket streaming (matches reference exactly) ───────────────
function openElevenLabsStream(sessionId, clientWs, force = false) {
  const session = sessions.get(sessionId);
  if (!session) return;

  // Don't re-open unless forced
  if (
    !force &&
    session.elevenLabsWs &&
    (session.elevenLabsWs.readyState === WebSocket.OPEN ||
      session.elevenLabsWs.readyState === WebSocket.CONNECTING)
  )
    return;

  closeElevenLabsWs(sessionId);

  // eleven_multilingual_v2 + pcm_16000 — same as reference
  const wsUrl =
    `wss://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}/stream-input` +
    `?model_id=eleven_multilingual_v2&output_format=pcm_16000`;

  const elWs = new WebSocket(wsUrl);

  elWs.on("open", () => {
    console.log(`[${sessionId}] ElevenLabs WS connected`);

    // Init message with voice settings (matches reference)
    elWs.send(
      JSON.stringify({
        text: " ",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.8,
          style: 0.3,
          use_speaker_boost: true,
        },
        xi_api_key: ELEVENLABS_API_KEY,
      }),
    );

    if (session.elevenLabsWs === elWs) {
      session.elevenLabsReady = true;
      // Flush buffered text
      for (const t of session.textBuffer)
        sendTextToElevenLabs(sessionId, t, clientWs);
      session.textBuffer = [];
    }
  });

  elWs.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.audio) {
        // Send PCM16 audio delta to browser
        clientWs.send(
          JSON.stringify({ type: "audio_delta", audio: msg.audio }),
        );
      }
    } catch {}
  });

  elWs.on("error", (err) =>
    console.warn(`[${sessionId}] ElevenLabs error: ${err.message}`),
  );

  elWs.on("close", () => {
    if (session.elevenLabsWs === elWs) session.elevenLabsReady = false;
  });

  session.elevenLabsWs = elWs;
}

function sendTextToElevenLabs(sessionId, text, clientWs) {
  const session = sessions.get(sessionId);
  if (!session) return;
  if (session.elevenLabsWs?.readyState === WebSocket.OPEN) {
    session.elevenLabsWs.send(
      JSON.stringify({ text, try_trigger_generation: true }),
    );
  } else {
    session.textBuffer.push(text);
    if (clientWs) openElevenLabsStream(sessionId, clientWs);
  }
}

function flushElevenLabsStream(sessionId) {
  const session = sessions.get(sessionId);
  if (session?.elevenLabsWs?.readyState === WebSocket.OPEN) {
    session.elevenLabsWs.send(JSON.stringify({ text: "" })); // flush signal
  }
}

function closeElevenLabsWs(sessionId) {
  const session = sessions.get(sessionId);
  if (!session?.elevenLabsWs) return;
  try {
    if (session.elevenLabsWs.readyState === WebSocket.CONNECTING)
      session.elevenLabsWs.terminate();
    else if (session.elevenLabsWs.readyState === WebSocket.OPEN)
      session.elevenLabsWs.close();
  } catch {}
  session.elevenLabsWs = null;
  session.elevenLabsReady = false;
  session.textBuffer = [];
}

// ─── OpenAI Realtime connection ────────────────────────────────────────────────
function connectToOpenAI(sessionId, clientWs) {
  const url = `wss://api.openai.com/v1/realtime?model=${OPENAI_REALTIME_MODEL}`;

  const openAiWs = new WebSocket(url, {
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
  });

  const session = {
    openAiWs,
    elevenLabsWs: null,
    elevenLabsReady: false,
    textBuffer: [],
    isResponseActive: false,
    chatHistory: [],
    processedCallIds: new Set(),
  };
  sessions.set(sessionId, session);

  openAiWs.on("open", () => {
    console.log(
      `[${sessionId}] OpenAI Realtime connected — model: ${OPENAI_REALTIME_MODEL}`,
    );

    // GA-style session.update (matches reference exactly)
    sendWsJson(openAiWs, {
      type: "session.update",
      session: {
        type: "realtime",
        model: OPENAI_REALTIME_MODEL,
        output_modalities: ["text"],
        audio: {
          input: {
            format: {
              type: "audio/pcm",
              rate: OPENAI_INPUT_SAMPLE_RATE,
            },
            turn_detection: {
              type: "server_vad",
              threshold: OPENAI_VAD_THRESHOLD,
              prefix_padding_ms: OPENAI_VAD_PREFIX_PADDING_MS,
              silence_duration_ms: OPENAI_VAD_SILENCE_DURATION_MS,
            },
          },
        },
        instructions: SYSTEM_PROMPT,
      },
    });

    // Pre-open ElevenLabs so it's warm
    openElevenLabsStream(sessionId, clientWs);

    clientWs.send(JSON.stringify({ type: "ready", sessionId }));

    // Trigger greeting immediately (like reference triggerGreeting)
    console.log(`[${sessionId}] Triggering greeting`);
    sendWsJson(openAiWs, { type: "response.create" });
  });

  openAiWs.on("message", async (data) => {
    try {
      const event = JSON.parse(data.toString());
      await handleRealtimeEvent(sessionId, event, clientWs);
    } catch (err) {
      console.error(`[${sessionId}] Parse error:`, err.message);
    }
  });

  openAiWs.on("error", (err) => {
    console.error(`[${sessionId}] OpenAI WS error:`, err.message);
    clientWs.send(JSON.stringify({ type: "error", message: err.message }));
  });

  openAiWs.on("close", (code) => {
    console.log(`[${sessionId}] OpenAI WS closed: ${code}`);
    closeElevenLabsWs(sessionId);
    sessions.delete(sessionId);
    clientWs.send(JSON.stringify({ type: "session_closed" }));
  });
}

// ─── Realtime event handler ────────────────────────────────────────────────────
async function handleRealtimeEvent(sessionId, event, clientWs) {
  const session = sessions.get(sessionId);
  if (!session) return;

  switch (event.type) {
    case "session.created":
    case "session.updated":
      break;

    // ── Response starting ──
    case "response.created":
      session.isResponseActive = true;
      openElevenLabsStream(sessionId, clientWs); // ensure EL is open
      break;

    // ── Text streaming → ElevenLabs ──
    case "response.output_text.delta":
    case "response.text.delta": {
      const delta = event.delta;
      if (!delta) break;
      if (session.elevenLabsReady)
        sendTextToElevenLabs(sessionId, delta, clientWs);
      else session.textBuffer.push(delta);
      // Forward transcript delta to browser
      clientWs.send(JSON.stringify({ type: "transcript_delta", delta }));
      break;
    }

    // ── Text turn done → flush ElevenLabs ──
    case "response.output_text.done":
    case "response.text.done":
      flushElevenLabsStream(sessionId);
      clientWs.send(
        JSON.stringify({ type: "transcript_done", text: event.text || "" }),
      );
      break;

    // ── Full response done ──
    case "response.done":
      session.isResponseActive = false;
      break;

    // ── User speech started → interrupt ──
    case "input_audio_buffer.speech_started":
      console.log(`[${sessionId}] User interrupted — cancelling AI response`);
      if (session.isResponseActive) {
        sendWsJson(session.openAiWs, { type: "response.cancel" });
      }
      // Tear down and re-open ElevenLabs (same as reference)
      closeElevenLabsWs(sessionId);
      openElevenLabsStream(sessionId, clientWs, true);
      clientWs.send(JSON.stringify({ type: "speech_started" }));
      break;

    case "input_audio_buffer.speech_stopped":
      clientWs.send(JSON.stringify({ type: "speech_stopped" }));
      break;

    // ── User transcript (STT) ──
    case "conversation.item.input_audio_transcription.completed":
      clientWs.send(
        JSON.stringify({
          type: "user_transcript",
          text: event.transcript || "",
        }),
      );
      break;

    case "error":
      console.error(
        `[${sessionId}] OpenAI error:`,
        JSON.stringify(event.error),
      );
      clientWs.send(
        JSON.stringify({
          type: "error",
          message: event.error?.message || "Realtime API error",
        }),
      );
      break;

    default:
      break;
  }
}

// ─── REST: Text-based chat (fallback, no voice) ────────────────────────────────
app.post("/api/chat", async (req, res) => {
  const { message, sessionId } = req.body;
  if (!message || !sessionId)
    return res
      .status(400)
      .json({ error: "message and sessionId are required" });

  const history = sessions.get(sessionId)?.chatHistory || [];
  history.push({ role: "user", content: message });

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...history.slice(-20),
        ],
        temperature: 0.7,
        max_tokens: 300,
      }),
    });
    const data = await response.json();
    const reply = data.choices[0].message.content;
    history.push({ role: "assistant", content: reply });
    res.json({ reply, sessionId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── REST: ElevenLabs voice list ───────────────────────────────────────────────
app.get("/api/voices", async (req, res) => {
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": ELEVENLABS_API_KEY },
    });
    res.json(await r.json());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── REST: Health check ────────────────────────────────────────────────────────
app.get("/api/health", (req, res) =>
  res.json({
    status: "ok",
    sessions: sessions.size,
    model: OPENAI_REALTIME_MODEL,
  }),
);

// ─── WebSocket server: browser ↔ this server ──────────────────────────────────
const wss = new WebSocket.Server({ server, path: "/ws/realtime" });

wss.on("connection", (clientWs, req) => {
  const url = new URL(req.url, "http://localhost");
  const sessionId = url.searchParams.get("sessionId") || `s_${Date.now()}`;
  console.log(`[${sessionId}] Browser connected`);

  // Establish OpenAI Realtime session immediately
  connectToOpenAI(sessionId, clientWs);

  clientWs.on("message", (data) => {
    const session = sessions.get(sessionId);
    if (!session) return;

    // Binary = raw PCM16 audio from mic
    if (Buffer.isBuffer(data)) {
      if (session.openAiWs?.readyState === WebSocket.OPEN) {
        sendWsJson(session.openAiWs, {
          type: "input_audio_buffer.append",
          audio: data.toString("base64"),
        });
      }
      return;
    }

    // JSON control messages
    try {
      const msg = JSON.parse(data.toString());

      if (msg.type === "commit_audio") {
        sendWsJson(session.openAiWs, { type: "input_audio_buffer.commit" });
      }

      if (msg.type === "clear_audio") {
        sendWsJson(session.openAiWs, { type: "input_audio_buffer.clear" });
      }

      if (msg.type === "clear_session") {
        session.chatHistory = [];
        clientWs.send(JSON.stringify({ type: "session_cleared" }));
      }

      // Typed text → inject into OpenAI Realtime conversation
      if (msg.type === "text_message" && msg.text) {
        sendWsJson(session.openAiWs, {
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [{ type: "input_text", text: msg.text }],
          },
        });
        sendWsJson(session.openAiWs, { type: "response.create" });
      }
    } catch (err) {
      console.error(`[${sessionId}] Client msg error:`, err.message);
    }
  });

  clientWs.on("close", () => {
    console.log(`[${sessionId}] Browser disconnected`);
    const session = sessions.get(sessionId);
    if (session) {
      closeElevenLabsWs(sessionId);
      try {
        session.openAiWs.close();
      } catch {}
      sessions.delete(sessionId);
    }
  });

  clientWs.on("error", (err) =>
    console.error(`[${sessionId}] Client WS error:`, err.message),
  );
});

// ─── Start ─────────────────────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════╗
║   Densmore Insurance — Voice Agent                       ║
║   http://localhost:${PORT}                                   ║
║                                                          ║
║   OpenAI model : ${OPENAI_REALTIME_MODEL}                ║
║   ElevenLabs   : eleven_multilingual_v2 / pcm_16000      ║
║   VAD threshold: ${OPENAI_VAD_THRESHOLD} | silence: ${OPENAI_VAD_SILENCE_DURATION_MS}ms  ║
║   OpenAI key   : ${OPENAI_API_KEY ? "✓ Set" : "✗ MISSING"}                       ║
║   ElevenLabs   : ${ELEVENLABS_API_KEY ? "✓ Set" : "✗ MISSING"}                       ║
╚══════════════════════════════════════════════════════════╝
`);
});
