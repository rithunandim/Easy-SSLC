import type { SubjectCategory } from '../types';

export interface DefaultSubjectSeed {
  id: string;
  title: string;
  malayalamTitle: string;
  category: SubjectCategory;
  description: string;
  chapterCount: number;
  sortOrder: number;
  priceLabel: string;
  isActive: boolean;
}

export const HERO_IMAGE_PATH = '/src/assets/images/hero_sslc_learning_1795879238332.jpg';

export const CATEGORY_BANNER_PATHS: Record<SubjectCategory, string> = {
  Mathematics: '/src/assets/images/banner_mathematics_geometry_1795879239157.jpg',
  Science: '/src/assets/images/banner_science_lab_1795879238434.jpg',
  Humanities: '/src/assets/images/banner_humanities_language_1795879239328.jpg',
  Language: '/src/assets/images/banner_humanities_language_1795879239328.jpg',
};

/**
 * Kerala SSLC Class 10 Core Subjects
 * Excludes Second Language (Hindi/Arabic/Sanskrit/Urdu) and IT as requested.
 */
export const DEFAULT_SSLC_SUBJECTS: DefaultSubjectSeed[] = [
  {
    id: 'mathematics',
    title: 'Mathematics',
    malayalamTitle: 'ഗണിതം',
    category: 'Mathematics',
    description:
      'Part 1 (7 Chapters) & Part 2 (6 Chapters) — Arithmetic Sequences, Circles and Angles, Trigonometry, Coordinates, Tangents, Solids & Statistics.',
    chapterCount: 13,
    sortOrder: 1,
    priceLabel: 'Batch Included',
    isActive: true,
  },
  {
    id: 'physics',
    title: 'Physics',
    malayalamTitle: 'ഭൗതികശാസ്ത്രം',
    category: 'Science',
    description:
      'Part 1 (4 Chapters) & Part 2 (3 Chapters) — Sound Waves, Lenses, Colours & Vision, Magnetic Effect, Electric Energy, Induction & Mechanical Advantage.',
    chapterCount: 7,
    sortOrder: 2,
    priceLabel: 'Batch Included',
    isActive: true,
  },
  {
    id: 'chemistry',
    title: 'Chemistry',
    malayalamTitle: 'രസതന്ത്രം',
    category: 'Science',
    description:
      'Part 1 (4 Chapters) & Part 2 (3 Chapters) — Organic Nomenclature, Organic Reactions, Periodic Table, Gas Laws, Non-Metals, Electrochemistry & Metals.',
    chapterCount: 7,
    sortOrder: 3,
    priceLabel: 'Batch Included',
    isActive: true,
  },
  {
    id: 'biology',
    title: 'Biology',
    malayalamTitle: 'ജീവശാസ്ത്രം',
    category: 'Science',
    description:
      'Part 1 (3 Chapters) & Part 2 (3 Chapters) — Genetics of Life, Paths of Evolution, Behind Sensations, Chemoreception, Immunity & Biotechnology.',
    chapterCount: 6,
    sortOrder: 4,
    priceLabel: 'Batch Included',
    isActive: true,
  },
  {
    id: 'social-science-1',
    title: 'Social Science I (History & Civics)',
    malayalamTitle: 'സാമൂഹ്യശാസ്ത്രം I',
    category: 'Humanities',
    description:
      'Social Science I (9 Chapters across Part 1 & Part 2) — Humanism, Liberty, Sociological Imagination, Wealth, Democracy & Indian Social System.',
    chapterCount: 9,
    sortOrder: 5,
    priceLabel: 'Batch Included',
    isActive: true,
  },
  {
    id: 'social-science-2',
    title: 'Social Science II (Geography & Economics)',
    malayalamTitle: 'സാമൂഹ്യശാസ്ത്രം II',
    category: 'Humanities',
    description:
      'Social Science II (8 Chapters across Part 1 & Part 2) — Weather & Climate, Climatic Regions, Consumer Rights, Money & Economy, Sustainability.',
    chapterCount: 8,
    sortOrder: 6,
    priceLabel: 'Batch Included',
    isActive: true,
  },
  {
    id: 'english',
    title: 'English',
    malayalamTitle: 'ഇംഗ്ലീഷ്',
    category: 'Language',
    description:
      '5 Thematic Units (3 Lessons per Unit · 15 Lessons) — Trials and Triumphs, Paths to Progress, Trumpets of Change, Woodland Whispers & Songs of the Self.',
    chapterCount: 15,
    sortOrder: 7,
    priceLabel: 'Batch Included',
    isActive: true,
  },
  {
    id: 'malayalam-first',
    title: 'Malayalam I (കേരള പാഠാവലി)',
    malayalamTitle: 'മലയാളം I · കേരള പാഠാവലി',
    category: 'Language',
    description:
      '5 യൂണിറ്റുകളിലായി ആകെ 15 പാഠങ്ങൾ (ഓരോ യൂണിറ്റിലും 3 പാഠങ്ങൾ വീതം) — ഗദ്യം, കവിത, ആസ്വാദനം, ഭാഷാപഠനം.',
    chapterCount: 15,
    sortOrder: 8,
    priceLabel: 'Batch Included',
    isActive: true,
  },
];

