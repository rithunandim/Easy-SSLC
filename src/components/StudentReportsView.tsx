import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  MessageSquareWarning,
  Send,
} from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  FIELD_LIMITS,
  type StudentReport,
  type StudentReportType,
  type Subject,
} from '../types';

interface StudentReportsViewProps {
  userId: string;
  userEmail: string;
  userName: string;
  subjects: Subject[];
  reports: StudentReport[];
}

export const REPORT_TYPE_LABELS: Record<StudentReportType, string> = {
  video_error: 'Video Playback Error',
  audio_issue: 'Audio / Sound Issue',
  notes_error: 'Study Notes / PDF Error',
  app_bug: 'App / Page Error',
  complaint: 'General Complaint',
};

export const StudentReportsView: React.FC<StudentReportsViewProps> = ({
  userId,
  userEmail,
  userName,
  subjects,
  reports,
}) => {
  const [reportType, setReportType] = useState<StudentReportType>('video_error');
  const [subjectTitle, setSubjectTitle] = useState<string>('General / App Wide');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const sortedReports = useMemo(
    () =>
      [...reports].sort(
        (a, b) =>
          (b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER) -
          (a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER)
      ),
    [reports]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    const cleanEmail = userEmail.trim().toLowerCase();
    const cleanName = (userName.trim() || cleanEmail.split('@')[0] || 'SSLC Student').slice(
      0,
      FIELD_LIMITS.studentName.max
    );

    if (
      cleanTitle.length < FIELD_LIMITS.reportTitle.min ||
      cleanTitle.length > FIELD_LIMITS.reportTitle.max
    ) {
      setErrorMsg(
        `Please enter a short summary (${FIELD_LIMITS.reportTitle.min}–${FIELD_LIMITS.reportTitle.max} characters).`
      );
      return;
    }

    if (
      cleanDesc.length < FIELD_LIMITS.reportDescription.min ||
      cleanDesc.length > FIELD_LIMITS.reportDescription.max
    ) {
      setErrorMsg(
        `Please describe the complaint or error in detail (${FIELD_LIMITS.reportDescription.min}–${FIELD_LIMITS.reportDescription.max} characters).`
      );
      return;
    }

    if (!cleanEmail) {
      setErrorMsg('Verified student email is required to submit a report.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'studentReports'), {
        uid: userId,
        studentEmail: cleanEmail,
        studentName: cleanName,
        reportType,
        subjectTitle: subjectTitle.slice(0, 100),
        title: cleanTitle,
        description: cleanDesc,
        status: 'open',
        adminNote: '',
        resolvedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setTitle('');
      setDescription('');
      setSuccessMsg(
        'Your complaint / error report has been sent directly to the Admin Complaints & Errors section.'
      );
    } catch (error) {
      setErrorMsg('Could not submit report. Please try again.');
      handleFirestoreError(error, OperationType.CREATE, 'studentReports');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatDate = (ts?: StudentReport['createdAt']) => {
    if (!ts || typeof ts.toDate !== 'function') return 'Just now';
    return ts.toDate().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Submit Complaint / Error Form */}
      <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100/85 border border-amber-200/80 text-amber-800 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#255296]">
              Paid Student Support · പരാതികളും എററുകളും
            </p>
            <h2 className="text-lg font-bold text-slate-800 mt-0.5">
              Report Complaint or Error
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Facing a video playback error, audio issue, broken notes link, or any class complaint? Submit it here — it goes directly to the Admin&apos;s dedicated Complaints &amp; Errors desk.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-red-100/80 border border-red-200/80 text-red-800 text-xs rounded-xl px-3.5 py-2.5">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="bg-emerald-100/80 border border-emerald-200/80 text-emerald-900 text-xs rounded-xl px-3.5 py-2.5">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Report Type
              </label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as StudentReportType)}
                className="w-full px-3 py-2 text-xs font-medium glass-subsurface rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
              >
                <option value="video_error">Video Playback Error</option>
                <option value="audio_issue">Audio / Sound Issue</option>
                <option value="notes_error">Study Notes / PDF Error</option>
                <option value="app_bug">App / Page Error</option>
                <option value="complaint">General Complaint</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Subject / Section
              </label>
              <select
                value={subjectTitle}
                onChange={(e) => setSubjectTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium glass-subsurface rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
              >
                <option value="General / App Wide">General / App Wide</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.title}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Short Title (e.g., Ch 2 Video not loading)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={FIELD_LIMITS.reportTitle.max}
              placeholder="Briefly name the complaint or error..."
              className="w-full px-3.5 py-2.5 text-sm glass-subsurface rounded-xl text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Detailed Description
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={FIELD_LIMITS.reportDescription.max}
              placeholder="Explain what happened, which chapter or device you were using, or any error message shown..."
              className="w-full px-3.5 py-2.5 text-sm glass-subsurface rounded-xl text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{isSubmitting ? 'Submitting Report...' : 'Submit Complaint / Error'}</span>
          </button>
        </form>
      </div>

      {/* Right: Student's Submitted Complaints & Error History */}
      <div className="lg:col-span-7 glass-panel rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/55 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-800">
              My Complaints &amp; Error Reports ({sortedReports.length})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Track admin review status and fixes for your reported issues.
            </p>
          </div>
        </div>

        {sortedReports.length === 0 ? (
          <div className="p-10 text-center">
            <FileWarning className="w-9 h-9 text-slate-400 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-slate-700">
              No complaints or errors reported yet
            </p>
            <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
              Whenever you run into a technical error or class complaint, submit it on the left and track the Admin&apos;s fix here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/45 max-h-[560px] overflow-y-auto">
            {sortedReports.map((rep) => (
              <div key={rep.id} className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#255296]">
                        {REPORT_TYPE_LABELS[rep.reportType] || rep.reportType}
                      </span>
                      {rep.subjectTitle && (
                        <span className="text-xs text-slate-500">
                          · {rep.subjectTitle}
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-slate-800 mt-1">
                      {rep.title}
                    </h4>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border shrink-0 ${
                      rep.status === 'resolved'
                        ? 'bg-emerald-100/80 text-emerald-800 border-emerald-200/80'
                        : rep.status === 'in_review'
                        ? 'bg-blue-100/80 text-[#255296] border-blue-200/80'
                        : 'bg-amber-100/80 text-amber-800 border-amber-200/80'
                    }`}
                  >
                    {rep.status === 'resolved' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : rep.status === 'in_review' ? (
                      <Clock className="w-3 h-3" />
                    ) : (
                      <MessageSquareWarning className="w-3 h-3" />
                    )}
                    <span>
                      {rep.status === 'resolved'
                        ? 'Resolved'
                        : rep.status === 'in_review'
                        ? 'In Review'
                        : 'Open'}
                    </span>
                  </span>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {rep.description}
                </p>

                {rep.adminNote && (
                  <div className="glass-subsurface rounded-xl px-3.5 py-2.5 text-xs text-slate-800">
                    <p className="font-semibold text-[#255296] mb-0.5">
                      Admin Response
                    </p>
                    <p className="whitespace-pre-wrap">{rep.adminNote}</p>
                  </div>
                )}

                <p className="text-[11px] text-slate-500">
                  Submitted {formatDate(rep.createdAt)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
