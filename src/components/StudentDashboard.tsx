import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Play,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ClassLesson,
  ContactSettings,
  StudentProgress,
  StudentReport,
  Subject,
  SubjectCategory,
  SupportThread,
  UserProfile,
} from '../types';
import { DEFAULT_SSLC_SUBJECTS, SSLC_SUBJECT_CHAPTERS } from '../data/sslcSubjects';
import { EasySSLCBrandLogo, SubjectIcon, SubjectIconTile } from './SubjectVisual';
import { VideoPlayer } from './VideoPlayer';
import { StudyAssistant } from './StudyAssistant';
import { ContactSupportView } from './ContactSupportView';
import { StudentReportsView } from './StudentReportsView';

export type StudentTab = 'subjects' | 'classroom' | 'progress' | 'tutor' | 'reports' | 'support';

interface StudentDashboardProps {
  userProfile: UserProfile | null;
  userId: string;
  userEmail: string;
  subjects: Subject[];
  classes: ClassLesson[];
  progressMap: Record<string, StudentProgress>;
  contactSettings: ContactSettings | null;
  supportThread: SupportThread | null;
  studentReports: StudentReport[];
  activeTab: StudentTab;
  onTabChange: (tab: StudentTab) => void;
  isAdminPreview?: boolean;
  onExitPreview?: () => void;
}