export interface SubjectChapterSeed {
  chapterNumber: number;
  chapterTitle: string;
  sectionLabel: string;
}

export const SSLC_SUBJECT_CHAPTERS: Record<string, SubjectChapterSeed[]> = {
  mathematics: [
    { chapterNumber: 1, chapterTitle: 'Arithmetic Sequences', sectionLabel: 'Part 1 (Chapters 1–7)' },
    { chapterNumber: 2, chapterTitle: 'Circles and Angles', sectionLabel: 'Part 1 (Chapters 1–7)' },
    { chapterNumber: 3, chapterTitle: 'Arithmetic Sequences and Algebra', sectionLabel: 'Part 1 (Chapters 1–7)' },
    { chapterNumber: 4, chapterTitle: 'Mathematics of Chance', sectionLabel: 'Part 1 (Chapters 1–7)' },
    { chapterNumber: 5, chapterTitle: 'Second Degree Equations', sectionLabel: 'Part 1 (Chapters 1–7)' },
    { chapterNumber: 6, chapterTitle: 'Trigonometry', sectionLabel: 'Part 1 (Chapters 1–7)' },
    { chapterNumber: 7, chapterTitle: 'Coordinates', sectionLabel: 'Part 1 (Chapters 1–7)' },
    { chapterNumber: 8, chapterTitle: 'Tangents', sectionLabel: 'Part 2 (Chapters 8–13)' },
    { chapterNumber: 9, chapterTitle: 'Polynomials and Equations', sectionLabel: 'Part 2 (Chapters 8–13)' },
    { chapterNumber: 10, chapterTitle: 'Circles and Lines', sectionLabel: 'Part 2 (Chapters 8–13)' },
    { chapterNumber: 11, chapterTitle: 'Geometry and Algebra', sectionLabel: 'Part 2 (Chapters 8–13)' },
    { chapterNumber: 12, chapterTitle: 'Solids', sectionLabel: 'Part 2 (Chapters 8–13)' },
    { chapterNumber: 13, chapterTitle: 'Statistics', sectionLabel: 'Part 2 (Chapters 8–13)' },
  ],
  physics: [
    { chapterNumber: 1, chapterTitle: 'Sound Waves', sectionLabel: 'Part 1 (Chapters 1–4)' },
    { chapterNumber: 2, chapterTitle: 'Lenses', sectionLabel: 'Part 1 (Chapters 1–4)' },
    { chapterNumber: 3, chapterTitle: 'The World of Colours and Vision', sectionLabel: 'Part 1 (Chapters 1–4)' },
    { chapterNumber: 4, chapterTitle: 'Magnetic Effect of Electric Current', sectionLabel: 'Part 1 (Chapters 1–4)' },
    { chapterNumber: 5, chapterTitle: 'Electric Energy: Consumption and Conservation', sectionLabel: 'Part 2 (Chapters 5–7)' },
    { chapterNumber: 6, chapterTitle: 'Electromagnetic Induction in Daily Life', sectionLabel: 'Part 2 (Chapters 5–7)' },
    { chapterNumber: 7, chapterTitle: 'Mechanical Advantage in Practice', sectionLabel: 'Part 2 (Chapters 5–7)' },
  ],
  chemistry: [
    { chapterNumber: 1, chapterTitle: 'Nomenclature of Organic Compounds and Isomerism', sectionLabel: 'Part 1 (Chapters 1–4)' },
    { chapterNumber: 2, chapterTitle: 'Chemical Reactions of Organic Compounds', sectionLabel: 'Part 1 (Chapters 1–4)' },
    { chapterNumber: 3, chapterTitle: 'Periodic Table and Electronic Configuration', sectionLabel: 'Part 1 (Chapters 1–4)' },
    { chapterNumber: 4, chapterTitle: 'Gas Laws and Mole Concept', sectionLabel: 'Part 1 (Chapters 1–4)' },
    { chapterNumber: 5, chapterTitle: 'Compounds of Non-Metals', sectionLabel: 'Part 2 (Chapters 5–7)' },
    { chapterNumber: 6, chapterTitle: 'Reactivity Series and Electrochemistry', sectionLabel: 'Part 2 (Chapters 5–7)' },
    { chapterNumber: 7, chapterTitle: 'Production of Metals', sectionLabel: 'Part 2 (Chapters 5–7)' },
  ],
  biology: [
    { chapterNumber: 1, chapterTitle: 'Genetics of Life', sectionLabel: 'Part 1 (Chapters 1–3)' },
    { chapterNumber: 2, chapterTitle: 'Paths of Evolution', sectionLabel: 'Part 1 (Chapters 1–3)' },
    { chapterNumber: 3, chapterTitle: 'Behind Sensations', sectionLabel: 'Part 1 (Chapters 1–3)' },
    { chapterNumber: 4, chapterTitle: 'Chemoreception in Organisms', sectionLabel: 'Part 2 (Chapters 4–6)' },
    { chapterNumber: 5, chapterTitle: 'Immunity and Healthcare', sectionLabel: 'Part 2 (Chapters 4–6)' },
    { chapterNumber: 6, chapterTitle: 'Biology and Technology', sectionLabel: 'Part 2 (Chapters 4–6)' },
  ],
  'social-science-1': [
    { chapterNumber: 1, chapterTitle: 'Humanism', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 2, chapterTitle: 'Liberty Equality Fraternity', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 3, chapterTitle: 'Social Analysis: Through Sociological Imagination', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 4, chapterTitle: 'Wealth and the World', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 5, chapterTitle: 'Public Opinion in Democracy', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 6, chapterTitle: 'Mass Movement for Freedom', sectionLabel: 'Part 2 (Chapters 6–9)' },
    { chapterNumber: 7, chapterTitle: 'The Glimpses of Free India', sectionLabel: 'Part 2 (Chapters 6–9)' },
    { chapterNumber: 8, chapterTitle: 'Democracy: An Indian Experience', sectionLabel: 'Part 2 (Chapters 6–9)' },
    { chapterNumber: 9, chapterTitle: 'Know the Indian Social System', sectionLabel: 'Part 2 (Chapters 6–9)' },
  ],
  'social-science-2': [
    { chapterNumber: 1, chapterTitle: 'Weather and Climate', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 2, chapterTitle: 'Climatic Regions and Climate Change', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 3, chapterTitle: 'From the Rainy Forests to the Land of Permafrost', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 4, chapterTitle: 'Consumer: Rights and Protection', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 5, chapterTitle: 'Money and Economy', sectionLabel: 'Part 1 (Chapters 1–5)' },
    { chapterNumber: 6, chapterTitle: 'The Changing Earth', sectionLabel: 'Part 2 (Chapters 6–8)' },
    { chapterNumber: 7, chapterTitle: 'Indian Economy: Growth and Transformation', sectionLabel: 'Part 2 (Chapters 6–8)' },
    { chapterNumber: 8, chapterTitle: 'Towards Sustainability', sectionLabel: 'Part 2 (Chapters 6–8)' },
  ],
  english: [
    { chapterNumber: 1, chapterTitle: 'A Very Old Man with Enormous Wings', sectionLabel: 'Unit 1: Trials and Triumphs' },
    { chapterNumber: 2, chapterTitle: 'In the Attic', sectionLabel: 'Unit 1: Trials and Triumphs' },
    { chapterNumber: 3, chapterTitle: 'Friends, Romans, Countrymen…', sectionLabel: 'Unit 1: Trials and Triumphs' },
    { chapterNumber: 4, chapterTitle: 'Breaking Barriers, I Will Fly', sectionLabel: 'Unit 2: Paths to Progress' },
    { chapterNumber: 5, chapterTitle: 'A Phoenix Rises', sectionLabel: 'Unit 2: Paths to Progress' },
    { chapterNumber: 6, chapterTitle: 'The Seedling', sectionLabel: 'Unit 2: Paths to Progress' },
    { chapterNumber: 7, chapterTitle: 'Another Day in Paradise', sectionLabel: 'Unit 3: The Trumpets of Change' },
    { chapterNumber: 8, chapterTitle: 'War', sectionLabel: 'Unit 3: The Trumpets of Change' },
    { chapterNumber: 9, chapterTitle: 'A Piece of String', sectionLabel: 'Unit 3: The Trumpets of Change' },
    { chapterNumber: 10, chapterTitle: 'Shākuntalam', sectionLabel: 'Unit 4: Woodland Whispers' },
    { chapterNumber: 11, chapterTitle: 'Trills and Thrills: Birdwatching in India', sectionLabel: 'Unit 4: Woodland Whispers' },
    { chapterNumber: 12, chapterTitle: 'The Wild Swans at Coole', sectionLabel: 'Unit 4: Woodland Whispers' },
    { chapterNumber: 13, chapterTitle: 'Beloved Boles', sectionLabel: 'Unit 5: Songs of the Self' },
    { chapterNumber: 14, chapterTitle: 'Préférence Nationale', sectionLabel: 'Unit 5: Songs of the Self' },
    { chapterNumber: 15, chapterTitle: 'Mirror', sectionLabel: 'Unit 5: Songs of the Self' },
  ],
  'malayalam-first': [
    { chapterNumber: 1, chapterTitle: 'കഥകളതിമോഹനം', sectionLabel: 'യൂണിറ്റ് 1: ഭാഷ പൂത്തും സംസ്കാരം തളിർത്തും' },
    { chapterNumber: 2, chapterTitle: 'സ്വാതന്ത്ര്യത്തിന്റെ ചിറകുകൾ', sectionLabel: 'യൂണിറ്റ് 1: ഭാഷ പൂത്തും സംസ്കാരം തളിർത്തും' },
    { chapterNumber: 3, chapterTitle: 'മാതൃഭാഷ: നമ്മുടെ ഉള്ളിൽ ഒഴുകുന്ന ജീവനദി', sectionLabel: 'യൂണിറ്റ് 1: ഭാഷ പൂത്തും സംസ്കാരം തളിർത്തും' },
    { chapterNumber: 4, chapterTitle: 'റസിഡന്റ് എഡിറ്റർ', sectionLabel: 'യൂണിറ്റ് 2: ഉള്ളിലാണെപ്പോഴും ഉണ്മതാനെന്നപോൽ' },
    { chapterNumber: 5, chapterTitle: 'അന്നന്നത്തെ മോക്ഷം', sectionLabel: 'യൂണിറ്റ് 2: ഉള്ളിലാണെപ്പോഴും ഉണ്മതാനെന്നപോൽ' },
    { chapterNumber: 6, chapterTitle: 'തേൻ', sectionLabel: 'യൂണിറ്റ് 2: ഉള്ളിലാണെപ്പോഴും ഉണ്മതാനെന്നപോൽ' },
    { chapterNumber: 7, chapterTitle: 'മണ്ണും മനുഷ്യനും', sectionLabel: 'യൂണിറ്റ് 3: വിസ്തൃതലോകവിതാനത്തിൽ' },
    { chapterNumber: 8, chapterTitle: 'ബത്തേരിക്കടുത്ത് മലങ്കരയിൽ', sectionLabel: 'യൂണിറ്റ് 3: വിസ്തൃതലോകവിതാനത്തിൽ' },
    { chapterNumber: 9, chapterTitle: 'വെള്ളത്തിന് തെളിയാതിരിക്കാനാവില്ല', sectionLabel: 'യൂണിറ്റ് 3: വിസ്തൃതലോകവിതാനത്തിൽ' },
    { chapterNumber: 10, chapterTitle: 'ദേശവും എഴുത്തും', sectionLabel: 'യൂണിറ്റ് 4: പിറന്ന നാടിൻ പെരുമയിൽ' },
    { chapterNumber: 11, chapterTitle: 'ആലപ്പുഴവെള്ളം', sectionLabel: 'യൂണിറ്റ് 4: പിറന്ന നാടിൻ പെരുമയിൽ' },
    { chapterNumber: 12, chapterTitle: 'മുരിങ്ങാമരത്തോപ്പ്', sectionLabel: 'യൂണിറ്റ് 4: പിറന്ന നാടിൻ പെരുമയിൽ' },
    { chapterNumber: 13, chapterTitle: 'വിഷുക്കണി', sectionLabel: 'യൂണിറ്റ് 5: ഉലകിന്നുയരാം ഉണർവുകൾ' },
    { chapterNumber: 14, chapterTitle: 'നരബലി', sectionLabel: 'യൂണിറ്റ് 5: ഉലകിന്നുയരാം ഉണർവുകൾ' },
    { chapterNumber: 15, chapterTitle: 'പ്രയാണം', sectionLabel: 'യൂണിറ്റ് 5: ഉലകിന്നുയരാം ഉണർവുകൾ' },
  ],
};

