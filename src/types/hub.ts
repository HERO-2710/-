export type NavTab = 'announcements' | 'materials' | 'schedule' | 'rep';

export type AnnouncementCategory = 'urgent' | 'lecture' | 'exam' | 'general';

export type MaterialType = 'lecture' | 'summary' | 'exam_bank' | 'lab';

export type WeekDay = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday';

export type RepRole = 'rep' | 'assistant';

export interface RoomInfo {
  roomId: string;
  roomCode: string;
  repPasscode: string;
  assistantPasscode?: string;
  university: string;
  college: string;
  department: string;
  stage: string;
  section: string;
  roomName: string;
  semesterLabel: string;
  repName: string;
  createdAt: string;
  isDemo?: boolean;
}

export interface SavedRoomRecord {
  roomId: string;
  lastVisitedAt: string;
}

export interface CreateRoomInput {
  university: string;
  college: string;
  department: string;
  stage: string;
  section: string;
  roomName: string;
  repName: string;
  semesterLabel?: string;
}

export interface CreateRoomResult {
  room: RoomInfo;
  data: HubData;
}

export type CreateRoomOutcome =
  | { status: 'created'; result: CreateRoomResult }
  | { status: 'duplicate'; existingRoom: RoomInfo };

export interface VerifyPasscodeResult {
  valid: boolean;
  role: RepRole | null;
}

export interface QuestionReply {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  isRep?: boolean;
  answer?: string;
  answeredAt?: string;
}

export interface AttachmentRef {
  title: string;
  url: string;
  fileType: 'pdf' | 'link';
  sizeLabel?: string;
  dataUrl?: string;
}

export interface PollOption {
  id: string;
  text: string;
  votes: number;
}

export interface AnnouncementPoll {
  question: string;
  options: PollOption[];
}

export interface Announcement {
  id: string;
  roomId: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  isPinned: boolean;
  author: string;
  createdAt: string;
  subjectId?: string;
  attachment?: AttachmentRef;
  questions: QuestionReply[];
  acknowledgedCount?: number;
  poll?: AnnouncementPoll;
}

export interface Subject {
  id: string;
  roomId: string;
  name: string;
  code: string;
  instructor: string;
  term: string;
  description: string;
  updatedAt: string;
}

export interface StudyMaterial {
  id: string;
  roomId: string;
  subjectId: string;
  title: string;
  type: MaterialType;
  uploadedAt: string;
  sizeLabel: string;
  fileFormat: 'PDF' | 'LINK';
  authorName?: string;
  url?: string;
  dataUrl?: string;
  previewSections?: string[];
}

export type ContributorBadgeType = 'star' | 'summaries' | 'reminders' | 'helper';

export interface ContributorHonor {
  id: string;
  roomId: string;
  studentName: string;
  badgeType: ContributorBadgeType;
  reason: string;
  awardedAt: string;
}

export type GradeSystemMode = 'courses' | 'annual';

export interface SubjectGradeEntry {
  subjectId: string;
  subjectName: string;
  quizzesScore: number;
  quizzesMax: number;
  midtermScore: number;
  midtermMax: number;
  labScore: number;
  labMax: number;
  units: number;
}

export interface RoomGradeProfile {
  roomId: string;
  system: GradeSystemMode;
  courseworkWeight: number; // e.g., 40 or 50 (Final weight = 100 - courseworkWeight)
  entries: Record<string, SubjectGradeEntry>;
  updatedAt: string;
}

export interface ScheduleEntry {
  id: string;
  roomId: string;
  day: WeekDay;
  subjectId: string;
  subjectName: string;
  startTime: string;
  endTime: string;
  hall: string;
  instructor: string;
  sessionType: 'نظري' | 'عملي';
}

export interface ExamEntry {
  id: string;
  roomId: string;
  subjectId: string;
  subjectName: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  hall: string;
  notes: string;
  kind: 'exam' | 'deadline';
}

export interface CohortMeta {
  cohortTitle: string;
  universityName: string;
  collegeName: string;
  departmentName: string;
  stageLabel: string;
  sectionLabel: string;
  roomName: string;
  roomCode: string;
  semesterLabel: string;
  repName: string;
}

export interface HubData {
  roomId: string;
  meta: CohortMeta;
  announcements: Announcement[];
  subjects: Subject[];
  materials: StudyMaterial[];
  schedule: ScheduleEntry[];
  exams: ExamEntry[];
  contributors?: ContributorHonor[];
  materialsUpdatedAt?: string;
  scheduleUpdatedAt?: string;
}

export interface SyncStatus {
  mode: 'local' | 'cloud' | 'offline';
  label: string;
  tooltipTitle: string;
  tooltipBody: string;
  lastSyncedAt?: string;
}

export interface DataAdapter {
  readonly adapterType: 'local' | 'cloud';
  listRooms(): Promise<RoomInfo[]>;
  findRoomByCode(code: string): Promise<RoomInfo | null>;
  createRoom(input: CreateRoomInput): Promise<CreateRoomOutcome>;
  generateAssistantPasscode(roomId: string): Promise<RoomInfo>;
  revokeAssistantPasscode(roomId: string): Promise<RoomInfo>;
  load(roomId: string): Promise<HubData>;
  save(roomId: string, data: HubData): Promise<void>;
  reset(roomId: string): Promise<HubData>;
  verifyRepPasscode(roomId: string, code: string): Promise<VerifyPasscodeResult>;
}
