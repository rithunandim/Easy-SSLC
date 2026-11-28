import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FileWarning,
  Link2,
  MailCheck,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  Shield,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  EMAIL_PATTERN,
  FIELD_LIMITS,
  ID_PATTERN,
  type AdminRecord,
  type ClassLesson,
  type ContactSettings,
  type DeviceSession,
  type EnrolledEmail,
  type LessonStatus,
  type StudentReport,
  type StudentReportStatus,
  type StudentReportType,
  type Subject,
  type SubjectCategory,
  type SupportMessage,
  type SupportThread,
  type UserProfile,
} from '../types';
import {
  DEFAULT_SSLC_SUBJECTS,
  SSLC_SUBJECT_CHAPTERS,
  parseVideoUrl,
} from '../data/sslcSubjects';
import { VideoPlayer } from './VideoPlayer';
import { EasySSLCBrandLogo } from './SubjectVisual';
import { StudyAssistant } from './StudyAssistant';
import { REPORT_TYPE_LABELS } from './StudentReportsView';

export type AdminTab =
  | 'classes'
  | 'add-class'
  | 'subjects'
  | 'students'
  | 'reports'
  | 'support'
  | 'tutor';

interface AdminDashboardProps {
  currentUserId: string;
  currentUserEmail: string;
  subjects: Subject[];
  classes: ClassLesson[];
  users: UserProfile[];
  admins: AdminRecord[];
  enrollments: EnrolledEmail[];
  deviceSessions: DeviceSession[];
  contactSettings: ContactSettings | null;
  supportThreads: SupportThread[];
  studentReports: StudentReport[];
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  onSwitchToStudentPreview: () => void;
}

interface ClassFormState {
  subjectId: string;
  chapterNumber: number;
  chapterTitle: string;
  title: string;
  description: string;
  videoUrl: string;
  notesUrl: string;
  duration: string;
  instructor: string;
  lessonOrder: number;
  isFreePreview: boolean;
  status: LessonStatus;
}

