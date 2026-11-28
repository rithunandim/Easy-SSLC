import type { Timestamp } from 'firebase/firestore';

export type SubjectCategory = 'Science' | 'Mathematics' | 'Humanities' | 'Language';
export type AccessStatus = 'active' | 'suspended';
export type EnrollmentStatus = 'active' | 'revoked';
export type LessonStatus = 'published' | 'draft';
export type WorkspaceRoleView = 'student' | 'admin';
export type SupportCategory = 'access_request' | 'class_issue' | 'general';
export type SupportStatus = 'open' | 'resolved';
export type StudentReportType =
  | 'complaint'
  | 'video_error'
  | 'audio_issue'
  | 'notes_error'
  | 'app_bug';
export type StudentReportStatus = 'open' | 'in_review' | 'resolved';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  accessStatus: AccessStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdminRecord {
  uid: string;
  email: string;
  displayName: string;
  addedBy: string;
  createdAt?: Timestamp;
}

export interface EnrolledEmail {
  email: string;
  studentName: string;
  note: string;
  status: EnrollmentStatus;
  addedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ContactSettings {
  contactPhone: string;
  whatsappNumber: string;
  supportEmail: string;
  contactMessage: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface SupportThread {
  id: string;
  uid: string;
  userEmail: string;
  userName: string;
  category: SupportCategory;
  status: SupportStatus;
  lastMessage: string;
  lastSenderRole: 'user' | 'admin';
  unreadByAdmin: boolean;
  unreadByUser: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SupportMessage {
  id: string;
  threadUid: string;
  senderUid: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  text: string;
  createdAt?: Timestamp;
}

export interface StudentReport {
  id: string;
  uid: string;
  studentEmail: string;
  studentName: string;
  reportType: StudentReportType;
  subjectTitle: string;
  title: string;
  description: string;
  status: StudentReportStatus;
  adminNote: string;
  resolvedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Subject {
  id: string;
  title: string;
  malayalamTitle: string;
  category: SubjectCategory;
  description: string;
  chapterCount: number;
  sortOrder: number;
  priceLabel: string;
  isActive: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClassLesson {
  id: string;
  subjectId: string;
  subjectTitle: string;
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
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentProgress {
  id: string;
  userId: string;
  classId: string;
  subjectId: string;
  completed: boolean;
  completedAt?: Timestamp;
}

export interface DeviceSession {
  uid: string;
  email: string;
  deviceId: string;
  deviceLabel: string;
  lastActiveAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'rithunandim@gmail.com';
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const EMAIL_PATTERN = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export const FIELD_LIMITS = {
  id: { min: 2, max: 64 },
  displayName: { min: 1, max: 120 },
  email: { min: 5, max: 200 },
  studentName: { min: 1, max: 120 },
  enrollmentNote: { min: 0, max: 300 },
  deviceId: { min: 8, max: 64 },
  deviceLabel: { min: 1, max: 100 },
  contactPhone: { min: 0, max: 30 },
  whatsappNumber: { min: 0, max: 30 },
  supportEmail: { min: 0, max: 200 },
  contactMessage: { min: 0, max: 500 },
  supportLastMessage: { min: 1, max: 500 },
  supportMessageText: { min: 1, max: 1500 },
  reportTitle: { min: 3, max: 150 },
  reportDescription: { min: 5, max: 2000 },
  reportAdminNote: { min: 0, max: 1500 },
  subjectTitle: { min: 2, max: 100 },
  malayalamTitle: { min: 1, max: 120 },
  subjectDescription: { min: 5, max: 500 },
  priceLabel: { min: 1, max: 40 },
  chapterTitle: { min: 2, max: 150 },
  lessonTitle: { min: 2, max: 180 },
  lessonDescription: { min: 0, max: 2000 },
  videoUrl: { min: 8, max: 600 },
  notesUrl: { min: 0, max: 600 },
  duration: { min: 2, max: 20 },
  instructor: { min: 2, max: 100 },
} as const;
