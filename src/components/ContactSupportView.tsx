import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  FIELD_LIMITS,
  type ContactSettings,
  type SupportCategory,
  type SupportMessage,
  type SupportThread,
} from '../types';

interface ContactSupportViewProps {
  mode: 'gate' | 'student';
  userId: string;
  userEmail: string;
  userName: string;
  enrollmentStatus?: 'not_found' | 'revoked' | 'suspended' | 'active';
  contactSettings: ContactSettings | null;
  supportThread: SupportThread | null;
  onSwitchAccount?: () => void;
  onSignOut?: () => void;
}

const CATEGORY_OPTIONS: { value: SupportCategory; label: string }[] = [
  { value: 'access_request', label: 'Gmail Activation Request' },
  { value: 'general', label: 'General Contact Inquiry' },
];

export const ContactSupportView: React.FC<ContactSupportViewProps> = ({
  mode,
  userId,
  userEmail,
  userName,
  enrollmentStatus = 'not_found',
  contactSettings,
  supportThread,
  onSwitchAccount,
  onSignOut,
}) => {
  const normalizedEmail = userEmail.trim().toLowerCase();
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [category, setCategory] = useState<SupportCategory>(
    mode === 'gate' ? 'access_request' : 'general'
  );
  const [messageInput, setMessageInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!userId || !supportThread) {
      setMessages([]);
      return;
    }

    const q = query(
      collection(db, 'supportThreads', userId, 'messages'),
      where('threadUid', '==', userId)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as Omit<SupportMessage, 'id'>),
            id: d.id,
          }))
          .sort(
            (a, b) =>
              (a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER) -
              (b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER)
          );
        setMessages(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `supportThreads/${userId}/messages`)
    );

    return () => unsub();
  }, [userId, Boolean(supportThread)]);

  // Mark unread admin replies as read when viewing chat
  useEffect(() => {
    if (supportThread?.unreadByUser && userId) {
      updateDoc(doc(db, 'supportThreads', userId), {
        unreadByUser: false,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [supportThread?.unreadByUser, userId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const cleanPhone = (contactSettings?.contactPhone || '').trim();
  const cleanWhatsapp = (contactSettings?.whatsappNumber || '').trim();
  const cleanEmail = (contactSettings?.supportEmail || '').trim();
  const hasAnyDirectContact = Boolean(cleanPhone || cleanWhatsapp || cleanEmail);

  const whatsappUrl = useMemo(() => {
    const digits = cleanWhatsapp.replace(/[^0-9]/g, '');
    if (!digits) return '';
    const msg = encodeURIComponent(
      `Hello Easy SSLC Admin, please verify my Gmail ID (${normalizedEmail}) for Class 10 access.`
    );
    return `https://wa.me/${digits}?text=${msg}`;
  }, [cleanWhatsapp, normalizedEmail]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(normalizedEmail);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const sendMessageText = async (rawText: string, chosenCategory: SupportCategory) => {
    const trimmed = rawText.trim().slice(0, FIELD_LIMITS.supportMessageText.max);
    if (!trimmed || !normalizedEmail) return;

    setIsSending(true);
    setSendError(null);
    const safeName = (userName || normalizedEmail.split('@')[0] || 'Student').slice(
      0,
      FIELD_LIMITS.displayName.max
    );
    const snippet = trimmed.slice(0, FIELD_LIMITS.supportLastMessage.max);

    try {
      const threadRef = doc(db, 'supportThreads', userId);
      if (!supportThread) {
        await setDoc(threadRef, {
          uid: userId,
          userEmail: normalizedEmail,
          userName: safeName,
          category: chosenCategory,
          status: 'open',
          lastMessage: snippet,
          lastSenderRole: 'user',
          unreadByAdmin: true,
          unreadByUser: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(threadRef, {
          userName: safeName,
          category: chosenCategory,
          status: 'open',
          lastMessage: snippet,
          lastSenderRole: 'user',
          unreadByAdmin: true,
          unreadByUser: false,
          updatedAt: serverTimestamp(),
        });
      }

      await addDoc(collection(db, 'supportThreads', userId, 'messages'), {
        threadUid: userId,
        senderUid: userId,
        senderRole: 'user',
        senderName: safeName,
        text: trimmed,
        createdAt: serverTimestamp(),
      });

      setMessageInput('');
    } catch (error) {
      setSendError('Could not send your message. Please try again.');
      handleFirestoreError(error, OperationType.WRITE, `supportThreads/${userId}`);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessageText(messageInput, category);
  };

  const handleQuickActivationRequest = async () => {
    setCategory('access_request');
    await sendMessageText(
      `Hello Admin, I signed in with Gmail (${normalizedEmail}). Please activate my Easy SSLC Class 10 access.`,
      'access_request'
    );
  };

  const formatTimestamp = (ts?: SupportMessage['createdAt']) => {
    if (!ts || typeof ts.toDate !== 'function') return 'Sending...';
    return ts.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className={mode === 'gate' ? 'max-w-[1100px] mx-auto px-4 sm:px-6 py-10' : 'space-y-6'}>
      {mode === 'gate' && (
        <div className="glass-panel rounded-2xl p-6 sm:p-8 mb-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                  enrollmentStatus === 'suspended' || enrollmentStatus === 'revoked'
                    ? 'bg-red-100/80 border-red-200/80 text-red-700'
                    : 'bg-amber-100/80 border-amber-200/80 text-amber-800'
                }`}
              >
                {enrollmentStatus === 'suspended' || enrollmentStatus === 'revoked' ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <Lock className="w-5 h-5" />
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-600">
                  Easy SSLC · Enrollment Check
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-800 mt-0.5">
                  {enrollmentStatus === 'suspended'
                    ? 'Student Account Suspended'
                    : enrollmentStatus === 'revoked'
                    ? 'Class Access Paused for This Gmail'
                    : 'Classroom Access Requires Gmail Verification'}
                </h1>
                <p className="text-sm text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
                  {enrollmentStatus === 'suspended' || enrollmentStatus === 'revoked'
                    ? 'Your access to Easy SSLC classes has been paused by the administrator. Use Contact Us below if you need help restoring access.'
                    : 'Only Gmail accounts approved by the Easy SSLC administrator can open Class 10 lessons (one active device at a time). Share your Gmail ID via WhatsApp or Contact Us below to unlock access.'}
                </p>
                <p className="text-xs text-slate-600 mt-1.5">
                  ഈസി എസ്എസ്എൽസി അഡ്മിൻ നിങ്ങളുടെ ജിമെയിൽ ഐഡി ആഡ് ചെയ്താൽ ഉടൻ (ഒരേസമയം ഒരു ഡിവൈസിൽ) ക്ലാസുകൾ ലഭ്യമാകും.
                </p>
              </div>
            </div>

            <div className="glass-subsurface rounded-2xl p-4 shrink-0 min-w-[260px]">
              <p className="text-xs font-medium text-slate-600">Signed-in Gmail ID</p>
              <div className="flex items-center justify-between gap-2 mt-1">
                <p className="text-sm font-semibold text-slate-800 truncate">{normalizedEmail}</p>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  title="Copy Gmail ID"
                  className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-white/60 cursor-pointer shrink-0"
                >
                  {copiedEmail ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <div className="flex items-center gap-2 mt-3">
                {onSwitchAccount && (
                  <button
                    type="button"
                    onClick={onSwitchAccount}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 glass-panel rounded-xl hover:bg-white/65 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Switch Gmail</span>
                  </button>
                )}
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 glass-panel rounded-xl hover:bg-white/65 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contact Us + Live Chat Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Direct Contact Details */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-5">
          <div>
            <p className="text-xs font-semibold text-[#255296]">Contact Us</p>
            <h2 className="text-lg font-bold text-slate-800 mt-0.5">
              Reach Easy SSLC Coordinator
            </h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              {(contactSettings?.contactMessage || '').trim() ||
                'Share your Gmail ID with our coordinator to activate your Class 10 SSLC batch, or report any issue with classes.'}
            </p>
          </div>

          {hasAnyDirectContact ? (
            <div className="space-y-3">
              {cleanPhone && (
                <a
                  href={`tel:${cleanPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-3 p-3.5 rounded-xl glass-subsurface hover:bg-white/60 transition-colors"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#dce6f5]/85 text-[#255296] border border-white/80 flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-600">Phone Call</p>
                    <p className="text-sm font-semibold text-slate-800 font-mono-num">
                      {cleanPhone}
                    </p>
                  </div>
                </a>
              )}

              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-3.5 rounded-xl border border-emerald-200/80 bg-emerald-100/55 hover:bg-emerald-100/80 transition-colors"
                >
                  <div className="w-9 h-9 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-emerald-900">WhatsApp Coordinator</p>
                    <p className="text-sm font-semibold text-slate-800 font-mono-num">
                      {cleanWhatsapp}
                    </p>
                  </div>
                </a>
              )}

              {cleanEmail && (
                <a
                  href={`mailto:${cleanEmail}`}
                  className="flex items-center gap-3 p-3.5 rounded-xl glass-subsurface hover:bg-white/60 transition-colors"
                >
                  <div className="w-9 h-9 rounded-lg bg-slate-300/60 text-slate-700 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-600">Support Email</p>
                    <p className="text-sm font-semibold text-slate-800 truncate">{cleanEmail}</p>
                  </div>
                </a>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-xl glass-subsurface text-xs text-slate-600 leading-relaxed">
              Phone and WhatsApp numbers have not been published yet. Please use the live Contact Us chat box here to message the administrator directly.
            </div>
          )}

          {mode === 'gate' && enrollmentStatus === 'not_found' && (
            <div className="pt-2 border-t border-white/55">
              <button
                type="button"
                disabled={isSending}
                onClick={handleQuickActivationRequest}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send My Gmail for Activation</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: Real-time Support & Report Chat */}
        <div className="lg:col-span-7 glass-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-white/55 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MessageSquare className="w-4 h-4 text-[#2c5ea8] shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  Contact Us Live Chat
                </h3>
                <p className="text-xs text-slate-600">
                  Direct inquiry to Easy SSLC Coordinator ({supportThread?.status === 'resolved' ? 'Resolved' : 'Open'})
                </p>
              </div>
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportCategory)}
              aria-label="Message topic"
              className="px-3 py-1.5 text-xs glass-subsurface rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="p-5 h-[360px] overflow-y-auto bg-slate-200/25 space-y-3">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6">
                <MessageSquare className="w-8 h-8 text-slate-400 mb-2" />
                <p className="text-sm font-medium text-slate-700">
                  Start a conversation with Easy SSLC Admin
                </p>
                <p className="text-xs text-slate-600 mt-1 max-w-sm">
                  Send your Gmail ID for batch activation, or report any question about a video class.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMine = msg.senderRole === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        isMine
                          ? 'bg-[#2c5ea8] text-slate-50 shadow-sm'
                          : 'glass-panel text-slate-800'
                      }`}
                    >
                      {!isMine && (
                        <p className="text-[11px] font-semibold text-[#255296] mb-0.5">
                          Easy SSLC Admin
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-1 px-1">
                      {formatTimestamp(msg.createdAt)}
                    </span>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {sendError && (
            <div className="px-5 py-2 bg-red-100/80 border-t border-red-200/80 text-xs text-red-800">
              {sendError}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-white/55 flex items-center gap-2.5"
          >
            <input
              ref={chatInputRef}
              type="text"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              maxLength={FIELD_LIMITS.supportMessageText.max}
              placeholder={
                mode === 'gate'
                  ? 'Write a message or request Gmail activation...'
                  : 'Message the Easy SSLC coordinator...'
              }
              className="flex-1 px-3.5 py-2.5 text-sm glass-subsurface rounded-xl text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
            />
            <button
              type="submit"
              disabled={isSending || !messageInput.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{isSending ? 'Sending...' : 'Send'}</span>
            </button>
          </form>
        </div>
      </div>

    </div>
  );
};