export interface ParsedVideoSource {
  type: 'iframe' | 'video' | 'invalid';
  src: string;
  provider: string;
}

export function parseVideoUrl(rawUrl: string): ParsedVideoSource {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { type: 'invalid', src: '', provider: 'Unknown' };
  }

  // Handle direct server-uploaded videos (e.g. /uploads/videos/...)
  if (trimmed.startsWith('/uploads/videos/') && /\.(mp4|webm|ogg|mov)$/i.test(trimmed)) {
    return {
      type: 'video',
      src: trimmed,
      provider: 'Uploaded Video',
    };
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();

    // YouTube standard, shorts, live, or youtu.be
    if (host.includes('youtube.com') || host === 'youtu.be' || host.endsWith('.youtu.be')) {
      let videoId = '';
      if (host.includes('youtu.be')) {
        videoId = url.pathname.replace(/^\//, '').split('/')[0] || '';
      } else if (url.pathname.startsWith('/embed/')) {
        videoId = url.pathname.split('/embed/')[1]?.split('/')[0] || '';
      } else if (url.pathname.startsWith('/shorts/')) {
        videoId = url.pathname.split('/shorts/')[1]?.split('/')[0] || '';
      } else if (url.pathname.startsWith('/live/')) {
        videoId = url.pathname.split('/live/')[1]?.split('/')[0] || '';
      } else {
        videoId = url.searchParams.get('v') || '';
      }

      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          type: 'iframe',
          src: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`,
          provider: 'YouTube',
        };
      }
    }

    // Vimeo
    if (host.includes('vimeo.com')) {
      const match = url.pathname.match(/\/(\d+)/);
      if (match?.[1]) {
        return {
          type: 'iframe',
          src: `https://player.vimeo.com/video/${match[1]}`,
          provider: 'Vimeo',
        };
      }
    }

    // Google Drive video preview
    if (host.includes('drive.google.com')) {
      const match = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (match?.[1]) {
        return {
          type: 'iframe',
          src: `https://drive.google.com/file/d/${match[1]}/preview`,
          provider: 'Google Drive',
        };
      }
    }

    // Direct video file (.mp4, .webm, .ogg)
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url.pathname)) {
      return {
        type: 'video',
        src: trimmed,
        provider: 'Direct Video',
      };
    }

    // Generic HTTPS iframe embed fallback if already /embed/
    if (url.protocol === 'https:' && url.pathname.includes('embed')) {
      return {
        type: 'iframe',
        src: trimmed,
        provider: 'Embed Stream',
      };
    }

    // Allow https URLs to try direct HTML5 video playback if not recognized
    if (url.protocol === 'https:') {
      return {
        type: 'video',
        src: trimmed,
        provider: 'Video Stream',
      };
    }

    return { type: 'invalid', src: '', provider: 'Unsupported' };
  } catch {
    return { type: 'invalid', src: '', provider: 'Invalid URL' };
  }
}
