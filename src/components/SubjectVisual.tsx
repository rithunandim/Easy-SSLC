import React from 'react';
import {
  Atom,
  BookOpen,
  Compass,
  Dna,
  FlaskConical,
  Globe2,
  Languages,
  Sigma,
} from 'lucide-react';
import type { SubjectCategory } from '../types';

export const EasySSLCBrandLogo: React.FC<{ className?: string }> = ({
  className = 'w-8 h-8',
}) => (
  <span
    className={`inline-flex items-center justify-center rounded-xl bg-gradient-to-br from-[#3468b8]/90 via-[#2a5496]/95 to-[#1f4074] border border-white/60 shadow-[0_3px_10px_-2px_rgba(31,64,116,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] shrink-0 ${className}`}
    aria-hidden="true"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-[58%] h-[58%] text-slate-50"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 4L3 8.5L12 13L21 8.5L12 4Z" />
      <path d="M6 10.5V16.2C6 17.5 8.7 19 12 19C15.3 19 18 17.5 18 16.2V10.5" />
      <path d="M21 9V14.5" />
    </svg>
  </span>
);

export const SubjectIcon: React.FC<{
  subjectId: string;
  category: SubjectCategory;
  className?: string;
}> = ({ subjectId, category, className = 'w-4 h-4' }) => {
  switch (subjectId) {
    case 'mathematics':
      return <Sigma className={className} />;
    case 'physics':
      return <Atom className={className} />;
    case 'chemistry':
      return <FlaskConical className={className} />;
    case 'biology':
      return <Dna className={className} />;
    case 'social-science-1':
      return <Compass className={className} />;
    case 'social-science-2':
      return <Globe2 className={className} />;
    case 'english':
      return <BookOpen className={className} />;
    case 'malayalam-first':
      return <Languages className={className} />;
    default:
      if (category === 'Mathematics') return <Sigma className={className} />;
      if (category === 'Science') return <Atom className={className} />;
      if (category === 'Humanities') return <Globe2 className={className} />;
      return <BookOpen className={className} />;
  }
};

function getSubjectTilePalette(subjectId: string, category: SubjectCategory): string {
  switch (subjectId) {
    case 'mathematics':
      return 'bg-[#dce6f5]/85 text-[#2b579a] border-white/75';
    case 'physics':
      return 'bg-[#dae9f2]/85 text-[#246082] border-white/75';
    case 'chemistry':
      return 'bg-[#d8ece9]/85 text-[#1f6a63] border-white/75';
    case 'biology':
      return 'bg-[#dcebdd]/85 text-[#2c6b3f] border-white/75';
    case 'social-science-1':
      return 'bg-[#ede5d8]/85 text-[#785426] border-white/75';
    case 'social-science-2':
      return 'bg-[#dce7ed]/85 text-[#2f5d74] border-white/75';
    case 'english':
      return 'bg-[#e3e1f1]/85 text-[#4a4387] border-white/75';
    case 'malayalam-first':
      return 'bg-[#ece1e6]/85 text-[#744056] border-white/75';
    default:
      if (category === 'Mathematics') return 'bg-[#dce6f5]/85 text-[#2b579a] border-white/75';
      if (category === 'Science') return 'bg-[#d8ece9]/85 text-[#1f6a63] border-white/75';
      if (category === 'Humanities') return 'bg-[#ede5d8]/85 text-[#785426] border-white/75';
      return 'bg-[#e3e1f1]/85 text-[#4a4387] border-white/75';
  }
}

export const SubjectIconTile: React.FC<{
  subjectId: string;
  category: SubjectCategory;
  size?: 'sm' | 'md';
}> = ({ subjectId, category, size = 'md' }) => {
  const palette = getSubjectTilePalette(subjectId, category);
  const sizeClass = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-10 h-10 rounded-xl';
  const iconClass = size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]';

  return (
    <span
      className={`inline-flex items-center justify-center border shadow-[0_2px_8px_-2px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.8)] shrink-0 ${sizeClass} ${palette}`}
      aria-hidden="true"
    >
      <SubjectIcon subjectId={subjectId} category={category} className={iconClass} />
    </span>
  );
};
