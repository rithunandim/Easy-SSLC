import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BrainCircuit,
  Check,
  Copy,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type { ClassLesson, Subject } from '../types';

type TutorMode = 'chat' | 'voice';
type ChatSpeedMode = 'general' | 'deep' | 'fast';
type VoiceStatus = 'disconnected' | 'connecting' | 'connected';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  modelUsed?: string;
  fromVoice?: boolean;
}

interface TranscriptEntry {
  id: string;
  speaker: 'You' | 'Vidya Voice AI';
  text: string;
}

interface StudyAssistantProps {
  subjects: Subject[];
  classes: ClassLesson[];
  initialSubjectTitle?: string;
}

const QUICK_PROMPTS = [
  'ഈ PowerPoint പ്രസന്റേഷൻ ടോപ്പിക് ലളിതമായ 3 ബുള്ളറ്റ് പോയിന്റുകളായി ചുരുക്കി തരാമോ?',
  'ഈ ആപ്പിൽ ഇപ്പോൾ ഏതൊക്കെ പാഠങ്ങളും ക്ലാസ്സുകളും ഉണ്ട്?',
  'Explain Arithmetic Sequences (സമാന്തരശ്രേണി) with a simple Class 10 example.',
  'What is Fleming’s Left-Hand Rule in SSLC Physics?',
];

function getPreferredAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function formatRecordingSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function float32ToBase64Pcm16(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm24ToAudioBuffer(
  ctx: AudioContext,
  base64: string
): AudioBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
  const channelData = audioBuffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    channelData[i] = view.getInt16(i * 2, true) / 32768;
  }
  return audioBuffer;
}

