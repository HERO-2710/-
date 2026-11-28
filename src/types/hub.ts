export type NavTab = 'announcements' | 'materials' | 'schedule' | 'rep';

export type AnnouncementCategory = 'urgent' | 'lecture' | 'exam' | 'general' | 'official';

export type MaterialType = 'lecture' | 'summary' | 'exam_bank' | 'lab';

export type SemesterTerm = 'first' | 'second';

export type RoomMemberRole = 'student' | 'representative';

export interface RoomMember {
  id: string;
  roomId: string;
  fullName: string;
  normalizedName?: string;
  role: RoomMemberRole;
  joinedAt: string;
  lastSeenAt: string;
}

export type WeekDay = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday';

export type RoomRole = 'student' | 'representative' | 'department_head';

export type RepRole = 'representative' | 'department_head' | 'assistant';

export type ProgramType = 'diploma' | 'bachelor' | 'five_year';

export type ProgramDurationYears = 2 | 4 | 5;

export type InstitutionCategory =
  | 'public_university'
  | 'technical_university'
  | 'private_institution'
  | 'technical_institute'
  | 'custom';

export type StudyShift = 'morning' | 'evening';

export interface AuthenticatedRoomSession {
  roomId: string;
  role: RoomRole;
  displayName: string;
  expiresAt: string;
  authenticatedAt: string;
}

export interface ActivityLogEntry {
  id: string;
  roomId: string;
  actorName: string;
  actorRole: RoomRole;
  actionType: string;
  targetTitle: string;
  createdAt: string;
}

export interface RoomInfo {
  roomId: string;
  roomCode: string;
  studentCode: string;
  repCode?: string;
  headCode?: string;
  repPasscode: string;
  assistantPasscode?: string;
  programType: ProgramType;
  durationYears: ProgramDurationYears;
  expiresAt: string;
  university: string;
  college: string;
  department: string;
  stage: string;
  section: string;
  institutionName?: string;
  institutionCategory?: InstitutionCategory;
  collegeType?: string;
  departmentName?: string;
  studyShift?: StudyShift;
  academicStage?: string;
  roomName: string;
  semesterLabel: string;
  repName: string;
  headName?: string;
  createdAt: string;
  isDemo?: boolean;
}

export interface SavedRoomRecord {
  roomId: string;
  lastVisitedAt: string;
  lastRole?: RoomRole;
  displayName?: string;
}

export interface CreateRoomInput {
  university: string;
  college: string;
  department: string;
  stage: string;
  section: string;
  institutionName?: string;
  institutionCategory?: InstitutionCategory;
  collegeType?: string;
  departmentName?: string;
  studyShift?: StudyShift;
  academicStage?: string;
  roomName: string;
  repName: string;
  headName?: string;
  semesterLabel?: string;
  programType: ProgramType;
  creatorRole?: 'representative' | 'department_head';
  customRoomSlug?: string;
  creationPin?: string;
  customStudentCode?: string;
  customRepCode?: string;
  customHeadCode?: string;
}

export interface CreateRoomResult {
  room: RoomInfo;
  data: HubData;
  session?: AuthenticatedRoomSession;
  token?: string;
}

export type CreateRoomOutcome =
  | { status: 'created'; result: CreateRoomResult }
  | { status: 'duplicate'; existingRoom: RoomInfo };

export interface VerifyPasscodeResult {
  valid: boolean;
  role: RepRole | null;
  roomRole?: RoomRole | null;
  displayName?: string;
  room?: RoomInfo;
  session?: AuthenticatedRoomSession;
}

export interface JoinByRoleCodeInput {
  role: RoomRole;
  accessCode: string;
  displayName?: string;
  roomId?: string;
  roomQuery?: string;
  isSilentRefresh?: boolean;
}

export interface JoinByRoleCodeResult {
  room: RoomInfo;
  session: AuthenticatedRoomSession;
  token?: string;
  memberCount?: number;
}

export interface QuestionReply {
  id: string;
  author: string;
  authorRole?: RoomRole;
  text: string;
  createdAt: string;
  isRep?: boolean;
  answer?: string;
  answeredByName?: string;
  answeredByRole?: RoomRole;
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
  createdByName?: string;
  createdByRole?: RoomRole;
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
  semester?: SemesterTerm;
  description: string;
  updatedAt: string;
  createdByName?: string;
  createdByRole?: RoomRole;
}

export interface StudyMaterial {
  id: string;
  roomId: string;
  subjectId: string;
  semester?: SemesterTerm;
  subjectName?: string;
  materialCategory?: MaterialType;
  title: string;
  type: MaterialType;
  uploadedAt: string;
  sizeLabel: string;
  fileFormat: 'PDF' | 'LINK';
  authorName?: string;
  createdByName?: string;
  createdByRole?: RoomRole;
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
  createdByName?: string;
  createdByRole?: RoomRole;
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
  courseworkWeight: number;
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
  createdByName?: string;
  createdByRole?: RoomRole;
}

export interface ExamEntry {
  id: string;
  roomId: string;
  subjectId: string;
  subjectName: string;
  title: string;
  date: string;
  time: string;
  hall: string;
  notes: string;
  kind: 'exam' | 'deadline';
  createdByName?: string;
  createdByRole?: RoomRole;
}

export interface CohortMeta {
  cohortTitle: string;
  universityName: string;
  collegeName: string;
  departmentName: string;
  stageLabel: string;
  sectionLabel: string;
  institutionCategory?: InstitutionCategory;
  collegeType?: string;
  studyShift?: StudyShift;
  roomName: string;
  roomCode: string;
  semesterLabel: string;
  repName: string;
  headName?: string;
}

export interface HubData {
  roomId: string;
  meta: CohortMeta;
  announcements: Announcement[];
  subjects: Subject[];
  materials: StudyMaterial[];
  schedule: ScheduleEntry[];
  exams: ExamEntry[];
  members?: RoomMember[];
  memberCount?: number;
  contributors?: ContributorHonor[];
  activityLogs?: ActivityLogEntry[];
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

export interface RoomMembersResult {
  members: RoomMember[];
  totalCount: number;
}

export interface DataAdapter {
  readonly adapterType: 'local' | 'cloud';
  listRooms(): Promise<RoomInfo[]>;
  findRoomByCode(code: string): Promise<RoomInfo | null>;
  joinByRoleCode(input: JoinByRoleCodeInput): Promise<JoinByRoleCodeResult>;
  createRoom(input: CreateRoomInput): Promise<CreateRoomOutcome>;
  regenerateStudentCode(roomId: string): Promise<RoomInfo>;
  generateAssistantPasscode(roomId: string): Promise<RoomInfo>;
  revokeAssistantPasscode(roomId: string): Promise<RoomInfo>;
  load(roomId: string): Promise<HubData>;
  save(roomId: string, data: HubData): Promise<void>;
  reset(roomId: string): Promise<HubData>;
  verifyRepPasscode(
    roomId: string,
    code: string,
    role?: RoomRole,
    displayName?: string
  ): Promise<VerifyPasscodeResult>;
  getRoomMembers(roomId: string): Promise<RoomMembersResult>;
  registerStudentMember(roomId: string, fullName: string): Promise<RoomMembersResult>;
  removeRoomMember(roomId: string, memberId: string): Promise<RoomMembersResult>;
}