const CATEGORIES: ('All' | SubjectCategory)[] = [
  'All',
  'Mathematics',
  'Science',
  'Humanities',
  'Language',
];

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  userProfile,
  userId,
  userEmail,
  subjects,
  classes,
  progressMap,
  contactSettings,
  supportThread,
  studentReports,
  activeTab,
  onTabChange,
  isAdminPreview = false,
  onExitPreview,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | SubjectCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [classroomStep, setClassroomStep] = useState<'chapters' | 'player'>('chapters');
  const [selectedChapterNumber, setSelectedChapterNumber] = useState<number | null>(null);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [playlistSearch, setPlaylistSearch] = useState('');
  const [updatingProgressId, setUpdatingProgressId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const isSuspended = !isAdminPreview && userProfile?.accessStatus === 'suspended';

  // Use Firestore active subjects, or fall back to static SSLC preview cards if admin hasn't seeded yet
  const displaySubjects: Subject[] = useMemo(() => {
    const active = subjects.filter((s) => s.isActive);
    if (active.length > 0) {
      return [...active].sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return DEFAULT_SSLC_SUBJECTS.map((seed) => ({
      ...seed,
      createdBy: 'system',
    }));
  }, [subjects]);

  const publishedClasses = useMemo(
    () =>
      classes
        .filter((c) => c.status === 'published')
        .sort((a, b) => {
          if (a.chapterNumber !== b.chapterNumber) {
            return a.chapterNumber - b.chapterNumber;
          }
          return a.lessonOrder - b.lessonOrder;
        }),
    [classes]
  );

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displaySubjects.filter((subj) => {
      const matchesCat = selectedCategory === 'All' || subj.category === selectedCategory;
      const matchesSearch =
        !q ||
        subj.title.toLowerCase().includes(q) ||
        subj.malayalamTitle.toLowerCase().includes(q) ||
        subj.description.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [displaySubjects, selectedCategory, searchQuery]);

  const activeSubjectId =
    selectedSubjectId && displaySubjects.some((s) => s.id === selectedSubjectId)
      ? selectedSubjectId
      : displaySubjects[0]?.id || '';

  const activeSubject = displaySubjects.find((s) => s.id === activeSubjectId) || null;

  const subjectClasses = useMemo(
    () => publishedClasses.filter((c) => c.subjectId === activeSubjectId),
    [publishedClasses, activeSubjectId]
  );

  // Merge SCERT SSLC syllabus chapters with any custom chapters uploaded by Admin
  const subjectChapters = useMemo(() => {
    const map = new Map<
      number,
      { chapterNumber: number; chapterTitle: string; sectionLabel: string; lessons: ClassLesson[] }
    >();

    const seeded = SSLC_SUBJECT_CHAPTERS[activeSubjectId] || [];
    for (const ch of seeded) {
      map.set(ch.chapterNumber, {
        chapterNumber: ch.chapterNumber,
        chapterTitle: ch.chapterTitle,
        sectionLabel: ch.sectionLabel,
        lessons: [],
      });
    }

    for (const lesson of subjectClasses) {
      const existing = map.get(lesson.chapterNumber);
      if (existing) {
        existing.lessons.push(lesson);
        if (lesson.chapterTitle) {
          existing.chapterTitle = lesson.chapterTitle;
        }
      } else {
        map.set(lesson.chapterNumber, {
          chapterNumber: lesson.chapterNumber,
          chapterTitle: lesson.chapterTitle,
          sectionLabel: 'Additional Chapters',
          lessons: [lesson],
        });
      }
    }

    // Fallback generic chapters if admin added a custom subject with chapterCount
    if (map.size === 0 && activeSubject && activeSubject.chapterCount > 0) {
      for (let i = 1; i <= Math.min(activeSubject.chapterCount, 20); i++) {
        map.set(i, {
          chapterNumber: i,
          chapterTitle: `${activeSubject.title} Unit ${i}`,
          sectionLabel: 'Chapters',
          lessons: [],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.chapterNumber - b.chapterNumber);
  }, [activeSubjectId, activeSubject, subjectClasses]);

  const subjectChapterSections = useMemo(() => {
    const sections: {
      sectionLabel: string;
      chapters: typeof subjectChapters;
    }[] = [];
    for (const ch of subjectChapters) {
      const last = sections[sections.length - 1];
      if (last && last.sectionLabel === ch.sectionLabel) {
        last.chapters.push(ch);
      } else {
        sections.push({ sectionLabel: ch.sectionLabel, chapters: [ch] });
      }
    }
    return sections;
  }, [subjectChapters]);

  const selectedChapterEntry = useMemo(
    () =>
      selectedChapterNumber !== null
        ? subjectChapters.find((c) => c.chapterNumber === selectedChapterNumber) || null
        : null,
    [subjectChapters, selectedChapterNumber]
  );

  const playerScopeClasses = useMemo(() => {
    if (selectedChapterNumber !== null) {
      return subjectClasses.filter((c) => c.chapterNumber === selectedChapterNumber);
    }
    return subjectClasses;
  }, [subjectClasses, selectedChapterNumber]);

  const filteredPlaylistClasses = useMemo(() => {
    const q = playlistSearch.trim().toLowerCase();
    if (!q) return playerScopeClasses;
    return playerScopeClasses.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.chapterTitle.toLowerCase().includes(q) ||
        c.instructor.toLowerCase().includes(q)
    );
  }, [playerScopeClasses, playlistSearch]);

  const activeClassIndex = useMemo(() => {
    if (playerScopeClasses.length === 0) return -1;
    const foundIdx = playerScopeClasses.findIndex((c) => c.id === selectedClassId);
    return foundIdx >= 0 ? foundIdx : 0;
  }, [playerScopeClasses, selectedClassId]);

  const activeLesson = activeClassIndex >= 0 ? playerScopeClasses[activeClassIndex] : null;

  const completedCount = useMemo(
    () =>
      publishedClasses.filter((c) => progressMap[`${userId}_${c.id}`]?.completed).length,
    [publishedClasses, progressMap, userId]
  );

  const overallPercent =
    publishedClasses.length > 0
      ? Math.round((completedCount / publishedClasses.length) * 100)
      : 0;

  // Group classes by chapter for playlist
  const chaptersGrouped = useMemo(() => {
    const map = new Map<
      string,
      { chapterNumber: number; chapterTitle: string; lessons: ClassLesson[] }
    >();
    for (const lesson of filteredPlaylistClasses) {
      const key = `${lesson.chapterNumber}::${lesson.chapterTitle}`;
      if (!map.has(key)) {
        map.set(key, {
          chapterNumber: lesson.chapterNumber,
          chapterTitle: lesson.chapterTitle,
          lessons: [],
        });
      }
      map.get(key)!.lessons.push(lesson);
    }
    return Array.from(map.values()).sort((a, b) => a.chapterNumber - b.chapterNumber);
  }, [filteredPlaylistClasses]);

  const handleOpenSubject = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setSelectedChapterNumber(null);
    setClassroomStep('chapters');
    setSelectedClassId('');
    setPlaylistSearch('');
    onTabChange('classroom');
  };

  const handleOpenChapter = (chapterNumber: number) => {
    setSelectedChapterNumber(chapterNumber);
    const firstInChapter = subjectClasses.find((c) => c.chapterNumber === chapterNumber);
    setSelectedClassId(firstInChapter ? firstInChapter.id : '');
    setPlaylistSearch('');
    setClassroomStep('player');
  };

  const handleToggleComplete = async (lesson: ClassLesson) => {
    if (isSuspended) return;
    const progressId = `${userId}_${lesson.id}`;
    const current = Boolean(progressMap[progressId]?.completed);
    setUpdatingProgressId(lesson.id);
    setFeedbackMsg(null);
    try {
      await setDoc(doc(db, 'progress', progressId), {
        userId,
        classId: lesson.id,
        subjectId: lesson.subjectId,
        completed: !current,
        completedAt: serverTimestamp(),
      });
    } catch (error) {
      setFeedbackMsg('Could not update class progress. Please try again.');
      handleFirestoreError(error, OperationType.WRITE, `progress/${progressId}`);
    } finally {
      setUpdatingProgressId(null);
    }
  };

  if (isSuspended) {
    return (
      <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-16">
        <div className="glass-panel rounded-2xl p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-red-600 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-800 mb-2">
            Student Account Suspended
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Your access to Easy SSLC classes has been temporarily paused by the administrator. Please contact your batch coordinator to restore access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8">
      {/* Workspace Header Strip with Student Logo beside Easy SSLC Heading */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-7 border-b border-white/55">
        <div className="flex items-center gap-3.5 min-w-0">
          {userProfile?.photoURL && !avatarFailed ? (
            <img
              src={userProfile.photoURL}
              alt={`${userProfile.displayName || 'Student'} logo`}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-11 h-11 rounded-2xl object-cover border border-white/80 shadow-[0_4px_12px_-3px_rgba(15,23,42,0.16)] shrink-0"
            />
          ) : (
            <EasySSLCBrandLogo className="w-11 h-11 rounded-2xl" />
          )}

          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-600 truncate">
              Student Workspace · {userProfile?.displayName || 'SSLC Student'}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-800 mt-0.5 truncate">
              {activeTab === 'subjects' && 'Easy SSLC · Class 10 Subjects'}
              {activeTab === 'classroom' &&
                (activeSubject
                  ? `${activeSubject.title} · ${
                      classroomStep === 'chapters'
                        ? 'Chapters'
                        : selectedChapterEntry
                        ? `Chapter ${selectedChapterEntry.chapterNumber}`
                        : 'Classroom'
                    }`
                  : 'Classroom')}
              {activeTab === 'progress' && 'Easy SSLC · My Study Progress'}
              {activeTab === 'tutor' && 'Vidya AI · Doubt Clearance (സംശയനിവാരണം)'}
              {activeTab === 'reports' && 'Complaints & Error Reporting'}
              {activeTab === 'support' && 'Contact Us'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented Frosted Glass Tab Switcher */}
          <div className="flex items-center gap-1 p-1 glass-subsurface rounded-xl overflow-x-auto">
            <button
              type="button"
              onClick={() => onTabChange('subjects')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'subjects'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Subjects
            </button>
            <button
              type="button"
              onClick={() => {
                setClassroomStep('chapters');
                setSelectedChapterNumber(null);
                onTabChange('classroom');
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'classroom'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Watch Classes
            </button>
            <button
              type="button"
              onClick={() => onTabChange('progress')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'progress'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Progress
            </button>
            <button
              type="button"
              onClick={() => onTabChange('tutor')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'tutor'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Vidya AI
            </button>
            <button
              type="button"
              onClick={() => onTabChange('reports')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'reports'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Complaints &amp; Errors
            </button>
            <button
              type="button"
              onClick={() => onTabChange('support')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'support'
                  ? 'glass-tab-active text-slate-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Contact Us
            </button>
          </div>

          {isAdminPreview && onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#255296] glass-panel rounded-xl hover:bg-white/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Admin Console</span>
            </button>
          )}
        </div>
      </div>

      {feedbackMsg && (
        <div className="mb-6 bg-red-100/70 backdrop-blur-md border border-red-200/80 text-red-800 text-sm rounded-xl px-4 py-3">
          {feedbackMsg}
        </div>
      )}

      {/* TAB 1: SUBJECTS CATALOG + SEPARATE OVERVIEW SECTION */}
      {activeTab === 'subjects' && (
        <div className="space-y-10">
          {/* Primary Section: 8 Core SSLC Subjects with Small Frosted Icons */}
          <section aria-label="Course Subjects" className="space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-1 p-1 glass-subsurface rounded-xl overflow-x-auto">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCategory === cat
                        ? 'glass-tab-active text-slate-800'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search subjects..."
                  aria-label="Search SSLC subjects"
                  className="w-full pl-9 pr-4 py-2 text-sm glass-panel rounded-xl text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
                />
              </div>
            </div>

            {filteredSubjects.length === 0 ? (
              <div className="glass-panel rounded-2xl p-10 text-center">
                <p className="text-base font-medium text-slate-800">
                  No subjects match your filter
                </p>
                <p className="text-sm text-slate-600 mt-1">
                  Try clearing the search query or selecting All categories.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {filteredSubjects.map((subj) => {
                  const subjLessons = publishedClasses.filter((c) => c.subjectId === subj.id);
                  const subjDone = subjLessons.filter(
                    (c) => progressMap[`${userId}_${c.id}`]?.completed
                  ).length;
                  const subjPct =
                    subjLessons.length > 0
                      ? Math.round((subjDone / subjLessons.length) * 100)
                      : 0;

                  return (
                    <button
                      key={subj.id}
                      type="button"
                      onClick={() => handleOpenSubject(subj.id)}
                      className="text-left glass-panel-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer"
                    >
                      <div className="space-y-3">
                        {/* Small Frosted Icon + Subject Title (No Subject Photo Banner) */}
                        <div className="flex items-start gap-3">
                          <SubjectIconTile
                            subjectId={subj.id}
                            category={subj.category}
                            size="md"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-slate-500 truncate">
                              {subj.malayalamTitle}
                            </p>
                            <h2 className="text-base font-semibold text-slate-800 leading-snug mt-0.5">
                              {subj.title}
                            </h2>
                          </div>
                        </div>

                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                          {subj.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-white/55 flex items-center justify-between text-xs">
                        <span className="font-mono-num text-slate-600">
                          {SSLC_SUBJECT_CHAPTERS[subj.id]?.length || subj.chapterCount} Chapters ·{' '}
                          {subjLessons.length > 0
                            ? `${subjPct}% done`
                            : `${subjLessons.length} classes`}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#255296]">
                          <span>Chapters</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Separate Section: Course Subjects, Available Classes & Syllabus Completion */}
          <section
            aria-label="Course Overview and Syllabus Summary"
            className="pt-8 border-t border-white/55 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-800">
                Course Summary & Syllabus Completion
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Core subjects count, available recorded classes, and your overall SSLC progress.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="glass-panel rounded-2xl p-5">
                <p className="text-xs font-medium text-slate-600">Course Subjects</p>
                <p className="font-mono-num text-2xl font-bold text-slate-800 mt-1">
                  {displaySubjects.length}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Excludes Second Language & IT
                </p>
              </div>

              <div className="glass-panel rounded-2xl p-5">
                <p className="text-xs font-medium text-slate-600">Available Classes</p>
                <p className="font-mono-num text-2xl font-bold text-slate-800 mt-1">
                  {publishedClasses.length}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Ready to watch across chapters
                </p>
              </div>

              <div className="glass-panel rounded-2xl p-5">
                <p className="text-xs font-medium text-slate-600">Syllabus Completion</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <p className="font-mono-num text-2xl font-bold text-slate-800">
                    {overallPercent}%
                  </p>
                  <span className="font-mono-num text-xs text-slate-500">
                    ({completedCount}/{publishedClasses.length} classes)
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-300/60 rounded-full overflow-hidden mt-2.5">
                  <div
                    className="h-full bg-[#2c5ea8] transition-all duration-200"
                    style={{ width: `${overallPercent}%` }}
                  />
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: CLASSROOM (CHAPTERS LIST -> VIDEO STAGE) */}
      {activeTab === 'classroom' && (
        <div className="space-y-6">
          {/* Subject Quick Switcher */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {displaySubjects.map((subj) => {
              const isSelected = subj.id === activeSubjectId;
              const count = publishedClasses.filter((c) => c.subjectId === subj.id).length;
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => handleOpenSubject(subj.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#2c5ea8] text-slate-50 shadow-[0_3px_12px_-3px_rgba(44,94,168,0.4)]'
                      : 'glass-panel text-slate-700 hover:bg-white/60'
                  }`}
                >
                  <SubjectIcon subjectId={subj.id} category={subj.category} className="w-3.5 h-3.5" />
                  <span>{subj.title}</span>
                  <span
                    className={`font-mono-num ${
                      isSelected ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onTabChange('tutor')}
              className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#255296] glass-panel rounded-xl hover:bg-white/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Ask Vidya AI</span>
            </button>
          </div>

          {classroomStep === 'chapters' ? (
            /* STEP A: CLEAN CHAPTERS LIST WITH SMALL ICON + CHAPTER NAME ONLY */
            <div className="glass-panel rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/55">
                <div className="flex items-center gap-3">
                  {activeSubject && (
                    <SubjectIconTile
                      subjectId={activeSubject.id}
                      category={activeSubject.category}
                      size="md"
                    />
                  )}
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">
                      {activeSubject?.title || 'Subject'} · Chapters
                    </h2>
                    <p className="text-xs text-slate-600">
                      {activeSubject?.malayalamTitle} · Select any chapter to open classes
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onTabChange('subjects')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 glass-subsurface rounded-xl hover:bg-white/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>All Subjects</span>
                </button>
              </div>

              <div className="space-y-6">
                {subjectChapterSections.map((section) => (
                  <div key={section.sectionLabel} className="space-y-2.5">
                    <p className="text-xs font-semibold text-[#255296] px-1">
                      {section.sectionLabel}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {section.chapters.map((chapter) => {
                        const hasClasses = chapter.lessons.length > 0;
                        const allDone =
                          hasClasses &&
                          chapter.lessons.every(
                            (l) => progressMap[`${userId}_${l.id}`]?.completed
                          );

                        return (
                          <button
                            key={chapter.chapterNumber}
                            type="button"
                            onClick={() => handleOpenChapter(chapter.chapterNumber)}
                            className="glass-panel-interactive rounded-xl px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-lg flex items-center justify-center border shrink-0 ${
                                  allDone
                                    ? 'bg-emerald-100/80 border-white/80 text-emerald-700'
                                    : hasClasses
                                    ? 'bg-[#dce6f5]/85 border-white/80 text-[#255296]'
                                    : 'glass-subsurface text-slate-500'
                                }`}
                                aria-hidden="true"
                              >
                                {allDone ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <BookOpen className="w-3.5 h-3.5" />
                                )}
                              </span>

                              <span className="min-w-0 truncate text-sm font-medium text-slate-800">
                                Chapter {chapter.chapterNumber} · {chapter.chapterTitle}
                              </span>
                            </div>

                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* STEP B: CHAPTER VIDEO PLAYER & COMPACT PLAYLIST */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setClassroomStep('chapters');
                    setSelectedChapterNumber(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 glass-panel rounded-xl hover:bg-white/60 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to {activeSubject?.title || 'Subject'} Chapters</span>
                </button>

                {selectedChapterEntry && (
                  <span className="text-xs font-medium text-slate-600">
                    Chapter {selectedChapterEntry.chapterNumber} · {selectedChapterEntry.chapterTitle}
                  </span>
                )}
              </div>

              {playerScopeClasses.length === 0 ? (
                <div className="glass-panel rounded-2xl p-10 text-center">
                  <div className="w-10 h-10 rounded-xl glass-subsurface flex items-center justify-center mx-auto mb-3 text-slate-500">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-semibold text-slate-800">
                    {selectedChapterEntry
                      ? `Chapter ${selectedChapterEntry.chapterNumber}: ${selectedChapterEntry.chapterTitle}`
                      : activeSubject?.title || 'This Chapter'}
                  </h2>
                  <p className="text-sm text-slate-600 max-w-md mx-auto mt-1.5">
                    Video classes for this chapter have not been uploaded yet. Pick another chapter or ask a study question in the Doubt Section.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
                    <button
                      type="button"
                      onClick={() => {
                        setClassroomStep('chapters');
                        setSelectedChapterNumber(null);
                      }}
                      className="px-4 py-2 text-xs font-medium text-slate-700 glass-subsurface rounded-xl hover:bg-white/60 transition-colors cursor-pointer"
                    >
                      View All Chapters
                    </button>
                    <button
                      type="button"
                      onClick={() => onTabChange('tutor')}
                      className="px-4 py-2 text-xs font-semibold text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] transition-colors cursor-pointer"
                    >
                      Open Vidya AI
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left 65-70%: Interactive Video Stage */}
                  <div className="lg:col-span-8">
                    {activeLesson && (
                      <VideoPlayer
                        lesson={activeLesson}
                        isCompleted={Boolean(
                          progressMap[`${userId}_${activeLesson.id}`]?.completed
                        )}
                        onToggleComplete={() => handleToggleComplete(activeLesson)}
                        isUpdatingProgress={updatingProgressId === activeLesson.id}
                        hasPrev={activeClassIndex > 0}
                        hasNext={activeClassIndex < playerScopeClasses.length - 1}
                        onPrev={() => {
                          if (activeClassIndex > 0) {
                            setSelectedClassId(playerScopeClasses[activeClassIndex - 1].id);
                          }
                        }}
                        onNext={() => {
                          if (activeClassIndex < playerScopeClasses.length - 1) {
                            setSelectedClassId(playerScopeClasses[activeClassIndex + 1].id);
                          }
                        }}
                        readOnly={isAdminPreview}
                      />
                    )}
                  </div>

                  {/* Right 30-35%: Compact Chapter Playlist */}
                  <aside className="lg:col-span-4 glass-panel rounded-2xl overflow-hidden">
                    <div className="p-4 border-b border-white/55">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <h2 className="text-sm font-semibold text-slate-800">
                          Chapter Lessons
                        </h2>
                        <span className="font-mono-num text-xs text-slate-500">
                          {playerScopeClasses.length}{' '}
                          {playerScopeClasses.length === 1 ? 'Class' : 'Classes'}
                        </span>
                      </div>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={playlistSearch}
                          onChange={(e) => setPlaylistSearch(e.target.value)}
                          placeholder="Filter classes..."
                          aria-label="Filter playlist"
                          className="w-full pl-8 pr-3 py-1.5 text-xs glass-subsurface rounded-lg text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2c5ea8]/40"
                        />
                      </div>
                    </div>

                    <div className="max-h-[560px] overflow-y-auto divide-y divide-white/45">
                      {chaptersGrouped.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          No classes match "{playlistSearch}".
                        </div>
                      ) : (
                        chaptersGrouped.map((group) => (
                          <div key={`${group.chapterNumber}-${group.chapterTitle}`} className="py-1.5">
                            <div className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-200/35">
                              Chapter {group.chapterNumber}: {group.chapterTitle}
                            </div>
                            <div className="divide-y divide-white/40">
                              {group.lessons.map((lesson) => {
                                const isCurrent = activeLesson?.id === lesson.id;
                                const isDone = Boolean(
                                  progressMap[`${userId}_${lesson.id}`]?.completed
                                );
                                return (
                                  <button
                                    key={lesson.id}
                                    type="button"
                                    onClick={() => setSelectedClassId(lesson.id)}
                                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                                      isCurrent
                                        ? 'bg-[#dce6f5]/75 text-slate-900'
                                        : 'hover:bg-white/40 text-slate-800'
                                    }`}
                                  >
                                    <span className="mt-0.5 shrink-0">
                                      {isDone ? (
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                      ) : isCurrent ? (
                                        <Play className="w-4 h-4 text-[#2c5ea8]" />
                                      ) : (
                                        <Circle className="w-4 h-4 text-slate-400" />
                                      )}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block text-sm font-medium leading-snug">
                                        {lesson.title}
                                      </span>
                                      <span className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                                        <Clock className="w-3 h-3 shrink-0" />
                                        <span className="font-mono-num">{lesson.duration}</span>
                                        {lesson.isFreePreview && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span>Free Preview</span>
                                          </>
                                        )}
                                      </span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </aside>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PROGRESS */}
      {activeTab === 'progress' && (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-white/55 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-800">
                Subject-wise Completion Breakdown
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Track completed classes across all 8 Class 10 SSLC subjects.
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="font-mono-num text-2xl font-bold text-slate-800">
                {overallPercent}%
              </p>
              <p className="font-mono-num text-xs text-slate-600">
                {completedCount} of {publishedClasses.length} classes completed
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/55 bg-slate-200/35 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-6">Subject</th>
                  <th className="py-3.5 px-4">Malayalam Name</th>
                  <th className="py-3.5 px-4 text-right">Published</th>
                  <th className="py-3.5 px-4 text-right">Completed</th>
                  <th className="py-3.5 px-4 w-44">Progress</th>
                  <th className="py-3.5 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/45 text-sm">
                {displaySubjects.map((subj) => {
                  const list = publishedClasses.filter((c) => c.subjectId === subj.id);
                  const done = list.filter(
                    (c) => progressMap[`${userId}_${c.id}`]?.completed
                  ).length;
                  const pct = list.length > 0 ? Math.round((done / list.length) * 100) : 0;

                  return (
                    <tr key={subj.id} className="hover:bg-white/35 transition-colors">
                      <td className="py-4 px-6 font-medium text-slate-800">
                        <div className="flex items-center gap-2.5">
                          <SubjectIconTile
                            subjectId={subj.id}
                            category={subj.category}
                            size="sm"
                          />
                          <span>{subj.title}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-slate-600">{subj.malayalamTitle}</td>
                      <td className="py-4 px-4 text-right font-mono-num text-slate-700">
                        {list.length}
                      </td>
                      <td className="py-4 px-4 text-right font-mono-num text-slate-700">
                        {done}
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-1.5 bg-slate-300/60 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#2c5ea8]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono-num text-xs text-slate-600 w-9 text-right">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenSubject(subj.id)}
                          className="text-xs font-semibold text-[#255296] hover:text-[#1d4077] cursor-pointer"
                        >
                          Open Chapters
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AI STUDY TUTOR & LIVE VOICE */}
      {activeTab === 'tutor' && (
        <StudyAssistant
          subjects={displaySubjects}
          classes={publishedClasses}
          initialSubjectTitle={activeSubject?.title || 'all'}
        />
      )}

      {/* TAB 5: PAID STUDENT COMPLAINTS & ERROR REPORTING */}
      {activeTab === 'reports' && (
        <StudentReportsView
          userId={userId}
          userEmail={userEmail || userProfile?.email || ''}
          userName={userProfile?.displayName || 'SSLC Student'}
          subjects={displaySubjects}
          reports={studentReports}
        />
      )}

      {/* TAB 6: CONTACT US */}
      {activeTab === 'support' && (
        <ContactSupportView
          mode="student"
          userId={userId}
          userEmail={userEmail || userProfile?.email || ''}
          userName={userProfile?.displayName || 'SSLC Student'}
          enrollmentStatus="active"
          contactSettings={contactSettings}
          supportThread={supportThread}
        />
      )}
    </div>
  );
};