export const StudyAssistant: React.FC<StudyAssistantProps> = ({
  subjects,
  classes,
  initialSubjectTitle = 'all',
}) => {
  const [tutorMode, setTutorMode] = useState<TutorMode>('chat');
  const [subjectFocus, setSubjectFocus] = useState<string>(initialSubjectTitle);

  // --- Vidya AI Text + Voice-to-Text State ---
  const [chatSpeedMode, setChatSpeedMode] = useState<ChatSpeedMode>('general');
  const [autoAskAfterVoice, setAutoAskAfterVoice] = useState<boolean>(true);
  const [autoVoiceOver, setAutoVoiceOver] = useState<boolean>(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'model',
      text: 'നമസ്കാരം! ഞാൻ വിദ്യ AI (Vidya AI). PowerPoint പ്രസന്റേഷൻ സംശയങ്ങളോ പത്താം ക്ലാസ് SSLC സംശയങ്ങളോ മൈക്ക് ബട്ടൺ അമർത്തി സംസാരിക്കൂ — നിങ്ങളുടെ വോയിസ് ടെക്സ്റ്റിലേക്ക് മാറ്റി വ്യക്തമായ ഉത്തരം നൽകാം. (Tap Speak Doubt to convert your voice into text and get instant clarity in English or മലയാളം.)',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);

  // --- Voice-to-Text Dictation State (MediaRecorder + gemini-3.5-transcribe) ---
  const [isRecordingDoubt, setIsRecordingDoubt] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const discardRecordingRef = useRef<boolean>(false);
  const autoAskAfterVoiceRef = useRef<boolean>(true);

  // --- Live Voice State (gemini-3.8-live) ---
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('disconnected');
  const [isMuted, setIsMuted] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [voiceTextInput, setVoiceTextInput] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const isMutedRef = useRef<boolean>(false);

  const catalogSummary = useMemo(() => {
    const lines = subjects.map((subj) => {
      const subjClasses = classes.filter((c) => c.subjectId === subj.id);
      if (subjClasses.length === 0) {
        return `- ${subj.title} (${subj.malayalamTitle}): 0 published classes uploaded yet (${subj.chapterCount} syllabus chapters).`;
      }
      const titles = subjClasses
        .slice(0, 6)
        .map((c) => `Ch.${c.chapterNumber} "${c.title}"`)
        .join(', ');
      return `- ${subj.title} (${subj.malayalamTitle}): ${subjClasses.length} published classes (${titles}${subjClasses.length > 6 ? ', ...' : ''}).`;
    });
    return lines.join('\n').slice(0, 2800);
  }, [subjects, classes]);

  useEffect(() => {
    setSubjectFocus(initialSubjectTitle);
  }, [initialSubjectTitle]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    autoAskAfterVoiceRef.current = autoAskAfterVoice;
  }, [autoAskAfterVoice]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending, isTranscribing]);

  const stopTtsPlayback = () => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
    }
    setSpeakingMessageId(null);
  };

  const cleanupDictationResources = () => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (recordingStreamRef.current) {
      recordingStreamRef.current.getTracks().forEach((t) => t.stop());
      recordingStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    recordingChunksRef.current = [];
    setIsRecordingDoubt(false);
    setRecordingSeconds(0);
  };

  const stopVoiceSession = () => {
    try {
      processorRef.current?.disconnect();
      sourceNodeRef.current?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    processorRef.current = null;
    sourceNodeRef.current = null;

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }

    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    }
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }

    setVoiceStatus('disconnected');
    setIsMuted(false);
  };

  useEffect(() => {
    return () => {
      discardRecordingRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      cleanupDictationResources();
      stopVoiceSession();
      stopTtsPlayback();
    };
  }, []);

  const playVoiceOverForMessage = async (msgId: string, text: string) => {
    if (speakingMessageId === msgId) {
      stopTtsPlayback();
      return;
    }

    stopTtsPlayback();
    setLoadingTtsId(msgId);
    setChatError(null);

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });

      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };

      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Unable to play voice-over.');
      }

      const audio = new Audio(
        `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
      );
      ttsAudioRef.current = audio;
      setSpeakingMessageId(msgId);

      audio.onended = () => {
        setSpeakingMessageId(null);
        ttsAudioRef.current = null;
      };
      audio.onerror = () => {
        setSpeakingMessageId(null);
        ttsAudioRef.current = null;
      };

      await audio.play();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Voice-over failed.';
      setChatError(msg);
      setSpeakingMessageId(null);
    } finally {
      setLoadingTtsId(null);
    }
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(msgId);
      window.setTimeout(() => {
        setCopiedMessageId((prev) => (prev === msgId ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  };

  const handleSendChatMessage = async (
    overrideText?: string,
    options?: { fromVoice?: boolean }
  ) => {
    const trimmed = (overrideText ?? inputText).trim();
    if (!trimmed || isSending) return;

    stopTtsPlayback();
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      fromVoice: Boolean(options?.fromVoice),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setInputText('');
    setChatError(null);
    setIsSending(true);

    try {
      const payloadMessages = nextHistory
        .filter((m) => m.id !== 'welcome-msg')
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: payloadMessages,
          mode: chatSpeedMode,
          subjectContext: subjectFocus,
          catalogSummary,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        modelUsed?: string;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Failed to get response from Vidya AI.');
      }

      const replyId = `model-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: replyId,
          role: 'model',
          text: data.reply!,
          modelUsed: data.modelUsed,
        },
      ]);

      if (autoVoiceOver) {
        playVoiceOverForMessage(replyId, data.reply);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Vidya AI.';
      setChatError(msg);
    } finally {
      setIsSending(false);
    }
  };

  const handleStartVoiceToText = async () => {
    if (isRecordingDoubt || isTranscribing || isSending) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setChatError('Voice recording is not supported in this browser. Please type your doubt below.');
      return;
    }

    stopTtsPlayback();
    setChatError(null);
    discardRecordingRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      recordingChunksRef.current = [];

      const mimeType = getPreferredAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const shouldDiscard = discardRecordingRef.current;
        const chunks = [...recordingChunksRef.current];
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        cleanupDictationResources();

        if (shouldDiscard || chunks.length === 0) {
          return;
        }

        const audioBlob = new Blob(chunks, { type: finalMime });
        if (audioBlob.size < 400) {
          setChatError('Recording was too short. Please tap the mic and speak clearly.');
          return;
        }

        setIsTranscribing(true);
        try {
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: {
              'Content-Type': (audioBlob.type || 'audio/webm').split(';')[0],
            },
            body: audioBlob,
          });

          const data = (await res.json()) as {
            transcript?: string;
            error?: string;
          };

          if (!res.ok || !data.transcript) {
            throw new Error(data.error || 'Could not convert your voice into text.');
          }

          const cleanText = data.transcript.trim();
          if (autoAskAfterVoiceRef.current) {
            await handleSendChatMessage(cleanText, { fromVoice: true });
          } else {
            setInputText((prev) => (prev.trim() ? `${prev.trim()} ${cleanText}` : cleanText));
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Voice-to-Text conversion failed.';
          setChatError(msg);
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start(250);
      setIsRecordingDoubt(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      cleanupDictationResources();
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        setChatError('Microphone permission is required for Voice-to-Text. Please allow mic access and try again.');
      } else {
        setChatError('Could not start microphone recording. Please check your mic and try again.');
      }
    }
  };

  const handleStopAndConvertVoice = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;
    discardRecordingRef.current = false;
    mediaRecorderRef.current.stop();
  };

  const handleCancelVoiceRecording = () => {
    discardRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupDictationResources();
    }
  };

  const clearScheduledPlayback = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  };

  const appendTranscript = (speaker: 'You' | 'Vidya Voice AI', chunk: string) => {
    if (!chunk) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        return [...prev.slice(0, -1), { ...last, text: last.text + chunk }];
      }
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          speaker,
          text: chunk.trimStart(),
        },
      ];
    });
  };

  const startVoiceSession = async () => {
    stopTtsPlayback();
    setVoiceError(null);
    setTranscripts([]);
    setVoiceStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await inputCtx.resume();
      await outputCtx.resume();

      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/live?subject=${encodeURIComponent(
        subjectFocus
      )}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            subjectContext: subjectFocus,
            catalogSummary,
          })
        );

        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        sourceNodeRef.current = source;
        processorRef.current = processor;

        processor.onaudioprocess = (event) => {
          if (
            isMutedRef.current ||
            !wsRef.current ||
            wsRef.current.readyState !== WebSocket.OPEN
          ) {
            return;
          }
          const channel = event.inputBuffer.getChannelData(0);
          const base64Audio = float32ToBase64Pcm16(channel);
          wsRef.current.send(JSON.stringify({ type: 'audio', audio: base64Audio }));
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            audio?: string;
            text?: string;
            message?: string;
          };

          if (msg.type === 'ready') {
            setVoiceStatus('connected');
          } else if (msg.type === 'audio' && msg.audio && outputCtxRef.current) {
            const ctx = outputCtxRef.current;
            const audioBuffer = base64Pcm24ToAudioBuffer(ctx, msg.audio);
            const bufferSource = ctx.createBufferSource();
            bufferSource.buffer = audioBuffer;
            bufferSource.connect(ctx.destination);

            const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
            bufferSource.start(startAt);
            nextStartTimeRef.current = startAt + audioBuffer.duration;
            activeSourcesRef.current.push(bufferSource);

            bufferSource.onended = () => {
              activeSourcesRef.current = activeSourcesRef.current.filter(
                (s) => s !== bufferSource
              );
            };
          } else if (msg.type === 'interrupted') {
            clearScheduledPlayback();
          } else if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscript('You', msg.text);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            appendTranscript('Vidya Voice AI', msg.text);
          } else if (msg.type === 'error') {
            setVoiceError(msg.message || 'Voice session encountered an error.');
            stopVoiceSession();
          } else if (msg.type === 'closed') {
            stopVoiceSession();
          }
        } catch {
          // Ignore invalid JSON message
        }
      };

      ws.onerror = () => {
        setVoiceError('Could not connect to live voice server.');
        stopVoiceSession();
      };

      ws.onclose = () => {
        stopVoiceSession();
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        setVoiceError(
          'Microphone access is required for voice conversations. Please allow mic access and try again.'
        );
      } else {
        setVoiceError('Unable to start live voice conversation.');
      }
      stopVoiceSession();
    }
  };

  const handleSendVoiceTextHint = (e: React.FormEvent) => {
    e.preventDefault();
    const text = voiceTextInput.trim();
    if (!text || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'text', text }));
    appendTranscript('You', text);
    setVoiceTextInput('');
  };

  const handleResetChat = () => {
    stopTtsPlayback();
    setMessages([
      {
        id: 'welcome-msg',
        role: 'model',
        text: 'സംഭാഷണം ക്ലിയർ ചെയ്തു. നിങ്ങളുടെ PowerPoint പ്രസന്റേഷൻ സംശയങ്ങളോ SSLC സംശയങ്ങളോ മൈക്ക് അമർത്തി സംസാരിക്കാം അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യാം.',
      },
    ]);
    setChatError(null);
  };

  return (
    <div className="space-y-6">
      {/* Vidya AI Brand Banner & Controls */}
      <div className="glass-panel rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/55">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#dce6f5]/90 border border-white/80 flex items-center justify-center text-[#2c5ea8] shadow-xs shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-800">
                  Vidya AI · വിദ്യ AI
                </h2>
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-lg bg-[#dce6f5]/85 text-[#255296] border border-white/80">
                  Free Voice-to-Text Doubt Clearance
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Speak naturally like in a live presentation — Vidya AI converts voice to text and clears your doubt cleanly.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isRecordingDoubt || isTranscribing || isSending}
            onClick={() => {
              if (tutorMode !== 'chat') {
                if (voiceStatus !== 'disconnected') stopVoiceSession();
                setTutorMode('chat');
              }
              handleStartVoiceToText();
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] disabled:opacity-50 transition-colors shrink-0 cursor-pointer shadow-[0_3px_12px_-2px_rgba(44,94,168,0.35)]"
          >
            <Mic className="w-4 h-4" />
            <span>Speak Doubt · സംശയം ചോദിക്കൂ</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 glass-subsurface rounded-xl">
              <button
                type="button"
                onClick={() => {
                  if (voiceStatus !== 'disconnected') stopVoiceSession();
                  setTutorMode('chat');
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  tutorMode === 'chat'
                    ? 'glass-tab-active text-slate-800'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Voice-to-Text & Doubt Chat</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopTtsPlayback();
                  setTutorMode('voice');
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  tutorMode === 'voice'
                    ? 'glass-tab-active text-slate-800'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Live Voice Call</span>
              </button>
            </div>

            <select
              value={subjectFocus}
              onChange={(e) => setSubjectFocus(e.target.value)}
              aria-label="Select topic or subject focus"
              className="px-3.5 py-2 text-xs font-medium glass-subsurface rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
            >
              <option value="all">All Topics · Presentation & SSLC</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.title}>
                  {s.title} ({s.malayalamTitle})
                </option>
              ))}
            </select>
          </div>

          {tutorMode === 'chat' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoAskAfterVoice((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoAskAfterVoice
                    ? 'bg-[#dce6f5]/90 text-[#255296] border-white/80'
                    : 'glass-subsurface text-slate-700 hover:bg-white/60'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Auto-Ask Voice: {autoAskAfterVoice ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !autoVoiceOver;
                  setAutoVoiceOver(next);
                  if (!next) stopTtsPlayback();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoVoiceOver
                    ? 'bg-[#dce6f5]/90 text-[#255296] border-white/80'
                    : 'glass-subsurface text-slate-700 hover:bg-white/60'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Voice-Over: {autoVoiceOver ? 'On' : 'Off'}</span>
              </button>

              <div className="flex items-center gap-1 p-1 glass-subsurface rounded-xl">
                <button
                  type="button"
                  onClick={() => setChatSpeedMode('general')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    chatSpeedMode === 'general'
                      ? 'glass-tab-active text-slate-800'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => setChatSpeedMode('deep')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    chatSpeedMode === 'deep'
                      ? 'glass-tab-active text-slate-800'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BrainCircuit className="w-3.5 h-3.5 text-[#2c5ea8]" />
                  <span>Deep</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChatSpeedMode('fast')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    chatSpeedMode === 'fast'
                      ? 'glass-tab-active text-slate-800'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 text-amber-700" />
                  <span>Fast</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleResetChat}
                title="Reset conversation"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 glass-subsurface rounded-xl hover:bg-white/60 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MODE 1: VOICE-TO-TEXT + CLEAR TEXT DOUBT CLEARANCE */}
      {tutorMode === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 glass-panel rounded-2xl flex flex-col h-[580px]">
            <div className="px-5 py-3.5 border-b border-white/55 flex items-center justify-between text-xs text-slate-600">
              <span>
                Vidya AI ·{' '}
                {subjectFocus === 'all' ? 'Presentation & All SSLC Topics' : subjectFocus}
              </span>
              <span className="font-mono-num">
                Voice: gemini-3.5-transcribe ·{' '}
                {chatSpeedMode === 'fast'
                  ? 'gemini-3.1-flash-lite'
                  : chatSpeedMode === 'deep'
                  ? 'gemini-4-hydrogen (Deep)'
                  : 'gemini-4-hydrogen'}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.map((msg) => {
                const isSpeaking = speakingMessageId === msg.id;
                const isLoadingTts = loadingTtsId === msg.id;
                const isCopied = copiedMessageId === msg.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-[#2c5ea8] text-slate-50 shadow-sm'
                          : 'glass-subsurface text-slate-800'
                      }`}
                    >
                      {msg.role === 'user' && msg.fromVoice && (
                        <div className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-100">
                          <Mic className="w-3 h-3" />
                          <span>Voice-to-Text</span>
                        </div>
                      )}
                      <div>{msg.text}</div>
                      {msg.role === 'model' && (
                        <div className="mt-2.5 pt-2 border-t border-white/55 flex items-center justify-between gap-3">
                          <span className="text-[11px] font-mono-num text-slate-600">
                            {msg.modelUsed ? `Vidya AI · ${msg.modelUsed}` : 'Vidya AI (വിദ്യ AI)'}
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  <span className="text-emerald-700">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isLoadingTts}
                              onClick={() => playVoiceOverForMessage(msg.id, msg.text)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#255296] hover:text-[#1d4077] disabled:opacity-50 cursor-pointer"
                            >
                              {isSpeaking ? (
                                <>
                                  <Square className="w-3 h-3 fill-current" />
                                  <span>Stop Audio</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5" />
                                  <span>
                                    {isLoadingTts ? 'Loading Audio...' : 'Read Aloud'}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {isTranscribing && (
                <div className="flex justify-end">
                  <div className="bg-[#dce6f5]/90 border border-white/80 rounded-2xl px-4 py-3 text-sm text-[#255296] inline-flex items-center gap-2">
                    <Mic className="w-4 h-4 animate-pulse" />
                    <span>Converting your voice to text...</span>
                  </div>
                </div>
              )}

              {isSending && (
                <div className="flex justify-start">
                  <div className="glass-subsurface rounded-2xl px-4 py-3 text-sm text-slate-600">
                    Vidya AI is preparing a clear answer...
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {chatError && (
              <div className="mx-5 mb-3 px-3.5 py-2 text-xs text-red-800 bg-red-100/80 border border-red-200/80 rounded-xl">
                {chatError}
              </div>
            )}

            {/* Live Recording Strip when Mic is Active */}
            {isRecordingDoubt && (
              <div className="mx-4 mb-2 px-4 py-3 bg-[#dce6f5]/90 border border-white/80 rounded-xl flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm font-medium text-[#1d4077]">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0" />
                  <span>Listening... സംസാരിക്കൂ</span>
                  <span className="font-mono-num text-xs bg-white/70 px-2 py-0.5 rounded-md">
                    {formatRecordingSeconds(recordingSeconds)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancelVoiceRecording}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white/75 rounded-lg hover:bg-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStopAndConvertVoice}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#2c5ea8] rounded-lg hover:bg-[#234d8c] cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Convert to Text</span>
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChatMessage();
              }}
              className="p-4 border-t border-white/55 flex items-center gap-2.5"
            >
              <button
                type="button"
                disabled={isTranscribing || isSending}
                onClick={isRecordingDoubt ? handleStopAndConvertVoice : handleStartVoiceToText}
                title={isRecordingDoubt ? 'Stop and convert voice to text' : 'Speak doubt (Voice-to-Text)'}
                aria-label={isRecordingDoubt ? 'Stop and convert voice to text' : 'Speak doubt'}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                  isRecordingDoubt
                    ? 'bg-red-700 text-white hover:bg-red-800'
                    : 'bg-[#dce6f5]/90 text-[#255296] border border-white/80 hover:bg-[#dce6f5]'
                }`}
              >
                {isRecordingDoubt ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Done</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span className="hidden sm:inline">Speak</span>
                  </>
                )}
              </button>

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Speak via mic or type any PowerPoint / SSLC doubt in English or മലയാളം..."
                maxLength={3500}
                className="flex-1 px-4 py-2.5 text-sm glass-subsurface rounded-xl text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
              />
              <button
                type="submit"
                disabled={isSending || isTranscribing || !inputText.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Ask</span>
              </button>
            </form>
          </div>

          <aside className="lg:col-span-4 glass-panel rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                How Voice-to-Text Works
              </h3>
              <ol className="text-xs text-slate-600 mt-1.5 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Tap <strong>Speak</strong> and ask your doubt naturally in Malayalam or English.</li>
                <li>Tap <strong>Convert to Text</strong> — Vidya AI converts your speech into clean text.</li>
                <li>Get a crisp explanation you can read or copy straight into your PowerPoint slides.</li>
              </ol>
            </div>

            <div className="pt-3 border-t border-white/55 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">Quick Doubt Prompts</p>
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isSending || isTranscribing}
                  onClick={() => handleSendChatMessage(prompt)}
                  className="w-full text-left p-3 text-xs text-slate-700 glass-subsurface rounded-xl hover:bg-white/60 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-white/55">
              <button
                type="button"
                onClick={() => {
                  stopTtsPlayback();
                  setTutorMode('voice');
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#255296] bg-[#dce6f5]/85 border border-white/80 rounded-xl hover:bg-[#dce6f5] transition-colors cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Switch to Live Voice Call</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MODE 2: REAL-TIME VOICE AI (gemini-3.8-live) */}
      {tutorMode === 'voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-6">
            <div>
              <p className="text-xs font-medium text-slate-600">
                Vidya Live Voice · gemini-3.8-live
              </p>
              <h3 className="text-xl font-bold text-slate-800 mt-1">
                Live Spoken Doubt Clearance
              </h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Ask in Malayalam or English — clear presentation or Class 10 SSLC doubts with real-time spoken responses and live transcript.
              </p>
            </div>

            <div className="glass-subsurface rounded-2xl p-5 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#dce6f5]/85 border border-white/80 flex items-center justify-center text-[#2c5ea8]">
                {voiceStatus === 'connected' ? (
                  isMuted ? (
                    <MicOff className="w-7 h-7 text-amber-700" />
                  ) : (
                    <Mic className="w-7 h-7 text-[#2c5ea8]" />
                  )
                ) : (
                  <Volume2 className="w-7 h-7 text-slate-600" />
                )}
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-800">
                  {voiceStatus === 'disconnected' && 'Ready to Start Vidya Voice'}
                  {voiceStatus === 'connecting' && 'Connecting to Vidya Voice...'}
                  {voiceStatus === 'connected' &&
                    (isMuted
                      ? 'Microphone Muted (Listening Paused)'
                      : 'Vidya AI Listening — Speak Anytime')}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  Focus: {subjectFocus === 'all' ? 'Presentation & All SSLC Topics' : subjectFocus}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {voiceStatus === 'disconnected' ? (
                  <button
                    type="button"
                    onClick={startVoiceSession}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] transition-colors cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Start Live Voice Call</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsMuted((prev) => !prev)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 glass-panel rounded-xl hover:bg-white/65 transition-colors cursor-pointer"
                    >
                      {isMuted ? (
                        <>
                          <Mic className="w-4 h-4 text-[#2c5ea8]" />
                          <span>Unmute Mic</span>
                        </>
                      ) : (
                        <>
                          <MicOff className="w-4 h-4 text-amber-700" />
                          <span>Mute Mic</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={stopVoiceSession}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-red-700 rounded-xl hover:bg-red-800 transition-colors cursor-pointer"
                    >
                      <PhoneOff className="w-4 h-4" />
                      <span>End Call</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {voiceError && (
              <div className="text-xs text-red-800 bg-red-100/80 border border-red-200/80 rounded-xl px-4 py-3">
                {voiceError}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 glass-panel rounded-2xl flex flex-col h-[480px]">
            <div className="px-5 py-3.5 border-b border-white/55 flex items-center justify-between text-xs text-slate-600">
              <span>Live Voice Transcript</span>
              <span className="font-mono-num">16kHz In / 24kHz Out</span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {transcripts.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-sm text-slate-600 px-6">
                  Start the voice call and ask anything — for example, &quot;ഈ PowerPoint ടോപ്പിക് ചുരുക്കി പറയാമോ?&quot; or &quot;ഏതെങ്കിലും പാഠങ്ങൾ ഉണ്ടോ?&quot;.
                </div>
              ) : (
                transcripts.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      entry.speaker === 'You'
                        ? 'bg-[#dce6f5]/85 border border-white/75 text-slate-800 ml-8'
                        : 'glass-subsurface text-slate-800 mr-8'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-600 mb-1">
                      {entry.speaker}
                    </p>
                    <p className="whitespace-pre-wrap">{entry.text}</p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSendVoiceTextHint}
              className="p-4 border-t border-white/55 flex items-center gap-3"
            >
              <input
                type="text"
                disabled={voiceStatus !== 'connected'}
                value={voiceTextInput}
                onChange={(e) => setVoiceTextInput(e.target.value)}
                placeholder={
                  voiceStatus === 'connected'
                    ? 'Or type a prompt into the live voice session...'
                    : 'Start voice call to send live messages'
                }
                className="flex-1 px-4 py-2 text-sm glass-subsurface rounded-xl text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={voiceStatus !== 'connected' || !voiceTextInput.trim()}
                className="px-4 py-2 text-sm font-semibold text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] disabled:opacity-50 cursor-pointer"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