const EMPTY_CLASS_FORM: ClassFormState = {
  subjectId: '',
  chapterNumber: 1,
  chapterTitle: '',
  title: '',
  description: '',
  videoUrl: '',
  notesUrl: '',
  duration: '25:00',
  instructor: '',
  lessonOrder: 1,
  isFreePreview: false,
  status: 'published',
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUserId,
  currentUserEmail,
  subjects,
  classes,
  users,
  admins,
  enrollments,
  deviceSessions,
  contactSettings,
  supportThreads,
  studentReports,
  activeTab,
  onTabChange,
  onSwitchToStudentPreview,
}) => {
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [classSearch, setClassSearch] = useState('');
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classForm, setClassForm] = useState<ClassFormState>(EMPTY_CLASS_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewLesson, setPreviewLesson] = useState<ClassLesson | null>(null);
  const [videoInputMode, setVideoInputMode] = useState<'upload' | 'url'>('upload');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadedFileMeta, setUploadedFileMeta] = useState<{
    name: string;
    sizeLabel: string;
  } | null>(null);
  const uploadXhrRef = useRef<XMLHttpRequest | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Subject management states
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subjectForm, setSubjectForm] = useState({
    id: '',
    title: '',
    malayalamTitle: '',
    category: 'Science' as SubjectCategory,
    description: '',
    chapterCount: 8,
    sortOrder: 9,
    priceLabel: 'Batch Included',
    isActive: true,
  });
  const [showAddSubjectForm, setShowAddSubjectForm] = useState(false);
  const [isSeedingSubjects, setIsSeedingSubjects] = useState(false);

  // Enrollment allowlist states
  const [enrollEmailInput, setEnrollEmailInput] = useState('');
  const [enrollNameInput, setEnrollNameInput] = useState('');
  const [enrollNoteInput, setEnrollNoteInput] = useState('');
  const [enrollSearch, setEnrollSearch] = useState('');
  const [isSavingEnrollment, setIsSavingEnrollment] = useState(false);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(null);

  // Contact settings states
  const [contactPhoneInput, setContactPhoneInput] = useState('');
  const [whatsappInput, setWhatsappInput] = useState('');
  const [supportEmailInput, setSupportEmailInput] = useState('');
  const [contactMsgInput, setContactMsgInput] = useState('');
  const [isSavingContact, setIsSavingContact] = useState(false);

  // Support chat inbox states
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<SupportMessage[]>([]);
  const [replyInput, setReplyInput] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Paid student complaints & error reports states
  const [reportFilterStatus, setReportFilterStatus] = useState<'all' | StudentReportStatus>('all');
  const [reportFilterType, setReportFilterType] = useState<'all' | StudentReportType>('all');
  const [reportSearch, setReportSearch] = useState('');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [reportStatusDraft, setReportStatusDraft] = useState<StudentReportStatus>('open');
  const [reportAdminNoteDraft, setReportAdminNoteDraft] = useState('');
  const [isUpdatingReport, setIsUpdatingReport] = useState(false);
  const [confirmDeleteReportId, setConfirmDeleteReportId] = useState<string | null>(null);

  useEffect(() => {
    setContactPhoneInput(contactSettings?.contactPhone || '');
    setWhatsappInput(contactSettings?.whatsappNumber || '');
    setSupportEmailInput(contactSettings?.supportEmail || '');
    setContactMsgInput(contactSettings?.contactMessage || '');
  }, [contactSettings]);

  const sortedThreads = useMemo(
    () =>
      [...supportThreads].sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      }),
    [supportThreads]
  );

  const activeThreadId =
    selectedThreadId && sortedThreads.some((t) => t.uid === selectedThreadId)
      ? selectedThreadId
      : sortedThreads[0]?.uid || null;

  const activeThread = sortedThreads.find((t) => t.uid === activeThreadId) || null;

  const unreadThreadsCount = useMemo(
    () => supportThreads.filter((t) => t.unreadByAdmin).length,
    [supportThreads]
  );

  const sortedStudentReports = useMemo(
    () =>
      [...studentReports].sort(
        (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
      ),
    [studentReports]
  );

  const openReportsCount = useMemo(
    () => studentReports.filter((r) => r.status !== 'resolved').length,
    [studentReports]
  );

  const filteredStudentReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return sortedStudentReports.filter((r) => {
      const matchStatus = reportFilterStatus === 'all' || r.status === reportFilterStatus;
      const matchType = reportFilterType === 'all' || r.reportType === reportFilterType;
      const matchQ =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.studentName.toLowerCase().includes(q) ||
        r.studentEmail.toLowerCase().includes(q) ||
        r.subjectTitle.toLowerCase().includes(q);
      return matchStatus && matchType && matchQ;
    });
  }, [sortedStudentReports, reportFilterStatus, reportFilterType, reportSearch]);

  const activeReport =
    (selectedReportId &&
      filteredStudentReports.find((r) => r.id === selectedReportId)) ||
    filteredStudentReports[0] ||
    null;

  useEffect(() => {
    if (activeReport) {
      setReportStatusDraft(activeReport.status);
      setReportAdminNoteDraft(activeReport.adminNote || '');
    } else {
      setReportStatusDraft('open');
      setReportAdminNoteDraft('');
    }
    setConfirmDeleteReportId(null);
  }, [activeReport?.id, activeReport?.status, activeReport?.adminNote]);

  useEffect(() => {
    if (activeTab !== 'support' || !activeThreadId) {
      setThreadMessages([]);
      return;
    }

    const q = query(
      collection(db, 'supportThreads', activeThreadId, 'messages'),
      where('threadUid', '==', activeThreadId)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const sorted = snap.docs
          .map((d) => ({
            ...(d.data() as Omit<SupportMessage, 'id'>),
            id: d.id,
          }))
          .sort(
            (a, b) =>
              (a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER) -
              (b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER)
          );
        setThreadMessages(sorted);
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, `supportThreads/${activeThreadId}/messages`)
    );

    return () => unsub();
  }, [activeTab, activeThreadId]);

  useEffect(() => {
    if (activeTab === 'support' && activeThread?.unreadByAdmin) {
      updateDoc(doc(db, 'supportThreads', activeThread.uid), {
        unreadByAdmin: false,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [activeTab, activeThread?.uid, activeThread?.unreadByAdmin]);

  useEffect(() => {
    if (activeTab === 'support') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeTab, threadMessages.length]);

  const enrolledEmailSet = useMemo(() => {
    const map = new Map<string, EnrolledEmail>();
    enrollments.forEach((e) => map.set(e.email.toLowerCase(), e));
    return map;
  }, [enrollments]);

  const filteredEnrollments = useMemo(() => {
    const q = enrollSearch.trim().toLowerCase();
    const sorted = [...enrollments].sort((a, b) => a.email.localeCompare(b.email));
    if (!q) return sorted;
    return sorted.filter(
      (e) =>
        e.email.toLowerCase().includes(q) ||
        e.studentName.toLowerCase().includes(q) ||
        e.note.toLowerCase().includes(q)
    );
  }, [enrollments, enrollSearch]);

  const sessionByEmail = useMemo(() => {
    const map = new Map<string, DeviceSession>();
    deviceSessions.forEach((s) => map.set(s.email.toLowerCase(), s));
    return map;
  }, [deviceSessions]);

  const sortedSubjects = useMemo(
    () => [...subjects].sort((a, b) => a.sortOrder - b.sortOrder),
    [subjects]
  );

  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) => {
        if (a.subjectTitle !== b.subjectTitle) {
          return a.subjectTitle.localeCompare(b.subjectTitle);
        }
        if (a.chapterNumber !== b.chapterNumber) {
          return a.chapterNumber - b.chapterNumber;
        }
        return a.lessonOrder - b.lessonOrder;
      }),
    [classes]
  );

  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    return sortedClasses.filter((c) => {
      const matchSubj = filterSubjectId === 'all' || c.subjectId === filterSubjectId;
      const matchQ =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.chapterTitle.toLowerCase().includes(q) ||
        c.subjectTitle.toLowerCase().includes(q) ||
        c.instructor.toLowerCase().includes(q);
      return matchSubj && matchQ;
    });
  }, [sortedClasses, filterSubjectId, classSearch]);

  const publishedCount = classes.filter((c) => c.status === 'published').length;
  const draftCount = classes.filter((c) => c.status === 'draft').length;

  const videoCheck = useMemo(
    () => parseVideoUrl(classForm.videoUrl),
    [classForm.videoUrl]
  );

  const handleSeedDefaultSubjects = async () => {
    setIsSeedingSubjects(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      const existingMap = new Map(subjects.map((s) => [s.id, s]));
      let added = 0;
      let updated = 0;
      for (const seed of DEFAULT_SSLC_SUBJECTS) {
        const existing = existingMap.get(seed.id);
        if (!existing) {
          await setDoc(doc(db, 'subjects', seed.id), {
            ...seed,
            createdBy: currentUserId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          added++;
        } else if (
          existing.chapterCount !== seed.chapterCount ||
          existing.description !== seed.description ||
          existing.title !== seed.title ||
          existing.malayalamTitle !== seed.malayalamTitle
        ) {
          await updateDoc(doc(db, 'subjects', seed.id), {
            title: seed.title,
            malayalamTitle: seed.malayalamTitle,
            description: seed.description,
            chapterCount: seed.chapterCount,
            updatedAt: serverTimestamp(),
          });
          updated++;
        }
      }
      setFormSuccess(
        added > 0 || updated > 0
          ? `Synced SSLC syllabus (${added} added, ${updated} updated).`
          : 'All 8 core Class 10 SSLC subjects and chapter counts are up to date.'
      );
    } catch (error) {
      setFormError('Failed to sync SSLC subjects.');
      handleFirestoreError(error, OperationType.WRITE, 'subjects');
    } finally {
      setIsSeedingSubjects(false);
    }
  };

  const openAddClassTab = (preselectSubjectId?: string) => {
    setEditingClassId(null);
    setFormError(null);
    setFormSuccess(null);
    setUploadProgress(null);
    setUploadedFileMeta(null);
    setVideoInputMode('upload');
    setClassForm({
      ...EMPTY_CLASS_FORM,
      subjectId: preselectSubjectId || sortedSubjects[0]?.id || '',
    });
    onTabChange('add-class');
  };

  const openEditClassTab = (lesson: ClassLesson) => {
    setEditingClassId(lesson.id);
    setFormError(null);
    setFormSuccess(null);
    setUploadProgress(null);
    setUploadedFileMeta(
      lesson.videoUrl.startsWith('/uploads/videos/')
        ? { name: lesson.videoUrl.split('/').pop() || 'Uploaded Video', sizeLabel: 'Stored on Server' }
        : null
    );
    setVideoInputMode(lesson.videoUrl.startsWith('/uploads/videos/') ? 'upload' : 'url');
    setClassForm({
      subjectId: lesson.subjectId,
      chapterNumber: lesson.chapterNumber,
      chapterTitle: lesson.chapterTitle,
      title: lesson.title,
      description: lesson.description,
      videoUrl: lesson.videoUrl,
      notesUrl: lesson.notesUrl,
      duration: lesson.duration,
      instructor: lesson.instructor,
      lessonOrder: lesson.lessonOrder,
      isFreePreview: lesson.isFreePreview,
      status: lesson.status,
    });
    onTabChange('add-class');
  };

  const formatDurationSeconds = (totalSeconds: number): string => {
    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '';
    const mins = Math.floor(totalSeconds / 60);
    const secs = Math.floor(totalSeconds % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const detectVideoDuration = (file: File) => {
    const tempUrl = URL.createObjectURL(file);
    const videoEl = document.createElement('video');
    videoEl.preload = 'metadata';
    videoEl.onloadedmetadata = () => {
      const formatted = formatDurationSeconds(videoEl.duration);
      URL.revokeObjectURL(tempUrl);
      if (formatted) {
        setClassForm((prev) =>
          prev.duration === '25:00' || !prev.duration.trim()
            ? { ...prev, duration: formatted }
            : prev
        );
      }
    };
    videoEl.onerror = () => {
      URL.revokeObjectURL(tempUrl);
    };
    videoEl.src = tempUrl;
  };

  const handleVideoFileSelected = async (file: File | undefined | null) => {
    if (!file) return;
    setFormError(null);
    setFormSuccess(null);

    const allowedExt = /\.(mp4|webm|mov|ogv)$/i;
    if (!file.type.startsWith('video/') && !allowedExt.test(file.name)) {
      setFormError('Please select a valid video file (MP4, WebM, MOV, or OGG).');
      return;
    }

    const maxBytes = 250 * 1024 * 1024;
    if (file.size > maxBytes) {
      setFormError('Video file must be 250 MB or smaller.');
      return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setFormError('Your admin session expired. Please sign in again.');
      return;
    }

    detectVideoDuration(file);
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);

    try {
      const idToken = await currentUser.getIdToken();
      setUploadProgress(0);

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        uploadXhrRef.current = xhr;

        xhr.open('POST', '/api/upload/video', true);
        xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
        xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
        xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
            setUploadProgress(pct);
          }
        };

        xhr.onload = () => {
          uploadXhrRef.current = null;
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const payload = JSON.parse(xhr.responseText) as { url?: string; fileName?: string };
              if (payload.url) {
                setClassForm((prev) => ({ ...prev, videoUrl: payload.url! }));
                setUploadedFileMeta({
                  name: file.name,
                  sizeLabel: `${sizeMb} MB`,
                });
                setUploadProgress(100);
                resolve();
                return;
              }
            } catch {
              // Fall through to error
            }
          }
          try {
            const errPayload = JSON.parse(xhr.responseText) as { error?: string };
            reject(new Error(errPayload.error || 'Video upload failed.'));
          } catch {
            reject(new Error('Video upload failed.'));
          }
        };

        xhr.onerror = () => {
          uploadXhrRef.current = null;
          reject(new Error('Network error while uploading video.'));
        };

        xhr.onabort = () => {
          uploadXhrRef.current = null;
          reject(new Error('Upload cancelled.'));
        };

        xhr.send(file);
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to upload video.';
      setFormError(msg);
      setUploadProgress(null);
    }
  };

  const handleCancelUpload = () => {
    if (uploadXhrRef.current) {
      uploadXhrRef.current.abort();
      uploadXhrRef.current = null;
    }
    setUploadProgress(null);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const subj = sortedSubjects.find((s) => s.id === classForm.subjectId);
    if (!subj) {
      setFormError('Please select a valid SSLC subject (seed subjects first if list is empty).');
      return;
    }

    const chapterTitle = classForm.chapterTitle.trim();
    const title = classForm.title.trim();
    const description = classForm.description.trim();
    const videoUrl = classForm.videoUrl.trim();
    const notesUrl = classForm.notesUrl.trim();
    const duration = classForm.duration.trim();
    const instructor = classForm.instructor.trim();

    if (chapterTitle.length < FIELD_LIMITS.chapterTitle.min || chapterTitle.length > FIELD_LIMITS.chapterTitle.max) {
      setFormError(`Chapter title must be between ${FIELD_LIMITS.chapterTitle.min} and ${FIELD_LIMITS.chapterTitle.max} characters.`);
      return;
    }
    if (title.length < FIELD_LIMITS.lessonTitle.min || title.length > FIELD_LIMITS.lessonTitle.max) {
      setFormError(`Class title must be between ${FIELD_LIMITS.lessonTitle.min} and ${FIELD_LIMITS.lessonTitle.max} characters.`);
      return;
    }
    if (videoUrl.length < FIELD_LIMITS.videoUrl.min || videoUrl.length > FIELD_LIMITS.videoUrl.max) {
      setFormError('Please upload a video file or provide a valid video URL.');
      return;
    }
    if (duration.length < FIELD_LIMITS.duration.min || duration.length > FIELD_LIMITS.duration.max) {
      setFormError('Please enter class duration (e.g., 24:30).');
      return;
    }
    if (instructor.length < FIELD_LIMITS.instructor.min || instructor.length > FIELD_LIMITS.instructor.max) {
      setFormError('Please enter the instructor name.');
      return;
    }
    if (description.length > FIELD_LIMITS.lessonDescription.max) {
      setFormError(`Description cannot exceed ${FIELD_LIMITS.lessonDescription.max} characters.`);
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingClassId) {
        await updateDoc(doc(db, 'classes', editingClassId), {
          subjectId: subj.id,
          subjectTitle: subj.title,
          chapterNumber: Math.max(1, Math.min(100, Math.round(classForm.chapterNumber))),
          chapterTitle,
          title,
          description,
          videoUrl,
          notesUrl,
          duration,
          instructor,
          lessonOrder: Math.max(1, Math.min(500, Math.round(classForm.lessonOrder))),
          isFreePreview: classForm.isFreePreview,
          status: classForm.status,
          updatedAt: serverTimestamp(),
        });
        setFormSuccess('Class updated successfully.');
      } else {
        await addDoc(collection(db, 'classes'), {
          subjectId: subj.id,
          subjectTitle: subj.title,
          chapterNumber: Math.max(1, Math.min(100, Math.round(classForm.chapterNumber))),
          chapterTitle,
          title,
          description,
          videoUrl,
          notesUrl,
          duration,
          instructor,
          lessonOrder: Math.max(1, Math.min(500, Math.round(classForm.lessonOrder))),
          isFreePreview: classForm.isFreePreview,
          status: classForm.status,
          createdBy: currentUserId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFormSuccess(`Class "${title}" added to ${subj.title}.`);
        setUploadProgress(null);
        setUploadedFileMeta(null);
        setClassForm({
          ...EMPTY_CLASS_FORM,
          subjectId: subj.id,
          chapterNumber: classForm.chapterNumber,
          chapterTitle,
          instructor,
          lessonOrder: classForm.lessonOrder + 1,
        });
      }
      setEditingClassId(null);
    } catch (error) {
      setFormError('Could not save class. Check all fields and permissions.');
      handleFirestoreError(
        error,
        editingClassId ? OperationType.UPDATE : OperationType.CREATE,
        editingClassId ? `classes/${editingClassId}` : 'classes'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleClassStatus = async (lesson: ClassLesson) => {
    const nextStatus: LessonStatus = lesson.status === 'published' ? 'draft' : 'published';
    try {
      await updateDoc(doc(db, 'classes', lesson.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `classes/${lesson.id}`);
    }
  };

  const handleDeleteClass = async (classId: string) => {
    const targetLesson = classes.find((c) => c.id === classId);
    try {
      await deleteDoc(doc(db, 'classes', classId));
      setConfirmDeleteId(null);
      if (targetLesson && targetLesson.videoUrl.startsWith('/uploads/videos/') && auth.currentUser) {
        const usedElsewhere = classes.some(
          (c) => c.id !== classId && c.videoUrl === targetLesson.videoUrl
        );
        if (!usedElsewhere) {
          const token = await auth.currentUser.getIdToken();
          fetch(`/api/upload/video?url=${encodeURIComponent(targetLesson.videoUrl)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => {});
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classes/${classId}`);
    }
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const slug = (editingSubjectId || subjectForm.id).trim().toLowerCase().replace(/\s+/g, '-');
    const title = subjectForm.title.trim();
    const malayalamTitle = subjectForm.malayalamTitle.trim();
    const description = subjectForm.description.trim();
    const priceLabel = subjectForm.priceLabel.trim();

    if (!ID_PATTERN.test(slug) || slug.length < 2 || slug.length > 64) {
      setFormError('Subject ID must be 2–64 characters (letters, numbers, hyphens, underscores).');
      return;
    }
    if (title.length < 2 || title.length > 100) {
      setFormError('Subject title must be 2–100 characters.');
      return;
    }
    if (malayalamTitle.length < 1 || malayalamTitle.length > 120) {
      setFormError('Malayalam title is required.');
      return;
    }
    if (description.length < 5 || description.length > 500) {
      setFormError('Subject description must be 5–500 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingSubjectId) {
        await updateDoc(doc(db, 'subjects', editingSubjectId), {
          title,
          malayalamTitle,
          category: subjectForm.category,
          description,
          chapterCount: Math.max(0, Math.min(100, Math.round(subjectForm.chapterCount))),
          sortOrder: Math.max(1, Math.min(100, Math.round(subjectForm.sortOrder))),
          priceLabel: priceLabel || 'Batch Included',
          isActive: subjectForm.isActive,
          updatedAt: serverTimestamp(),
        });
        setFormSuccess(`Updated subject "${title}".`);
      } else {
        await setDoc(doc(db, 'subjects', slug), {
          id: slug,
          title,
          malayalamTitle,
          category: subjectForm.category,
          description,
          chapterCount: Math.max(0, Math.min(100, Math.round(subjectForm.chapterCount))),
          sortOrder: Math.max(1, Math.min(100, Math.round(subjectForm.sortOrder))),
          priceLabel: priceLabel || 'Batch Included',
          isActive: subjectForm.isActive,
          createdBy: currentUserId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFormSuccess(`Created subject "${title}".`);
      }
      setEditingSubjectId(null);
      setShowAddSubjectForm(false);
    } catch (error) {
      setFormError('Could not save subject.');
      handleFirestoreError(error, OperationType.WRITE, `subjects/${slug}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleUserStatus = async (student: UserProfile) => {
    const nextStatus = student.accessStatus === 'active' ? 'suspended' : 'active';
    try {
      await updateDoc(doc(db, 'users', student.uid), {
        accessStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${student.uid}`);
    }
  };

  const handleToggleAdminRole = async (student: UserProfile) => {
    const isCurrentlyAdmin = admins.some((a) => a.uid === student.uid);
    if (student.email === BOOTSTRAPPED_ADMIN_EMAIL || student.uid === currentUserId) {
      return;
    }
    try {
      if (isCurrentlyAdmin) {
        await deleteDoc(doc(db, 'admins', student.uid));
      } else {
        await setDoc(doc(db, 'admins', student.uid), {
          uid: student.uid,
          email: student.email,
          displayName: student.displayName,
          addedBy: currentUserId,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(
        error,
        isCurrentlyAdmin ? OperationType.DELETE : OperationType.CREATE,
        `admins/${student.uid}`
      );
    }
  };

  const approveStudentEmail = async (
    rawEmail: string,
    rawName?: string,
    rawNote?: string
  ) => {
    setFormError(null);
    setFormSuccess(null);

    const normalizedEmail = rawEmail.trim().toLowerCase();
    if (
      !EMAIL_PATTERN.test(normalizedEmail) ||
      normalizedEmail.length < FIELD_LIMITS.email.min ||
      normalizedEmail.length > FIELD_LIMITS.email.max
    ) {
      setFormError('Please enter a valid Gmail or email address (e.g., student@gmail.com).');
      return false;
    }

    const studentName = (
      rawName?.trim() ||
      normalizedEmail.split('@')[0] ||
      'SSLC Student'
    ).slice(0, FIELD_LIMITS.studentName.max);
    const note = (rawNote || '').trim().slice(0, FIELD_LIMITS.enrollmentNote.max);

    setIsSavingEnrollment(true);
    try {
      const existingEntry = enrolledEmailSet.get(normalizedEmail);
      const ref = doc(db, 'enrollments', normalizedEmail);
      if (existingEntry) {
        await updateDoc(ref, {
          studentName,
          note,
          status: 'active',
          updatedAt: serverTimestamp(),
        });
        setFormSuccess(`Re-approved Gmail access for ${normalizedEmail}.`);
      } else {
        await setDoc(ref, {
          email: normalizedEmail,
          studentName,
          note,
          status: 'active',
          addedBy: currentUserId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFormSuccess(`Approved Gmail access for ${normalizedEmail}.`);
      }
      return true;
    } catch (error) {
      setFormError('Could not save student Gmail enrollment.');
      handleFirestoreError(error, OperationType.WRITE, `enrollments/${normalizedEmail}`);
      return false;
    } finally {
      setIsSavingEnrollment(false);
    }
  };

  const handleAddEnrollmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await approveStudentEmail(enrollEmailInput, enrollNameInput, enrollNoteInput);
    if (ok) {
      setEnrollEmailInput('');
      setEnrollNameInput('');
      setEnrollNoteInput('');
    }
  };

  const handleToggleEnrollmentStatus = async (entry: EnrolledEmail) => {
    const nextStatus = entry.status === 'active' ? 'revoked' : 'active';
    try {
      await updateDoc(doc(db, 'enrollments', entry.email), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `enrollments/${entry.email}`);
    }
  };

  const handleDeleteEnrollment = async (email: string) => {
    try {
      await deleteDoc(doc(db, 'enrollments', email));
      setConfirmDeleteEmail(null);
      setFormSuccess(`Removed ${email} from the approved Gmail list.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `enrollments/${email}`);
    }
  };

  const handleSaveContactSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setIsSavingContact(true);
    try {
      await setDoc(doc(db, 'settings', 'contact'), {
        contactPhone: contactPhoneInput.trim().slice(0, FIELD_LIMITS.contactPhone.max),
        whatsappNumber: whatsappInput.trim().slice(0, FIELD_LIMITS.whatsappNumber.max),
        supportEmail: supportEmailInput.trim().slice(0, FIELD_LIMITS.supportEmail.max),
        contactMessage: contactMsgInput.trim().slice(0, FIELD_LIMITS.contactMessage.max),
        updatedBy: currentUserId,
        updatedAt: serverTimestamp(),
      });
      setFormSuccess('Contact details updated. Students will see these details on Contact Us.');
    } catch (error) {
      setFormError('Could not save contact settings.');
      handleFirestoreError(error, OperationType.WRITE, 'settings/contact');
    } finally {
      setIsSavingContact(false);
    }
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const text = replyInput.trim().slice(0, FIELD_LIMITS.supportMessageText.max);
    if (!text) return;

    setIsSendingReply(true);
    setFormError(null);
    try {
      await addDoc(collection(db, 'supportThreads', activeThread.uid, 'messages'), {
        threadUid: activeThread.uid,
        senderUid: currentUserId,
        senderRole: 'admin',
        senderName: 'Easy SSLC Admin',
        text,
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'supportThreads', activeThread.uid), {
        lastMessage: text.slice(0, FIELD_LIMITS.supportLastMessage.max),
        lastSenderRole: 'admin',
        unreadByAdmin: false,
        unreadByUser: true,
        updatedAt: serverTimestamp(),
      });

      setReplyInput('');
    } catch (error) {
      setFormError('Could not send reply.');
      handleFirestoreError(error, OperationType.WRITE, `supportThreads/${activeThread.uid}`);
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleToggleThreadStatus = async (thread: SupportThread) => {
    const nextStatus = thread.status === 'open' ? 'resolved' : 'open';
    try {
      await updateDoc(doc(db, 'supportThreads', thread.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `supportThreads/${thread.uid}`);
    }
  };

  const handleDisconnectDevice = async (session: DeviceSession) => {
    setFormError(null);
    setFormSuccess(null);
    try {
      await deleteDoc(doc(db, 'deviceSessions', session.uid));
      setFormSuccess(`Disconnected active device (${session.deviceLabel}) for ${session.email}.`);
    } catch (error) {
      setFormError('Could not disconnect device session.');
      handleFirestoreError(error, OperationType.DELETE, `deviceSessions/${session.uid}`);
    }
  };

  const handleSaveReportUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReport) return;
    setFormError(null);
    setFormSuccess(null);
    setIsUpdatingReport(true);
    try {
      await updateDoc(doc(db, 'studentReports', activeReport.id), {
        status: reportStatusDraft,
        adminNote: reportAdminNoteDraft.trim().slice(0, FIELD_LIMITS.reportAdminNote.max),
        resolvedBy: currentUserId,
        updatedAt: serverTimestamp(),
      });
      setFormSuccess(`Updated report "${activeReport.title}" to ${reportStatusDraft.replace('_', ' ')}.`);
    } catch (error) {
      setFormError('Could not update student complaint/error report.');
      handleFirestoreError(error, OperationType.UPDATE, `studentReports/${activeReport.id}`);
    } finally {
      setIsUpdatingReport(false);
    }
  };

  const handleDeleteStudentReport = async (reportId: string) => {
    setFormError(null);
    setFormSuccess(null);
    try {
      await deleteDoc(doc(db, 'studentReports', reportId));
      setConfirmDeleteReportId(null);
      setFormSuccess('Removed student complaint/error report.');
    } catch (error) {
      setFormError('Could not remove report.');
      handleFirestoreError(error, OperationType.DELETE, `studentReports/${reportId}`);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8">
      {/* Workspace Header Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-6 border-b border-white/55">
        <div className="flex items-center gap-3.5 min-w-0">
          <EasySSLCBrandLogo className="w-11 h-11 rounded-2xl" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-600 truncate">
              Admin Console · {currentUserEmail}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-800 mt-0.5 truncate">
              {activeTab === 'classes' && 'Easy SSLC · Manage Classes'}
              {activeTab === 'add-class' && (editingClassId ? 'Edit Class Lesson' : 'Add New Class')}
              {activeTab === 'subjects' && 'Class 10 SSLC Subjects'}
              {activeTab === 'students' && 'Student Gmail Enrollment'}
              {activeTab === 'reports' && 'Paid Student Complaints & Error Reports'}
              {activeTab === 'support' && 'Contact Us Settings & Activation Chat'}
              {activeTab === 'tutor' && 'Vidya AI · Doubt Clearance'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 glass-subsurface rounded-xl overflow-x-auto">
            <button
              type="button"
              onClick={() => onTabChange('classes')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'classes'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Classes
            </button>
            <button
              type="button"
              onClick={() => openAddClassTab()}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'add-class'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Add Class
            </button>
            <button
              type="button"
              onClick={() => onTabChange('subjects')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'subjects'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Subjects
            </button>
            <button
              type="button"
              onClick={() => onTabChange('students')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'students'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Students
            </button>
            <button
              type="button"
              onClick={() => onTabChange('reports')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'reports'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {openReportsCount > 0 ? `Complaints & Errors (${openReportsCount})` : 'Complaints & Errors'}
            </button>
            <button
              type="button"
              onClick={() => onTabChange('support')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'support'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {unreadThreadsCount > 0 ? `Contact Us (${unreadThreadsCount})` : 'Contact Us'}
            </button>
            <button
              type="button"
              onClick={() => onTabChange('tutor')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'tutor'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Vidya AI
            </button>
          </div>

          <button
            type="button"
            onClick={onSwitchToStudentPreview}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#255296] glass-panel rounded-xl hover:bg-white/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Student View</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {formError && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 flex items-center justify-between gap-3">
          <span>{formError}</span>
          <button type="button" onClick={() => setFormError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {formSuccess && (
        <div className="mb-6 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg px-4 py-3 flex items-center justify-between gap-3">
          <span>{formSuccess}</span>
          <button type="button" onClick={() => setFormSuccess(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: ALL CLASSES */}
      {activeTab === 'classes' && (
        <div className="space-y-6">
          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">SSLC Subjects</p>
              <p className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
                {sortedSubjects.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Published Classes</p>
              <p className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
                {publishedCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Draft Classes</p>
              <p className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
                {draftCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Registered Students</p>
              <p className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
                {users.length}
              </p>
            </div>
          </div>

          {/* Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={filterSubjectId}
                onChange={(e) => setFilterSubjectId(e.target.value)}
                aria-label="Filter by subject"
                className="px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Subjects ({classes.length})</option>
                {sortedSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={classSearch}
                  onChange={(e) => setClassSearch(e.target.value)}
                  placeholder="Search classes..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => openAddClassTab(filterSubjectId !== 'all' ? filterSubjectId : undefined)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Class</span>
            </button>
          </div>

          {/* Classes Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredClasses.length === 0 ? (
              <div className="p-12 text-center">
                <Video className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <h2 className="text-base font-semibold text-slate-900">
                  No classes added yet
                </h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto mt-1 mb-5">
                  Start adding recorded YouTube, Vimeo, Google Drive, or MP4 classes for any of the 8 Class 10 SSLC subjects.
                </p>
                <button
                  type="button"
                  onClick={() => openAddClassTab()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add First Class</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3.5 px-5">Class & Chapter</th>
                      <th className="py-3.5 px-4">Subject</th>
                      <th className="py-3.5 px-4">Instructor</th>
                      <th className="py-3.5 px-4">Duration</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredClasses.map((lesson) => (
                      <tr key={lesson.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <p className="font-medium text-slate-900">{lesson.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Chapter {lesson.chapterNumber}: {lesson.chapterTitle}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{lesson.subjectTitle}</td>
                        <td className="py-3.5 px-4 text-slate-600">{lesson.instructor}</td>
                        <td className="py-3.5 px-4 font-mono-num text-slate-600">
                          {lesson.duration}
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleClassStatus(lesson)}
                            className={`text-xs font-medium px-2.5 py-1 rounded border cursor-pointer transition-colors ${
                              lesson.status === 'published'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                            }`}
                          >
                            {lesson.status === 'published' ? 'Published' : 'Draft'}
                          </button>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewLesson(lesson)}
                              title="Preview video"
                              className="p-1.5 text-slate-500 hover:text-blue-600 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditClassTab(lesson)}
                              title="Edit class"
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {confirmDeleteId === lesson.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteClass(lesson.id)}
                                  className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(lesson.id)}
                                title="Delete class"
                                className="p-1.5 text-slate-500 hover:text-red-600 rounded hover:bg-slate-100 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ADD / EDIT CLASS */}
      {activeTab === 'add-class' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-3xl">
          <form onSubmit={handleSaveClass} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Subject
                </label>
                <select
                  required
                  value={classForm.subjectId}
                  onChange={(e) =>
                    setClassForm((prev) => ({ ...prev, subjectId: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  <option value="" disabled>
                    Select SSLC Subject
                  </option>
                  {sortedSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.malayalamTitle})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Publish Status
                </label>
                <select
                  value={classForm.status}
                  onChange={(e) =>
                    setClassForm((prev) => ({
                      ...prev,
                      status: e.target.value as LessonStatus,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  <option value="published">Published (Visible to Students)</option>
                  <option value="draft">Draft (Hidden from Students)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Chapter Number
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={classForm.chapterNumber}
                  onChange={(e) => {
                    const num = Number(e.target.value) || 1;
                    const matched = (SSLC_SUBJECT_CHAPTERS[classForm.subjectId] || []).find(
                      (ch) => ch.chapterNumber === num
                    );
                    setClassForm((prev) => ({
                      ...prev,
                      chapterNumber: num,
                      chapterTitle: matched ? matched.chapterTitle : prev.chapterTitle,
                    }));
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Chapter Title (English or Malayalam)
                  </label>
                  {(SSLC_SUBJECT_CHAPTERS[classForm.subjectId] || []).length > 0 && (
                    <select
                      aria-label="Pick syllabus chapter"
                      value=""
                      onChange={(e) => {
                        const num = Number(e.target.value);
                        const found = (SSLC_SUBJECT_CHAPTERS[classForm.subjectId] || []).find(
                          (c) => c.chapterNumber === num
                        );
                        if (found) {
                          setClassForm((prev) => ({
                            ...prev,
                            chapterNumber: found.chapterNumber,
                            chapterTitle: found.chapterTitle,
                          }));
                        }
                      }}
                      className="text-xs text-[#255296] bg-blue-50/70 border border-blue-200 rounded px-2 py-0.5 cursor-pointer"
                    >
                      <option value="">Quick pick SCERT chapter...</option>
                      {(SSLC_SUBJECT_CHAPTERS[classForm.subjectId] || []).map((ch) => (
                        <option key={ch.chapterNumber} value={ch.chapterNumber}>
                          Ch {ch.chapterNumber}: {ch.chapterTitle} ({ch.sectionLabel})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.chapterTitle.max}
                  value={classForm.chapterTitle}
                  onChange={(e) =>
                    setClassForm((prev) => ({ ...prev, chapterTitle: e.target.value }))
                  }
                  placeholder="e.g., Arithmetic Sequences / സമാന്തരശ്രേണികൾ"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Class Title
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.lessonTitle.max}
                value={classForm.title}
                onChange={(e) =>
                  setClassForm((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="e.g., Part 1 — Introduction & Common Difference"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Class Video Source
                </label>
                <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setVideoInputMode('upload')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      videoInputMode === 'upload'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Video File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoInputMode('url')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      videoInputMode === 'url'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Paste Video Link</span>
                  </button>
                </div>
              </div>

              {videoInputMode === 'upload' ? (
                <div className="border border-dashed border-slate-300 rounded-xl p-5 bg-slate-50/80 space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov,.ogv"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      handleVideoFileSelected(file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {uploadedFileMeta
                          ? `Uploaded: ${uploadedFileMeta.name}`
                          : 'Select a recorded video file from your device'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {uploadedFileMeta
                          ? `${uploadedFileMeta.sizeLabel} · Ready to publish`
                          : 'Supports MP4, WebM, MOV, or OGG up to 250 MB'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {uploadProgress !== null && uploadProgress < 100 ? (
                        <button
                          type="button"
                          onClick={handleCancelUpload}
                          className="px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                        >
                          Cancel Upload
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadedFileMeta ? 'Replace Video' : 'Choose Video File'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {uploadProgress !== null && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span>
                          {uploadProgress < 100 ? 'Uploading video to Easy SSLC...' : 'Upload complete'}
                        </span>
                        <span className="font-mono-num font-semibold">{uploadProgress}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-150 ${
                            uploadProgress === 100 ? 'bg-emerald-600' : 'bg-blue-600'
                          }`}
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {classForm.videoUrl.startsWith('/uploads/videos/') && (
                    <div className="pt-2">
                      <video
                        src={classForm.videoUrl}
                        controls
                        className="w-full max-h-56 rounded-lg bg-black border border-slate-200"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs text-slate-500">
                      YouTube, Vimeo, Google Drive, or direct MP4 URL
                    </span>
                    {classForm.videoUrl && (
                      <span
                        className={`text-xs font-medium ${
                          videoCheck.type === 'invalid' ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        Detected: {videoCheck.provider}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.videoUrl.max}
                    value={classForm.videoUrl}
                    onChange={(e) => {
                      setUploadedFileMeta(null);
                      setClassForm((prev) => ({ ...prev, videoUrl: e.target.value }));
                    }}
                    placeholder="https://www.youtube.com/watch?v=... or /uploads/videos/..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Instructor Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.instructor.max}
                  value={classForm.instructor}
                  onChange={(e) =>
                    setClassForm((prev) => ({ ...prev, instructor: e.target.value }))
                  }
                  placeholder="e.g., Rahul Menon"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Duration
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.duration.max}
                  value={classForm.duration}
                  onChange={(e) =>
                    setClassForm((prev) => ({ ...prev, duration: e.target.value }))
                  }
                  placeholder="25:00"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Lesson Order
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  required
                  value={classForm.lessonOrder}
                  onChange={(e) =>
                    setClassForm((prev) => ({
                      ...prev,
                      lessonOrder: Number(e.target.value) || 1,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Study Notes / PDF Link (Optional)
              </label>
              <input
                type="url"
                maxLength={FIELD_LIMITS.notesUrl.max}
                value={classForm.notesUrl}
                onChange={(e) =>
                  setClassForm((prev) => ({ ...prev, notesUrl: e.target.value }))
                }
                placeholder="https://drive.google.com/..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Lesson Description / Key Points
              </label>
              <textarea
                rows={4}
                maxLength={FIELD_LIMITS.lessonDescription.max}
                value={classForm.description}
                onChange={(e) =>
                  setClassForm((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder="Summarize the formulas, concepts, or textbook questions covered in this class..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                id="freePreviewCheck"
                type="checkbox"
                checked={classForm.isFreePreview}
                onChange={(e) =>
                  setClassForm((prev) => ({ ...prev, isFreePreview: e.target.checked }))
                }
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <label htmlFor="freePreviewCheck" className="text-sm text-slate-700">
                Mark as Free Demo Preview Class
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setEditingClassId(null);
                  onTabChange('classes');
                }}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || (uploadProgress !== null && uploadProgress < 100)}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isSubmitting
                  ? 'Saving...'
                  : editingClassId
                  ? 'Save Changes'
                  : 'Publish Class'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: SUBJECTS */}
      {activeTab === 'subjects' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-slate-600">
              Core Class 10 SSLC subjects (Second Language and IT excluded). You can customize titles, Malayalam labels, or add additional subjects.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isSeedingSubjects}
                onClick={handleSeedDefaultSubjects}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                {isSeedingSubjects ? 'Syncing...' : 'Verify 8 SSLC Subjects'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingSubjectId(null);
                  setSubjectForm({
                    id: '',
                    title: '',
                    malayalamTitle: '',
                    category: 'Science',
                    description: '',
                    chapterCount: 8,
                    sortOrder: sortedSubjects.length + 1,
                    priceLabel: 'Batch Included',
                    isActive: true,
                  });
                  setShowAddSubjectForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Subject</span>
              </button>
            </div>
          </div>

          {showAddSubjectForm && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                {editingSubjectId ? 'Edit Subject' : 'Create Subject'}
              </h2>
              <form onSubmit={handleSaveSubject} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {!editingSubjectId && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Subject ID (slug)
                      </label>
                      <input
                        type="text"
                        required
                        value={subjectForm.id}
                        onChange={(e) =>
                          setSubjectForm((p) => ({ ...p, id: e.target.value }))
                        }
                        placeholder="e.g., physics-revision"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      required
                      value={subjectForm.title}
                      onChange={(e) =>
                        setSubjectForm((p) => ({ ...p, title: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Malayalam Title
                    </label>
                    <input
                      type="text"
                      required
                      value={subjectForm.malayalamTitle}
                      onChange={(e) =>
                        setSubjectForm((p) => ({ ...p, malayalamTitle: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={subjectForm.category}
                      onChange={(e) =>
                        setSubjectForm((p) => ({
                          ...p,
                          category: e.target.value as SubjectCategory,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="Mathematics">Mathematics</option>
                      <option value="Science">Science</option>
                      <option value="Humanities">Humanities</option>
                      <option value="Language">Language</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Chapters
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={subjectForm.chapterCount}
                      onChange={(e) =>
                        setSubjectForm((p) => ({
                          ...p,
                          chapterCount: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Batch / Access Label
                    </label>
                    <input
                      type="text"
                      value={subjectForm.priceLabel}
                      onChange={(e) =>
                        setSubjectForm((p) => ({ ...p, priceLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={subjectForm.description}
                    onChange={(e) =>
                      setSubjectForm((p) => ({ ...p, description: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={subjectForm.isActive}
                      onChange={(e) =>
                        setSubjectForm((p) => ({ ...p, isActive: e.target.checked }))
                      }
                      className="w-4 h-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>Active (Visible to students)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddSubjectForm(false);
                        setEditingSubjectId(null);
                      }}
                      className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer"
                    >
                      Save Subject
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedSubjects.map((subj) => {
              const lessonCount = classes.filter((c) => c.subjectId === subj.id).length;
              return (
                <div
                  key={subj.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500">
                          {subj.malayalamTitle}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{subj.category}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono-num">{lessonCount} Classes</span>
                        </p>
                        <h3 className="text-base font-semibold text-slate-900 mt-1">
                          {subj.title}
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded border shrink-0 ${
                          subj.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {subj.isActive ? 'Active' : 'Hidden'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      {subj.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                    <button
                      type="button"
                      onClick={() => openAddClassTab(subj.id)}
                      className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      + Add Class to {subj.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSubjectId(subj.id);
                        setSubjectForm({
                          id: subj.id,
                          title: subj.title,
                          malayalamTitle: subj.malayalamTitle,
                          category: subj.category,
                          description: subj.description,
                          chapterCount: subj.chapterCount,
                          sortOrder: subj.sortOrder,
                          priceLabel: subj.priceLabel,
                          isActive: subj.isActive,
                        });
                        setShowAddSubjectForm(true);
                      }}
                      className="text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: STUDENTS & GMAIL ENROLLMENT */}
      {activeTab === 'students' && (
        <div className="space-y-6">
          {/* Add Approved Student Gmail Form */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Approve Student Gmail for Class Access
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Enter the Gmail ID shared by a student via WhatsApp or phone. Only matching approved Gmail accounts can enter classes after Google Sign-In, on 1 active device at a time.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddEnrollmentSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Gmail ID
                </label>
                <input
                  type="email"
                  required
                  maxLength={FIELD_LIMITS.email.max}
                  value={enrollEmailInput}
                  onChange={(e) => setEnrollEmailInput(e.target.value)}
                  placeholder="student@gmail.com"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Name (Optional)
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.studentName.max}
                  value={enrollNameInput}
                  onChange={(e) => setEnrollNameInput(e.target.value)}
                  placeholder="e.g., Ananya K"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Note / Batch Ref (Optional)
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.enrollmentNote.max}
                  value={enrollNoteInput}
                  onChange={(e) => setEnrollNoteInput(e.target.value)}
                  placeholder="WhatsApp verified"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={isSavingEnrollment}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <MailCheck className="w-4 h-4 shrink-0" />
                  <span>{isSavingEnrollment ? 'Saving...' : 'Allow Gmail'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Approved Gmail Allowlist Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Approved Gmail Allowlist ({enrollments.length})
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Students whose Google login matches an Active Gmail here can watch classes on 1 active device at a time.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={enrollSearch}
                  onChange={(e) => setEnrollSearch(e.target.value)}
                  placeholder="Search Gmail or name..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            {filteredEnrollments.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No approved student Gmail IDs added yet. Enter a student's Gmail ID above to grant access.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-6">Approved Gmail</th>
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4">Note</th>
                      <th className="py-3 px-4">Active Device (1 Max)</th>
                      <th className="py-3 px-4">Access</th>
                      <th className="py-3 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredEnrollments.map((entry) => {
                      const matchedUser = users.find(
                        (u) => u.email.toLowerCase() === entry.email.toLowerCase()
                      );
                      const activeSession = sessionByEmail.get(entry.email.toLowerCase());
                      return (
                        <tr key={entry.email} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-6 font-medium text-slate-900">{entry.email}</td>
                          <td className="py-3.5 px-4 text-slate-700">{entry.studentName}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-500">
                            {entry.note || '—'}
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            {activeSession ? (
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                                  <span>{activeSession.deviceLabel}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDisconnectDevice(activeSession)}
                                  className="text-[11px] font-medium text-slate-600 hover:text-red-700 underline cursor-pointer"
                                >
                                  Reset
                                </button>
                              </div>
                            ) : matchedUser ? (
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Signed in · Idle</span>
                              </span>
                            ) : (
                              <span className="text-slate-400">Waiting for login</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`text-xs font-medium px-2 py-0.5 rounded border ${
                                entry.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-red-50 text-red-700 border-red-200'
                              }`}
                            >
                              {entry.status === 'active' ? 'Approved' : 'Revoked'}
                            </span>
                          </td>
                          <td className="py-3.5 px-6 text-right">
                            <div className="inline-flex items-center gap-3 text-xs">
                              <button
                                type="button"
                                onClick={() => handleToggleEnrollmentStatus(entry)}
                                className="font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                              >
                                {entry.status === 'active' ? 'Revoke' : 'Re-approve'}
                              </button>
                              {confirmDeleteEmail === entry.email ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEnrollment(entry.email)}
                                    className="px-2 py-0.5 font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteEmail(null)}
                                    className="text-slate-500 hover:text-slate-900 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEmail(entry.email)}
                                  className="text-red-600 hover:text-red-700 font-medium cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Signed-in Google Users Directory */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-6 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">
                Signed-In Google Accounts ({users.length})
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Anyone who signs in with Google appears here. You can approve unverified Gmail accounts directly with one click.
              </p>
            </div>
            {users.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No student sign-ins recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3.5 px-6">Name</th>
                      <th className="py-3.5 px-4">Gmail</th>
                      <th className="py-3.5 px-4">Role</th>
                      <th className="py-3.5 px-4">Gmail Match</th>
                      <th className="py-3.5 px-4">Account</th>
                      <th className="py-3.5 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {users.map((u) => {
                      const isSuperAdmin = u.email === BOOTSTRAPPED_ADMIN_EMAIL;
                      const isExtraAdmin = admins.some((a) => a.uid === u.uid);
                      const hasAdmin = isSuperAdmin || isExtraAdmin;
                      const enrollmentEntry = enrolledEmailSet.get(u.email.toLowerCase());
                      const isEnrolled = enrollmentEntry?.status === 'active';

                      return (
                        <tr key={u.uid} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-6 font-medium text-slate-900">
                            {u.displayName}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{u.email}</td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                              {hasAdmin && <Shield className="w-3.5 h-3.5 text-blue-600" />}
                              <span>{isSuperAdmin ? 'Primary Admin' : isExtraAdmin ? 'Admin' : 'Student'}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {hasAdmin ? (
                              <span className="text-xs font-medium text-blue-700">Admin Access</span>
                            ) : isEnrolled ? (
                              <span className="text-xs font-medium px-2 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                                Approved
                              </span>
                            ) : (
                              <span className="text-xs font-medium px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200">
                                Not Approved
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`text-xs font-medium px-2 py-0.5 rounded border ${
                                u.accessStatus === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-red-50 text-red-700 border-red-200'
                              }`}
                            >
                              {u.accessStatus === 'active' ? 'Active' : 'Suspended'}
                            </span>
                          </td>
                          <td className="py-3.5 px-6 text-right">
                            {!isSuperAdmin && u.uid !== currentUserId ? (
                              <div className="inline-flex items-center gap-3 text-xs">
                                {!isEnrolled && !hasAdmin && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      approveStudentEmail(u.email, u.displayName, 'Approved from users list')
                                    }
                                    className="font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                                  >
                                    Approve Gmail
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserStatus(u)}
                                  className="font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                                >
                                  {u.accessStatus === 'active' ? 'Suspend' : 'Activate'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleAdminRole(u)}
                                  className="font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                                >
                                  {isExtraAdmin ? 'Remove Admin' : 'Make Admin'}
                                </button>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                                <Check className="w-3.5 h-3.5" />
                                <span>Owner</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: CONTACT SETTINGS & STUDENT REPORTS CHAT */}
      {activeTab === 'support' && (
        <div className="space-y-6">
          {/* Contact Phone & WhatsApp Settings */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Contact Us Number & Coordinator Settings
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Add, change, or leave phone and WhatsApp numbers blank anytime. Only fields filled here appear to students on Contact Us.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveContactSettings} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Phone Number (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.contactPhone.max}
                    value={contactPhoneInput}
                    onChange={(e) => setContactPhoneInput(e.target.value)}
                    placeholder="Leave blank if not publishing now"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp Number with Country Code (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.whatsappNumber.max}
                    value={whatsappInput}
                    onChange={(e) => setWhatsappInput(e.target.value)}
                    placeholder="e.g., 919876543210"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Support Email (Optional)
                  </label>
                  <input
                    type="email"
                    maxLength={FIELD_LIMITS.supportEmail.max}
                    value={supportEmailInput}
                    onChange={(e) => setSupportEmailInput(e.target.value)}
                    placeholder="support@example.com"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contact Us Welcome / Access Notice
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.contactMessage.max}
                  value={contactMsgInput}
                  onChange={(e) => setContactMsgInput(e.target.value)}
                  placeholder="Share your Gmail ID with our coordinator to activate your Class 10 SSLC batch."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="submit"
                  disabled={isSavingContact}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {isSavingContact ? 'Saving...' : 'Save Contact Details'}
                </button>
              </div>
            </form>
          </div>

          {/* Two-Pane Contact Us & Activation Chat */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[500px]">
            {/* Left Thread List */}
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
              <div className="p-4 border-b border-slate-200 bg-slate-50/70">
                <h3 className="text-sm font-semibold text-slate-900">
                  Contact Us &amp; Activation Chat ({sortedThreads.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gmail access requests &amp; general contact messages
                </p>
              </div>

              <div className="flex-1 max-h-[460px] overflow-y-auto divide-y divide-slate-100">
                {sortedThreads.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No student messages or reports yet. When a user sends a Contact Us message, it appears here.
                  </div>
                ) : (
                  sortedThreads.map((thread) => {
                    const isSelected = activeThread?.uid === thread.uid;
                    return (
                      <button
                        key={thread.uid}
                        type="button"
                        onClick={() => setSelectedThreadId(thread.uid)}
                        className={`w-full text-left p-4 transition-colors cursor-pointer ${
                          isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {thread.userName}
                          </span>
                          <span
                            className={`text-[11px] font-medium px-1.5 py-0.5 rounded border shrink-0 ${
                              thread.unreadByAdmin
                                ? 'bg-blue-600 text-white border-blue-600'
                                : thread.status === 'resolved'
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {thread.unreadByAdmin
                              ? 'New'
                              : thread.status === 'resolved'
                              ? 'Resolved'
                              : 'Open'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {thread.userEmail}
                        </p>
                        <p className="text-xs text-slate-700 truncate mt-1.5">
                          {thread.lastSenderRole === 'admin' ? 'You: ' : ''}
                          {thread.lastMessage}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Active Conversation */}
            <div className="lg:col-span-8 flex flex-col">
              {!activeThread ? (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-500">
                  <MessageSquare className="w-9 h-9 text-slate-300 mb-2" />
                  <p className="text-sm font-medium text-slate-700">Select a conversation</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Reply to student inquiries or approve their Gmail directly from the chat header.
                  </p>
                </div>
              ) : (
                <>
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {activeThread.userName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {activeThread.userEmail} ·{' '}
                        {activeThread.category === 'access_request'
                          ? 'Gmail Activation Request'
                          : activeThread.category === 'class_issue'
                          ? 'Class / Video Report'
                          : 'General Inquiry'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {enrolledEmailSet.get(activeThread.userEmail.toLowerCase())?.status ===
                      'active' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Gmail Approved</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isSavingEnrollment}
                          onClick={() =>
                            approveStudentEmail(
                              activeThread.userEmail,
                              activeThread.userName,
                              'Approved from Contact Us chat'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                        >
                          <MailCheck className="w-3.5 h-3.5" />
                          <span>Approve Gmail</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleThreadStatus(activeThread)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200/70 cursor-pointer"
                      >
                        {activeThread.status === 'open' ? 'Mark Resolved' : 'Reopen'}
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 p-5 h-[360px] overflow-y-auto bg-slate-50/70 space-y-3">
                    {threadMessages.map((msg) => {
                      const isAdminMsg = msg.senderRole === 'admin';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                              isAdminMsg
                                ? 'bg-blue-600 text-white'
                                : 'bg-white border border-slate-200 text-slate-800'
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                          </div>
                          <span className="text-[11px] text-slate-400 mt-1 px-1">
                            {msg.senderRole === 'admin' ? 'You' : activeThread.userName}
                          </span>
                        </div>
                      );
                    })}
                    <div ref={chatEndRef} />
                  </div>

                  <form
                    onSubmit={handleSendAdminReply}
                    className="p-4 border-t border-slate-200 bg-white flex items-center gap-2.5"
                  >
                    <input
                      type="text"
                      value={replyInput}
                      onChange={(e) => setReplyInput(e.target.value)}
                      maxLength={FIELD_LIMITS.supportMessageText.max}
                      placeholder="Reply to student..."
                      className="flex-1 px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={isSendingReply || !replyInput.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                      <span>{isSendingReply ? 'Sending...' : 'Reply'}</span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: PAID STUDENT COMPLAINTS & ERROR REPORTS (DEDICATED SECTION) */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          {/* 3 Status KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Open Complaints / Errors</p>
              <p className="font-mono-num text-2xl font-bold text-amber-700 mt-1">
                {studentReports.filter((r) => r.status === 'open').length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">In Review</p>
              <p className="font-mono-num text-2xl font-bold text-blue-700 mt-1">
                {studentReports.filter((r) => r.status === 'in_review').length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Resolved</p>
              <p className="font-mono-num text-2xl font-bold text-emerald-700 mt-1">
                {studentReports.filter((r) => r.status === 'resolved').length}
              </p>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={reportFilterStatus}
                onChange={(e) => setReportFilterStatus(e.target.value as 'all' | StudentReportStatus)}
                aria-label="Filter reports by status"
                className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Statuses ({studentReports.length})</option>
                <option value="open">Open</option>
                <option value="in_review">In Review</option>
                <option value="resolved">Resolved</option>
              </select>

              <select
                value={reportFilterType}
                onChange={(e) => setReportFilterType(e.target.value as 'all' | StudentReportType)}
                aria-label="Filter reports by type"
                className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Issue Types</option>
                <option value="video_error">Video Playback Error</option>
                <option value="audio_issue">Audio / Sound Issue</option>
                <option value="notes_error">Study Notes / PDF Error</option>
                <option value="app_bug">App / Page Error</option>
                <option value="complaint">General Complaint</option>
              </select>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Search student, email, or error..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {/* Two-Pane Paid Student Complaints & Errors Desk */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[500px]">
            {/* Left Report List */}
            <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
              <div className="p-4 border-b border-slate-200 bg-slate-50/70">
                <h2 className="text-sm font-semibold text-slate-900">
                  Paid Student Reports ({filteredStudentReports.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Strictly for enrolled students reporting complaints or errors
                </p>
              </div>

              <div className="flex-1 max-h-[520px] overflow-y-auto divide-y divide-slate-100">
                {filteredStudentReports.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No paid student complaints or errors match the current filter.
                  </div>
                ) : (
                  filteredStudentReports.map((rep) => {
                    const isSelected = activeReport?.id === rep.id;
                    return (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => setSelectedReportId(rep.id)}
                        className={`w-full text-left p-4 transition-colors cursor-pointer ${
                          isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-blue-700 truncate">
                            {REPORT_TYPE_LABELS[rep.reportType] || rep.reportType}
                          </span>
                          <span
                            className={`text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${
                              rep.status === 'resolved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : rep.status === 'in_review'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {rep.status === 'resolved'
                              ? 'Resolved'
                              : rep.status === 'in_review'
                              ? 'In Review'
                              : 'Open'}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 truncate mt-1">
                          {rep.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {rep.studentName} · {rep.studentEmail}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Selected Report Inspection & Resolution */}
            <div className="lg:col-span-7 flex flex-col">
              {!activeReport ? (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-500">
                  <FileWarning className="w-9 h-9 text-slate-300 mb-2" />
                  <p className="text-sm font-medium text-slate-700">
                    Select a complaint or error report
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm">
                    Inspect paid student complaints, mark issues In Review or Resolved, and write a fix note back to the student.
                  </p>
                </div>
              ) : (
                <div className="p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          <AlertTriangle className="w-3 h-3" />
                          <span>{REPORT_TYPE_LABELS[activeReport.reportType] || activeReport.reportType}</span>
                        </span>
                        {activeReport.subjectTitle && (
                          <span className="text-slate-600 font-medium">
                            Subject: {activeReport.subjectTitle}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mt-2">
                        {activeReport.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Reported by <strong className="text-slate-700">{activeReport.studentName}</strong> ({activeReport.studentEmail})
                      </p>
                    </div>

                    {confirmDeleteReportId === activeReport.id ? (
                      <div className="inline-flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteStudentReport(activeReport.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReportId(null)}
                          className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteReportId(activeReport.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <p className="text-xs font-semibold text-slate-600 mb-1">
                      Student Complaint / Error Details
                    </p>
                    <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {activeReport.description}
                    </p>
                  </div>

                  <form onSubmit={handleSaveReportUpdate} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Resolution Status
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        {(
                          [
                            { id: 'open', label: 'Open', icon: MessageSquare },
                            { id: 'in_review', label: 'In Review', icon: Clock },
                            { id: 'resolved', label: 'Resolved', icon: CheckCircle2 },
                          ] as const
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const active = reportStatusDraft === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setReportStatusDraft(opt.id)}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Admin Fix / Response Note (Visible to Student)
                      </label>
                      <textarea
                        rows={3}
                        value={reportAdminNoteDraft}
                        onChange={(e) => setReportAdminNoteDraft(e.target.value)}
                        maxLength={FIELD_LIMITS.reportAdminNote.max}
                        placeholder="Write how the error was fixed or reply to the student's complaint..."
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isUpdatingReport}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>{isUpdatingReport ? 'Saving Update...' : 'Save Status & Response'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: VIDYA AI DOUBT CLEARANCE */}
      {activeTab === 'tutor' && (
        <StudyAssistant
          subjects={
            sortedSubjects.length > 0
              ? sortedSubjects
              : DEFAULT_SSLC_SUBJECTS.map((seed) => ({
                  ...seed,
                  createdBy: 'system',
                }))
          }
          classes={classes.filter((c) => c.status === 'published')}
        />
      )}

      {/* Video Preview Modal */}
      {previewLesson && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Class Video Preview"
        >
          <div className="max-w-3xl w-full max-h-[90vh] overflow-y-auto bg-white rounded-xl shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <p className="text-sm font-semibold text-slate-900 truncate">
                Admin Video Preview — {previewLesson.title}
              </p>
              <button
                type="button"
                onClick={() => setPreviewLesson(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4">
              <VideoPlayer
                lesson={previewLesson}
                isCompleted={false}
                hasPrev={false}
                hasNext={false}
                onPrev={() => {}}
                onNext={() => {}}
                readOnly
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
