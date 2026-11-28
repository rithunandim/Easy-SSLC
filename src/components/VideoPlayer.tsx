import React from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ExternalLink,
  FileText,
  PlaySquare,
} from 'lucide-react';
import type { ClassLesson } from '../types';
import { parseVideoUrl } from '../data/sslcSubjects';

interface VideoPlayerProps {
  lesson: ClassLesson;
  isCompleted: boolean;
  onToggleComplete?: () => void;
  isUpdatingProgress?: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  readOnly?: boolean;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  lesson,
  isCompleted,
  onToggleComplete,
  isUpdatingProgress = false,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  readOnly = false,
}) => {
  const parsed = parseVideoUrl(lesson.videoUrl);

  return (
    <div className="glass-panel rounded-2xl overflow-hidden">
      {/* Video Stage */}
      <div className="relative aspect-video bg-slate-900 w-full">
        {parsed.type === 'iframe' ? (
          <iframe
            key={parsed.src}
            src={parsed.src}
            title={lesson.title}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ) : parsed.type === 'video' ? (
          <video
            key={parsed.src}
            src={parsed.src}
            controls
            controlsList="nodownload"
            className="w-full h-full object-contain bg-black"
          >
            Your browser does not support video playback.
          </video>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-center p-8 text-slate-300">
            <PlaySquare className="w-10 h-10 text-slate-400 mb-3" />
            <p className="text-base font-medium text-white mb-1">
              Video stream unavailable for inline embed
            </p>
            <p className="text-sm text-slate-400 max-w-md mb-4">
              The URL format for this class could not be embedded directly. You can open the video link in a new tab if provided by your instructor.
            </p>
            {lesson.videoUrl.startsWith('http') && (
              <a
                href={lesson.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] transition-colors"
              >
                Open Video Source
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Lesson Controls & Details */}
      <div className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-white/55">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span>{lesson.subjectTitle}</span>
              <span aria-hidden="true">·</span>
              <span>
                Chapter {lesson.chapterNumber}: {lesson.chapterTitle}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{lesson.duration}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-slate-800 leading-snug">
              {lesson.title}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Instructor: <span className="font-medium text-slate-800">{lesson.instructor}</span>
              <span className="mx-2 text-slate-400" aria-hidden="true">|</span>
              <span>Source: {parsed.provider}</span>
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!readOnly && onToggleComplete && (
              <button
                type="button"
                disabled={isUpdatingProgress}
                onClick={onToggleComplete}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                  isCompleted
                    ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200/80 hover:bg-emerald-100'
                    : 'bg-[#2c5ea8] text-slate-50 hover:bg-[#234d8c]'
                }`}
              >
                {isCompleted ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Completed</span>
                  </>
                ) : (
                  <>
                    <Circle className="w-4 h-4 shrink-0" />
                    <span>Mark Completed</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Description & Notes */}
        <div className="pt-5 space-y-4">
          {lesson.description ? (
            <div>
              <h3 className="text-sm font-semibold text-slate-800 mb-1.5">Lesson Overview</h3>
              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {lesson.description}
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Watch the complete class above and mark it completed to track your SSLC syllabus progress.
            </p>
          )}

          {lesson.notesUrl && (
            <div className="pt-2">
              <a
                href={lesson.notesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 glass-subsurface rounded-xl hover:bg-white/60 transition-colors"
              >
                <FileText className="w-4 h-4 text-[#2c5ea8] shrink-0" />
                <span>Open Study Notes / PDF</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </a>
            </div>
          )}
        </div>

        {/* Previous / Next Navigation */}
        <div className="flex items-center justify-between gap-4 pt-6 mt-6 border-t border-white/55">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 glass-subsurface rounded-xl hover:bg-white/60 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous Class</span>
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 glass-subsurface rounded-xl hover:bg-white/60 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Next Class</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
