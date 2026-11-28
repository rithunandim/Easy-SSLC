import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  type LiveServerMessage,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MAX_MESSAGES = 40;
const MAX_TEXT_LENGTH = 4000;
const MAX_CATALOG_LENGTH = 3000;
const MAX_TTS_LENGTH = 1500;
const MAX_AUDIO_TRANSCRIBE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_UPLOAD_BYTES = 250 * 1024 * 1024; // 250 MB
const BOOTSTRAPPED_ADMIN_EMAIL = 'rithunandim@gmail.com';

const UPLOAD_VIDEO_DIR = path.resolve(__dirname, 'uploads', 'videos');
fs.mkdirSync(UPLOAD_VIDEO_DIR, { recursive: true });

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')
) as FirebaseAppletConfig;

type ChatMode = 'general' | 'deep' | 'fast';

interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

interface ChatRequestBody {
  messages?: unknown;
  mode?: unknown;
  subjectContext?: unknown;
  catalogSummary?: unknown;
}

interface TtsRequestBody {
  text?: unknown;
}

const MIME_TO_EXT: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/ogg': '.ogv',
  'video/quicktime': '.mov',
};

const EXT_ALLOWLIST = new Set(['.mp4', '.webm', '.ogv', '.mov']);

function resolveVideoExtension(contentType: string | undefined, headerFileName: string | undefined): string | null {
  const mime = (contentType || '').split(';')[0].trim().toLowerCase();
  if (mime && MIME_TO_EXT[mime]) {
    return MIME_TO_EXT[mime];
  }
  if (headerFileName) {
    const decoded = decodeURIComponent(headerFileName);
    const ext = path.extname(decoded).toLowerCase();
    if (EXT_ALLOWLIST.has(ext)) {
      return ext;
    }
  }
  return null;
}

