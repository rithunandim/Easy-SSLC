import React, { useState } from 'react';
import { ArrowRight, BookOpenCheck, GraduationCap, PlayCircle, ShieldCheck } from 'lucide-react';
import { DEFAULT_SSLC_SUBJECTS, HERO_IMAGE_PATH } from '../data/sslcSubjects';
import { SubjectIconTile } from './SubjectVisual';

interface LandingViewProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  authError: string | null;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onSignIn,
  isSigningIn,
  authError,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div>
      {/* Hero Section */}
      <section id="overview" className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-10 pb-12 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Hero Copy & Login Card */}
          <div className="lg:col-span-7 flex flex-col justify-between glass-panel rounded-2xl p-8 sm:p-10">
            <div>
              <p className="text-sm font-medium text-[#255296] mb-3">
                Kerala Class 10 SSLC · ഈസി എസ്എസ്എൽസി
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-slate-800 leading-[1.15] tracking-tight mb-4">
                Structured Class 10 video lessons for every core SSLC subject
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-2xl mb-8">
                Master Mathematics, Science, Social Science, English, and Malayalam First Language with chapter-by-chapter recorded classes, study notes, and progress tracking.
              </p>
            </div>

            {/* Login Section */}
            <div id="login-section" className="glass-subsurface rounded-2xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-800">
                    Sign in to check your batch access
                  </h2>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Sign in with Google. Students whose Gmail ID is approved by the admin can enter the classroom immediately — or message us in Contact Us to activate access.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={onSignIn}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[0_3px_12px_-2px_rgba(44,94,168,0.35)]"
                >
                  <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
              {authError && (
                <p className="mt-3 text-sm text-red-800 bg-red-100/80 border border-red-200/80 rounded-xl px-3.5 py-2">
                  {authError}
                </p>
              )}
            </div>
          </div>

          {/* Right Hero Visual */}
          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden glass-panel min-h-[280px]">
            {!heroImgFailed ? (
              <img
                src={HERO_IMAGE_PATH}
                alt="Class 10 student studying physics and mathematics at a desk"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full lg:h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-200/70 to-blue-100/60">
                <GraduationCap className="w-14 h-14 text-[#2c5ea8] mb-3" />
                <p className="font-display text-lg font-semibold text-slate-800">Easy SSLC Classroom</p>
                <p className="text-sm text-slate-600 mt-1">Class 10 Core Subjects</p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/20 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 text-white">
              <p className="text-xs font-medium text-slate-200 mb-1">
                Student & Admin Platform
              </p>
              <p className="text-base font-semibold leading-snug">
                Learn at your own pace with chapter-wise classes and downloadable notes.
              </p>
            </div>
          </div>
        </div>

        {/* 4-Column Metric Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
          <div className="glass-panel rounded-2xl p-5">
            <p className="font-mono-num text-2xl font-bold text-slate-800">08</p>
            <p className="text-sm font-medium text-slate-700 mt-1">Core SSLC Subjects</p>
            <p className="text-xs text-slate-500 mt-0.5">Excludes Second Language & IT</p>
          </div>
          <div className="glass-panel rounded-2xl p-5">
            <p className="font-mono-num text-2xl font-bold text-slate-800">80</p>
            <p className="text-sm font-medium text-slate-700 mt-1">SCERT Syllabus Chapters</p>
            <p className="text-xs text-slate-500 mt-0.5">Part 1, Part 2 & Units</p>
          </div>
          <div className="glass-panel rounded-2xl p-5">
            <p className="font-mono-num text-2xl font-bold text-slate-800">2 Views</p>
            <p className="text-sm font-medium text-slate-700 mt-1">Student & Admin Consoles</p>
            <p className="text-xs text-slate-500 mt-0.5">Role-verified workspaces</p>
          </div>
          <div className="glass-panel rounded-2xl p-5">
            <p className="font-mono-num text-2xl font-bold text-slate-800">1 Device</p>
            <p className="text-sm font-medium text-slate-700 mt-1">Gmail Verified Access</p>
            <p className="text-xs text-slate-500 mt-0.5">Admin-approved · 1 device at a time</p>
          </div>
        </div>
      </section>

      {/* Core Subjects Catalog Preview (Small Frosted Icons, No Photos) */}
      <section id="subjects" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 border-t border-white/55">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-800">
              Class 10 SSLC Subjects
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-1.5 max-w-2xl">
              Covering all core SSLC subjects taught in Class 10. Second Language and IT are intentionally excluded as configured.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#255296] hover:text-[#1d4077] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Sign in to open classes</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {DEFAULT_SSLC_SUBJECTS.map((subject) => (
            <div
              key={subject.id}
              className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <SubjectIconTile
                    subjectId={subject.id}
                    category={subject.category}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500 truncate">{subject.malayalamTitle}</p>
                    <h3 className="text-base font-semibold text-slate-800 leading-snug mt-0.5">
                      {subject.title}
                    </h3>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                  {subject.description}
                </p>
              </div>
              <div className="pt-3 border-t border-white/55 flex items-center justify-between text-xs">
                <span className="font-mono-num text-slate-600">{subject.chapterCount} Chapters</span>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="font-semibold text-[#255296] hover:text-[#1d4077] cursor-pointer"
                >
                  Open Chapters
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How the Two Interfaces Work */}
      <section id="interfaces" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 border-t border-white/55">
        <h2 className="text-2xl font-bold text-slate-800 mb-6">
          Built for Students and Course Administrators
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-panel rounded-2xl p-6">
            <PlayCircle className="w-6 h-6 text-[#2c5ea8] mb-3" />
            <h3 className="text-base font-semibold text-slate-800 mb-1.5">
              Distraction-Free Classroom
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Students browse their 8 SSLC subjects, pick chapters cleanly, watch recorded classes, and open attached study notes.
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-6">
            <BookOpenCheck className="w-6 h-6 text-[#2c5ea8] mb-3" />
            <h3 className="text-base font-semibold text-slate-800 mb-1.5">
              Syllabus Progress Tracking
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Each student can mark completed classes to track real chapter-by-chapter readiness across all Class 10 subjects.
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-6">
            <ShieldCheck className="w-6 h-6 text-[#2c5ea8] mb-3" />
            <h3 className="text-base font-semibold text-slate-800 mb-1.5">
              Dedicated Admin Console
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Administrators upload video class links, organize chapters, manage subjects, publish or draft lessons, and oversee student access.
            </p>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-white/55 glass-topbar mt-8">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <p>Easy SSLC · Class 10 Kerala Syllabus Learning Platform</p>
          <p>Student Classroom & Admin Management Portal</p>
        </div>
      </footer>
    </div>
  );
};