async function verifyAdminRequest(authHeader: string | undefined): Promise<{ uid: string; email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    return null;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      return null;
    }

    const lookupData = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const account = lookupData.users?.[0];
    if (!account?.localId || !account?.email || !account.emailVerified) {
      return null;
    }

    if (account.email === BOOTSTRAPPED_ADMIN_EMAIL) {
      return { uid: account.localId, email: account.email };
    }

    // Check secondary admin entry in Firestore /admins/{uid} using the caller's own ID token
    const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/admins/${encodeURIComponent(account.localId)}`;

    const adminRes = await fetch(adminDocUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });

    if (adminRes.ok) {
      return { uid: account.localId, email: account.email };
    }
    return null;
  } catch {
    return null;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildTutorSystemInstruction(
  subjectContext?: string,
  catalogSummary?: string
): string {
  const focus =
    subjectContext && subjectContext !== 'all'
      ? `Current focus subject/topic: ${subjectContext} (Kerala Class 10 SSLC).`
      : 'You assist with PowerPoint presentation doubts, general academic/concept questions, AND all 8 core Kerala Class 10 SSLC subjects: Mathematics, Physics, Chemistry, Biology, Social Science I, Social Science II, English, and Malayalam (First Language).';

  const catalogBlock = catalogSummary
    ? `Live Easy SSLC Course Catalog right now:\n${catalogSummary}\nUse this catalog when asked whether any classes, lessons ("പാഠങ്ങൾ"), or study materials are available in the app.`
    : 'If asked whether any classes or lessons are uploaded yet, check context or let the user know they can browse the Subjects section for newly added classes.';

  return [
    'You are Vidya AI (വിദ്യ AI), the Easy SSLC Voice-to-Text Doubt Clearance Assistant.',
    focus,
    catalogBlock,
    'Help clearly with ANY doubt the user asks — including PowerPoint presentation doubts, slide explanations, summarizing topics into clean bullet points, SSLC exam doubts, formulas, concepts, available classes/lessons ("പാഠങ്ങൾ ഉണ്ടോ?"), or Malayalam/English poems and songs.',
    'Note: In Malayalam speech-to-text, "പാഠങ്ങൾ" (lessons/chapters) is sometimes heard as "പാട്ടുകൾ" (songs); answer helpfully for whichever they mean.',
    'If the user asks in Malayalam (or mixed Malayalam-English), reply clearly in natural Malayalam with helpful English technical terms in brackets when useful. If they ask in English, reply in clear English.',
    'Format answers cleanly with short, well-structured paragraphs or concise bullet points so someone presenting live on slides or studying can read and clear their doubt immediately.',
  ].join(' ');
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 500,
      message: 'Gemini API key is missing in server configuration (Settings > Secrets).',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key permission denied or invalid. Please check your key in Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'Requested Gemini model was not found or is currently unavailable.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unable to generate response right now.',
  };
}

async function startServer() {
  const app = express();

  // Serve uploaded video files with range request support before Vite/JSON middleware
  app.use(
    '/uploads/videos',
    express.static(UPLOAD_VIDEO_DIR, {
      acceptRanges: true,
      maxAge: '1d',
    })
  );

  // Direct Admin Video Upload Endpoint (streams raw video binary directly to disk)
  app.post('/api/upload/video', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Only verified administrators can upload class videos.' });
      return;
    }

    const rawFileNameHeader =
      typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined;
    const ext = resolveVideoExtension(req.headers['content-type'], rawFileNameHeader);
    if (!ext) {
      res.status(400).json({
        error: 'Unsupported video format. Please upload MP4, WebM, MOV, or OGG video files.',
      });
      return;
    }

    const declaredLength = Number(req.headers['content-length'] || 0);
    if (declaredLength > MAX_VIDEO_UPLOAD_BYTES) {
      res.status(413).json({
        error: 'Video file exceeds the 250 MB upload limit.',
      });
      return;
    }

    const safeFileName = `video_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    const resolvedDest = path.resolve(UPLOAD_VIDEO_DIR, safeFileName);
    if (!resolvedDest.startsWith(UPLOAD_VIDEO_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }

    let bytesReceived = 0;
    let aborted = false;
    const writeStream = fs.createWriteStream(resolvedDest);

    const cleanupPartial = () => {
      try {
        writeStream.destroy();
      } catch {
        // Ignore
      }
      fs.unlink(resolvedDest, () => {});
    };

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      bytesReceived += chunk.length;
      if (bytesReceived > MAX_VIDEO_UPLOAD_BYTES) {
        aborted = true;
        cleanupPartial();
        if (!res.headersSent) {
          res.status(413).json({ error: 'Video file exceeds the 250 MB upload limit.' });
        }
        req.destroy();
      }
    });

    req.on('aborted', () => {
      if (!aborted) {
        aborted = true;
        cleanupPartial();
      }
    });

    writeStream.on('error', () => {
      if (!aborted) {
        aborted = true;
        cleanupPartial();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to save uploaded video file.' });
        }
      }
    });

    writeStream.on('finish', () => {
      if (aborted) return;
      if (bytesReceived === 0) {
        cleanupPartial();
        res.status(400).json({ error: 'Empty video file received.' });
        return;
      }
      res.json({
        url: `/uploads/videos/${safeFileName}`,
        fileName: safeFileName,
        sizeBytes: bytesReceived,
      });
    });

    req.pipe(writeStream);
  });

  // Delete an uploaded video file when an admin deletes a class
  app.delete('/api/upload/video', async (req, res) => {
    const admin = await verifyAdminRequest(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Only verified administrators can delete uploaded videos.' });
      return;
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl.startsWith('/uploads/videos/')) {
      res.status(400).json({ error: 'Invalid video path.' });
      return;
    }

    const baseName = path.basename(rawUrl);
    if (!/^video_[0-9]+_[a-f0-9]+\.(mp4|webm|ogv|mov)$/i.test(baseName)) {
      res.status(400).json({ error: 'Invalid video filename.' });
      return;
    }

    const resolvedTarget = path.resolve(UPLOAD_VIDEO_DIR, baseName);
    if (!resolvedTarget.startsWith(UPLOAD_VIDEO_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid file path.' });
      return;
    }

    fs.unlink(resolvedTarget, (err) => {
      if (err && err.code !== 'ENOENT') {
        res.status(500).json({ error: 'Failed to remove video file.' });
        return;
      }
      res.json({ deleted: true });
    });
  });

  // Voice-to-Text Transcription Endpoint using free-tier gemini-3.5-transcribe
  app.post(
    '/api/transcribe',
    express.raw({
      type: ['audio/*', 'video/webm', 'application/octet-stream'],
      limit: MAX_AUDIO_TRANSCRIBE_BYTES,
    }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'No audio recording was received. Please speak and try again.' });
          return;
        }

        const rawMime = (req.headers['content-type'] || 'audio/webm')
          .split(';')[0]
          .trim()
          .toLowerCase();

        const allowedAudioMimes = new Set([
          'audio/webm',
          'audio/mp4',
          'audio/m4a',
          'audio/x-m4a',
          'audio/mpeg',
          'audio/mp3',
          'audio/wav',
          'audio/ogg',
          'video/webm',
        ]);

        const mimeType = allowedAudioMimes.has(rawMime)
          ? rawMime === 'video/webm'
            ? 'audio/webm'
            : rawMime === 'audio/m4a' || rawMime === 'audio/x-m4a'
            ? 'audio/mp4'
            : rawMime
          : 'audio/webm';

        const base64AudioString = req.body.toString('base64');
        const ai = getGeminiClient();

        const response = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64AudioString,
                },
              },
              {
                text: 'Transcribe the spoken audio accurately into plain text. The speaker may speak in Malayalam, English, or mixed Malayalam-English (including PowerPoint presentation or SSLC academic terms). Output only the exact spoken words as clean text without quotation marks or extra commentary.',
              },
            ],
          },
        });

        const transcript = (response.text ?? '').trim();
        if (!transcript) {
          res.status(422).json({
            error: 'Could not detect clear speech in the recording. Please try speaking again.',
          });
          return;
        }

        res.json({
          transcript,
          modelUsed: 'gemini-3.5-transcribe',
        });
      } catch (err) {
        const { status, message } = formatApiError(err);
        res.status(status).json({ error: message });
      }
    }
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = (req.body || {}) as ChatRequestBody;
      const rawMessages = body.messages;
      const rawMode = body.mode;
      const rawSubject =
        typeof body.subjectContext === 'string'
          ? body.subjectContext.trim().slice(0, 100)
          : '';
      const rawCatalog =
        typeof body.catalogSummary === 'string'
          ? body.catalogSummary.trim().slice(0, MAX_CATALOG_LENGTH)
          : '';

      if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
        res.status(400).json({ error: 'Conversation messages are required.' });
        return;
      }

      if (rawMessages.length > MAX_MESSAGES) {
        res.status(400).json({ error: `Conversation exceeds ${MAX_MESSAGES} messages.` });
        return;
      }

      const sanitizedMessages: ChatTurnInput[] = [];
      for (const item of rawMessages) {
        if (!item || typeof item !== 'object') {
          res.status(400).json({ error: 'Invalid message format.' });
          return;
        }
        const candidate = item as { role?: unknown; text?: unknown };
        if (candidate.role !== 'user' && candidate.role !== 'model') {
          res.status(400).json({ error: 'Invalid message role.' });
          return;
        }
        if (typeof candidate.text !== 'string') {
          res.status(400).json({ error: 'Message text must be a string.' });
          return;
        }
        const trimmed = candidate.text.trim();
        if (!trimmed || trimmed.length > MAX_TEXT_LENGTH) {
          res.status(400).json({
            error: `Each message must be 1 to ${MAX_TEXT_LENGTH} characters.`,
          });
          return;
        }
        sanitizedMessages.push({ role: candidate.role, text: trimmed });
      }

      const lastMessage = sanitizedMessages[sanitizedMessages.length - 1];
      if (!lastMessage || lastMessage.role !== 'user') {
        res.status(400).json({ error: 'The latest message must come from the user.' });
        return;
      }

      const mode: ChatMode =
        rawMode === 'deep' || rawMode === 'fast' ? rawMode : 'general';

      const model =
        mode === 'fast' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

      const thinkingConfig =
        mode === 'deep'
          ? { thinkingLevel: ThinkingLevel.HIGH }
          : mode === 'general'
          ? { thinkingLevel: ThinkingLevel.LOW }
          : undefined;

      const history = sanitizedMessages.slice(0, -1).map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const ai = getGeminiClient();
      const chat = ai.chats.create({
        model,
        history,
        config: {
          systemInstruction: buildTutorSystemInstruction(rawSubject, rawCatalog),
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      });

      const response = await chat.sendMessage({
        message: lastMessage.text,
      });

      const replyText = (response.text ?? '').trim();
      if (!replyText) {
        res.status(502).json({ error: 'The tutor returned an empty response. Please try again.' });
        return;
      }

      res.json({
        reply: replyText,
        modelUsed: model,
        mode,
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Voice-Over TTS endpoint using gemini-3.8-flash-lite-tts
  app.post('/api/tts', async (req, res) => {
    try {
      const body = (req.body || {}) as TtsRequestBody;
      const rawText = typeof body.text === 'string' ? body.text.trim() : '';

      if (!rawText) {
        res.status(400).json({ error: 'Text is required for voice-over.' });
        return;
      }

      const clippedText = rawText.slice(0, MAX_TTS_LENGTH);
      const ai = getGeminiClient();

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: clippedText,
                speechMetadata: {
                  style: 'Warm, clear, encouraging school teacher explaining to a student',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'Unable to synthesize voice-over audio.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (clientWs, request) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const querySubject = reqUrl.searchParams.get('subject')?.trim().slice(0, 100) || '';

    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isClosed = false;
    let isInitializing = false;

    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const connectLiveSession = async (subjectContext: string, catalogSummary: string) => {
      if (isInitializing || session || isClosed) return;
      isInitializing = true;

      try {
        const ai = getGeminiClient();
        session = await ai.live.connect({
          model: 'gemini-3.8-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Zephyr' },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction:
              buildTutorSystemInstruction(subjectContext, catalogSummary) +
              ' Speak naturally and concisely in the user’s language (Malayalam or English) as an interactive voice-over assistant.',
          },
          callbacks: {
            onopen: () => {
              sendToClient({ type: 'ready' });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendToClient({
                  type: 'inputTranscript',
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                sendToClient({
                  type: 'outputTranscript',
                  text: content.outputTranscription.text,
                });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendToClient({
                    type: 'audio',
                    audio: part.inlineData.data,
                  });
                }
              }
              if (content?.interrupted) {
                sendToClient({ type: 'interrupted' });
              }
              if (content?.turnComplete) {
                sendToClient({ type: 'turnComplete' });
              }
            },
            onerror: (err) => {
              const formatted = formatApiError(err);
              sendToClient({ type: 'error', message: formatted.message });
            },
            onclose: () => {
              if (!isClosed) {
                sendToClient({ type: 'closed' });
              }
            },
          },
        });
      } catch (err) {
        const formatted = formatApiError(err);
        sendToClient({ type: 'error', message: formatted.message });
        clientWs.close();
      }
    };

    const initTimeout = setTimeout(() => {
      if (!isInitializing && !session && !isClosed) {
        connectLiveSession(querySubject, '');
      }
    }, 1000);

    clientWs.on('message', (raw) => {
      if (isClosed) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
          subjectContext?: string;
          catalogSummary?: string;
        };

        if (parsed.type === 'init') {
          clearTimeout(initTimeout);
          const subj =
            typeof parsed.subjectContext === 'string'
              ? parsed.subjectContext.trim().slice(0, 100)
              : querySubject;
          const catalog =
            typeof parsed.catalogSummary === 'string'
              ? parsed.catalogSummary.trim().slice(0, MAX_CATALOG_LENGTH)
              : '';
          connectLiveSession(subj, catalog);
          return;
        }

        if (!session) return;

        if (parsed.type === 'audio' && typeof parsed.audio === 'string' && parsed.audio.length > 0) {
          session.sendRealtimeInput({
            audio: {
              data: parsed.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (parsed.type === 'text' && typeof parsed.text === 'string' && parsed.text.trim()) {
          session.sendRealtimeInput({
            text: parsed.text.trim().slice(0, 1000),
          });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on('close', () => {
      clearTimeout(initTimeout);
      isClosed = true;
      try {
        session?.close();
      } catch {
        // Ignore teardown errors
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Easy SSLC server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
