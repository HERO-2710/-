import {
  SEED_HUB_DATA_BY_ROOM,
  SEED_ROOMS,
  buildCohortMetaFromRoom,
  createInitialRoomHubData,
} from '../data/seedData';
import { getInstitutionCategoryLabel, getStudyShiftLabel } from '../data/iraqHigherEd2026';
import {
  ActivityLogEntry,
  Announcement,
  AttachmentRef,
  AuthenticatedRoomSession,
  ContributorBadgeType,
  ContributorHonor,
  CreateRoomInput,
  CreateRoomOutcome,
  DataAdapter,
  ExamEntry,
  HubData,
  JoinByRoleCodeInput,
  JoinByRoleCodeResult,
  MaterialType,
  ProgramDurationYears,
  ProgramType,
  RepRole,
  RoomGradeProfile,
  RoomInfo,
  RoomMember,
  RoomMemberRole,
  RoomMembersResult,
  RoomRole,
  SavedRoomRecord,
  ScheduleEntry,
  SemesterTerm,
  StudyMaterial,
  SyncStatus,
  VerifyPasscodeResult,
  WeekDay,
} from '../types/hub';

const ROOMS_STORAGE_KEY = 'cohort_hub_rooms_v2';
const ROOM_DATA_KEY_PREFIX = 'cohort_hub_room_data_v2_';
const SAVED_ROOMS_KEY = 'cohort_hub_saved_rooms_v2';
const ACTIVE_ROOM_KEY = 'cohort_hub_active_room_v2';
const REP_ROLE_KEY_PREFIX = 'cohort_hub_rep_role_v2_';
const ROOM_SESSION_KEY_PREFIX = 'cohort_hub_room_session_v1_';
const ACK_KEY_PREFIX = 'cohort_hub_acks_v2_';
const POLL_VOTE_KEY_PREFIX = 'cohort_hub_poll_votes_v2_';
const GRADES_KEY_PREFIX = 'cohort_hub_grades_v1_';
const STUDENT_NAME_KEY_PREFIX = 'cohort_hub_student_name_v1_';
const LAST_STUDENT_NAME_KEY = 'cohort_hub_last_student_name_v1';

export class RoomExpiredError extends Error {
  readonly isExpired = true;
  constructor(
    message = 'انتهت الفترة الزمنية لهذه الغرفة الدراسية وتم إغلاقها وحذف بياناتها تلقائياً'
  ) {
    super(message);
    this.name = 'RoomExpiredError';
  }
}

export const PROGRAM_DURATION_OPTIONS: {
  id: ProgramType;
  label: string;
  durationYears: ProgramDurationYears;
  description: string;
}[] = [
  {
    id: 'diploma',
    label: 'دبلوم تقني (سنتان)',
    durationYears: 2,
    description: 'تُحذف الغرفة تلقائياً بعد مرور سنتين دراسيتين',
  },
  {
    id: 'bachelor',
    label: 'بكالوريوس (4 سنوات)',
    durationYears: 4,
    description: 'تُحذف الغرفة تلقائياً بعد مرور 4 سنوات دراسية',
  },
  {
    id: 'five_year',
    label: 'دراسة 5 سنوات (5 سنوات)',
    durationYears: 5,
    description: 'للكليات الهندسية والطبية والصيدلة — صلاحية 5 سنوات',
  },
];

export function getProgramLabel(programType: ProgramType | undefined): string {
  const found = PROGRAM_DURATION_OPTIONS.find((p) => p.id === programType);
  return found ? found.label : 'بكالوريوس (4 سنوات)';
}

export function isRoomExpired(expiresAt: string | undefined): boolean {
  if (!expiresAt) return false;
  const ts = new Date(expiresAt).getTime();
  return !Number.isNaN(ts) && ts <= Date.now();
}

export function computeRoomExpirationIso(
  createdAtIso: string,
  durationYears: ProgramDurationYears
): string {
  const d = new Date(createdAtIso);
  d.setUTCFullYear(d.getUTCFullYear() + durationYears);
  return d.toISOString();
}

export function formatRoomExpiration(expiresAt: string): {
  dateLabel: string;
  remainingLabel: string;
  isExpired: boolean;
} {
  const ts = new Date(expiresAt).getTime();
  if (Number.isNaN(ts)) {
    return { dateLabel: expiresAt, remainingLabel: 'غير محدد', isExpired: false };
  }
  const diffMs = ts - Date.now();
  if (diffMs <= 0) {
    return {
      dateLabel: formatArabicDate(expiresAt),
      remainingLabel: 'منتهية الصلاحية',
      isExpired: true,
    };
  }
  const totalDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const years = Math.floor(totalDays / 365);
  const months = Math.floor((totalDays % 365) / 30);
  const days = totalDays % 30;
  let remainingLabel = '';
  if (years > 0) {
    remainingLabel =
      months > 0
        ? `متبقٍ ${years} سنة و ${months} شهر`
        : `متبقٍ ${years} ${years === 1 ? 'سنة' : 'سنوات'}`;
  } else if (months > 0) {
    remainingLabel = `متبقٍ ${months} شهر و ${days} يوم`;
  } else {
    remainingLabel = `متبقٍ ${totalDays} ${totalDays === 1 ? 'يوم' : 'أيام'}`;
  }

  return {
    dateLabel: formatArabicDate(expiresAt),
    remainingLabel,
    isExpired: false,
  };
}

export function getRoomDataStorageKey(roomId: string): string {
  return `${ROOM_DATA_KEY_PREFIX}${roomId}`;
}

function normalizeHierarchyPart(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

export function normalizeMemberName(name: string): string {
  return normalizeHierarchyPart(name);
}

export function isGenericDisplayName(name: string): boolean {
  const norm = normalizeMemberName(name);
  if (!norm || norm.length < 3) return true;
  const genericSet = new Set([
    'طالب',
    'طالب في الدفعه',
    'طالب في الغرفه',
    'مستخدم الغرفه',
    'ممثل الدفعه',
    'ممثل الشعبه',
    'رئيس القسم',
    'مساعد الممثل',
  ]);
  return genericSet.has(norm);
}

export function validateTripleName(name: string): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  if (!cleaned || isGenericDisplayName(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: 'يرجى إدخال الاسم الثلاثي الكامل للطالب (مثال: علي حسين كاظم).',
    };
  }
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length < 3 || cleaned.length < 6) {
    return {
      valid: false,
      cleaned,
      error: 'يرجى كتابة الاسم الثلاثي كاملاً من 3 مقاطع على الأقل لتوثيق اسمك في كشف الشعبة.',
    };
  }
  return { valid: true, cleaned };
}

export function getRegisteredStudentNameForRoom(roomId: string | null): string {
  if (!roomId || typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(`${STUDENT_NAME_KEY_PREFIX}${roomId}`) ?? '';
  } catch {
    return '';
  }
}

export function getLastStudentName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(LAST_STUDENT_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveRegisteredStudentNameForRoom(roomId: string, fullName: string): void {
  const cleaned = fullName.trim().replace(/\s+/g, ' ');
  if (!cleaned || isGenericDisplayName(cleaned) || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STUDENT_NAME_KEY_PREFIX}${roomId}`, cleaned);
    window.localStorage.setItem(LAST_STUDENT_NAME_KEY, cleaned);
  } catch {
    // Ignore storage access errors
  }
}

export function resolveSubjectSemester(subj?: {
  semester?: SemesterTerm;
  term?: string;
}): SemesterTerm {
  if (subj?.semester === 'second') return 'second';
  if (subj?.semester === 'first') return 'first';
  const term = subj?.term ?? '';
  if (term.includes('الثاني') || term.toLowerCase().includes('second')) {
    return 'second';
  }
  return 'first';
}

export function getSemesterLabel(semester: SemesterTerm): string {
  return semester === 'second' ? 'الكورس الثاني' : 'الكورس الأول';
}

export const MATERIAL_CATEGORY_META: Record<
  MaterialType,
  { shortLabel: string; groupLabel: string; uploadLabel: string }
> = {
  lecture: {
    shortLabel: 'ملزمة أساسية',
    groupLabel: 'الملازم الأساسية',
    uploadLabel: 'ملزمة أساسية',
  },
  summary: {
    shortLabel: 'ملخص',
    groupLabel: 'الملخصات',
    uploadLabel: 'ملخص',
  },
  lab: {
    shortLabel: 'عملي',
    groupLabel: 'المختبر والعملي',
    uploadLabel: 'عملي',
  },
  exam_bank: {
    shortLabel: 'أسئلة',
    groupLabel: 'أسئلة سنوات سابقة',
    uploadLabel: 'أسئلة',
  },
};

function sortMembersForRoster(members: RoomMember[]): RoomMember[] {
  return [...members].sort((a, b) => {
    if (a.role !== b.role) {
      return a.role === 'representative' ? -1 : 1;
    }
    return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
  });
}

function isSameHierarchy(
  a: Pick<RoomInfo, 'university' | 'college' | 'department' | 'stage' | 'section' | 'studyShift'>,
  b: Pick<CreateRoomInput, 'university' | 'college' | 'department' | 'stage' | 'section' | 'studyShift'>
): boolean {
  return (
    normalizeHierarchyPart(a.university) === normalizeHierarchyPart(b.university) &&
    normalizeHierarchyPart(a.college) === normalizeHierarchyPart(b.college) &&
    normalizeHierarchyPart(a.department) === normalizeHierarchyPart(b.department) &&
    normalizeHierarchyPart(a.stage) === normalizeHierarchyPart(b.stage) &&
    normalizeHierarchyPart(a.section) === normalizeHierarchyPart(b.section) &&
    (a.studyShift ?? 'morning') === (b.studyShift ?? 'morning')
  );
}

function normalizeRoomRecord(room: RoomInfo): RoomInfo {
  const seedMatch = SEED_ROOMS.find((s) => s.roomId === room.roomId);
  const programType: ProgramType =
    room.programType === 'diploma' || room.programType === 'five_year'
      ? room.programType
      : seedMatch?.programType ?? 'bachelor';
  const durationYears: ProgramDurationYears =
    room.durationYears === 2 || room.durationYears === 5
      ? room.durationYears
      : seedMatch?.durationYears ?? 4;
  const createdAt = room.createdAt || seedMatch?.createdAt || new Date().toISOString();
  const expiresAt =
    room.expiresAt || seedMatch?.expiresAt || computeRoomExpirationIso(createdAt, durationYears);
  const studentCode = (room.studentCode || room.roomCode || seedMatch?.studentCode || '').toUpperCase();
  const repCode = room.repCode || room.repPasscode || seedMatch?.repCode;
  const headCode = room.headCode || seedMatch?.headCode;

  return {
    ...room,
    roomCode: studentCode,
    studentCode,
    repCode,
    headCode,
    repPasscode: repCode ?? room.repPasscode ?? '',
    programType,
    durationYears,
    expiresAt,
    institutionName: room.institutionName || room.university || seedMatch?.institutionName,
    institutionCategory: room.institutionCategory ?? seedMatch?.institutionCategory,
    collegeType: room.collegeType || room.college || seedMatch?.collegeType,
    departmentName: room.departmentName || room.department || seedMatch?.departmentName,
    studyShift: room.studyShift ?? seedMatch?.studyShift ?? 'morning',
    academicStage: room.academicStage || room.stage || seedMatch?.academicStage,
    headName: room.headName ?? seedMatch?.headName,
  };
}

function purgeExpiredLocalRooms(rooms: RoomInfo[]): RoomInfo[] {
  const active: RoomInfo[] = [];
  for (const r of rooms) {
    if (isRoomExpired(r.expiresAt)) {
      try {
        window.localStorage.removeItem(getRoomDataStorageKey(r.roomId));
        window.localStorage.removeItem(`${GRADES_KEY_PREFIX}${r.roomId}`);
        window.localStorage.removeItem(`${ACK_KEY_PREFIX}${r.roomId}`);
        window.localStorage.removeItem(`${POLL_VOTE_KEY_PREFIX}${r.roomId}`);
        window.sessionStorage.removeItem(`${ROOM_SESSION_KEY_PREFIX}${r.roomId}`);
        window.sessionStorage.removeItem(`${REP_ROLE_KEY_PREFIX}${r.roomId}`);
      } catch {
        // Ignore storage cleanup errors
      }
    } else {
      active.push(r);
    }
  }
  return active;
}

function readRoomsRegistrySync(): RoomInfo[] {
  try {
    const raw = window.localStorage.getItem(ROOMS_STORAGE_KEY);
    if (!raw) {
      const seeded = SEED_ROOMS.map(normalizeRoomRecord);
      window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(seeded));
      return structuredClone(seeded);
    }
    const parsed = JSON.parse(raw) as RoomInfo[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeded = SEED_ROOMS.map(normalizeRoomRecord);
      window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(seeded));
      return structuredClone(seeded);
    }
    const normalized = parsed.map(normalizeRoomRecord);
    const existingIds = new Set(normalized.map((r) => r.roomId));
    const missingSeeds = SEED_ROOMS.filter((s) => !existingIds.has(s.roomId)).map(
      normalizeRoomRecord
    );
    const active = purgeExpiredLocalRooms([...normalized, ...missingSeeds]);
    window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(active));
    return active;
  } catch {
    return structuredClone(SEED_ROOMS);
  }
}

function writeRoomsRegistrySync(rooms: RoomInfo[]): void {
  window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(rooms));
}

function generateUniqueStudentCode(rooms: RoomInfo[], _department?: string): string {
  const existingCodes = new Set(
    rooms.flatMap((r) => [r.roomCode.toUpperCase(), (r.studentCode ?? '').toUpperCase()])
  );
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  for (let attempt = 0; attempt < 50; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `STD-${suffix}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  return `STD-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function generateRoleAccessCode(prefix: 'REP' | 'HEAD', exclude: string[] = []): string {
  const excluded = new Set(exclude.map((c) => c.toUpperCase()));
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `${prefix}-${suffix}`;
    if (!excluded.has(candidate.toUpperCase())) return candidate;
  }
  return `${prefix}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function generateSixDigitPasscode(exclude?: string): string {
  for (let i = 0; i < 20; i += 1) {
    const candidate = String(Math.floor(100000 + Math.random() * 900000));
    if (candidate !== exclude) return candidate;
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

function enforceRoomIsolation(roomId: string, payload: HubData, roomInfo?: RoomInfo): HubData {
  const meta = roomInfo
    ? {
        ...buildCohortMetaFromRoom(roomInfo),
        ...payload.meta,
        roomCode: roomInfo.studentCode || roomInfo.roomCode,
        universityName: roomInfo.institutionName || roomInfo.university,
        collegeName: roomInfo.college,
        departmentName: roomInfo.departmentName || roomInfo.department,
        stageLabel: roomInfo.academicStage || roomInfo.stage,
        sectionLabel: roomInfo.section,
        institutionCategory: roomInfo.institutionCategory ?? payload.meta?.institutionCategory,
        collegeType: roomInfo.collegeType ?? payload.meta?.collegeType,
        studyShift: roomInfo.studyShift ?? payload.meta?.studyShift ?? 'morning',
        roomName: roomInfo.roomName,
        repName: roomInfo.repName,
        headName: roomInfo.headName ?? payload.meta?.headName,
      }
    : payload.meta;

  const normalizedSubjects = (payload.subjects ?? [])
    .filter((s) => !s.roomId || s.roomId === roomId)
    .map((s) => {
      const semester = resolveSubjectSemester(s);
      return {
        ...s,
        roomId,
        semester,
        term: s.term || getSemesterLabel(semester),
      };
    });

  const subjectLookup = new Map(normalizedSubjects.map((s) => [s.id, s]));

  const normalizedMaterials = (payload.materials ?? [])
    .filter((m) => !m.roomId || m.roomId === roomId)
    .map((m) => {
      const subj = subjectLookup.get(m.subjectId);
      const category = m.materialCategory ?? m.type ?? 'lecture';
      const semester = m.semester ?? resolveSubjectSemester(subj);
      return {
        ...m,
        roomId,
        type: category,
        materialCategory: category,
        semester,
        subjectName: m.subjectName?.trim() || subj?.name || 'مادة عامة',
      };
    });

  const memberByNorm = new Map<string, RoomMember>();
  for (const rawMember of payload.members ?? []) {
    if (rawMember.roomId && rawMember.roomId !== roomId) continue;
    const cleanedName = (rawMember.fullName ?? '').trim().replace(/\s+/g, ' ');
    const norm = normalizeMemberName(rawMember.normalizedName || cleanedName);
    if (!cleanedName || !norm) continue;
    const existing = memberByNorm.get(norm);
    if (existing) {
      memberByNorm.set(norm, {
        ...existing,
        fullName: cleanedName,
        role:
          existing.role === 'representative' || rawMember.role === 'representative'
            ? 'representative'
            : 'student',
        lastSeenAt: rawMember.lastSeenAt || existing.lastSeenAt,
      });
    } else {
      memberByNorm.set(norm, {
        id: rawMember.id || `mem-${norm.slice(0, 10)}-${Date.now()}`,
        roomId,
        fullName: cleanedName,
        normalizedName: norm,
        role: rawMember.role === 'representative' ? 'representative' : 'student',
        joinedAt: rawMember.joinedAt || new Date().toISOString(),
        lastSeenAt: rawMember.lastSeenAt || rawMember.joinedAt || new Date().toISOString(),
      });
    }
  }
  const normalizedMembers = sortMembersForRoster(Array.from(memberByNorm.values()));

  return {
    roomId,
    meta,
    announcements: (payload.announcements ?? [])
      .filter((a) => !a.roomId || a.roomId === roomId)
      .map((a) => ({ ...a, roomId })),
    subjects: normalizedSubjects,
    materials: normalizedMaterials,
    schedule: (payload.schedule ?? [])
      .filter((sch) => !sch.roomId || sch.roomId === roomId)
      .map((sch) => ({ ...sch, roomId })),
    exams: (payload.exams ?? [])
      .filter((ex) => !ex.roomId || ex.roomId === roomId)
      .map((ex) => ({ ...ex, roomId })),
    members: normalizedMembers,
    memberCount: Math.max(normalizedMembers.length, payload.memberCount ?? 0),
    contributors: (payload.contributors ?? [])
      .filter((c) => !c.roomId || c.roomId === roomId)
      .map((c) => ({ ...c, roomId })),
    activityLogs: (payload.activityLogs ?? [])
      .filter((l) => !l.roomId || l.roomId === roomId)
      .slice(0, 100),
    materialsUpdatedAt: payload.materialsUpdatedAt,
    scheduleUpdatedAt: payload.scheduleUpdatedAt,
  };
}

class LocalStorageAdapter implements DataAdapter {
  readonly adapterType = 'local' as const;

  async listRooms(): Promise<RoomInfo[]> {
    return readRoomsRegistrySync();
  }

  async findRoomByCode(code: string): Promise<RoomInfo | null> {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;
    const rooms = readRoomsRegistrySync();
    return (
      rooms.find(
        (r) =>
          (r.studentCode || r.roomCode).toUpperCase() === normalized ||
          r.roomCode.toUpperCase() === normalized
      ) ?? null
    );
  }

  async joinByRoleCode(input: JoinByRoleCodeInput): Promise<JoinByRoleCodeResult> {
    const rooms = readRoomsRegistrySync();
    const code = input.accessCode.trim();
    const normalized = code.toUpperCase();
    const displayName = input.displayName?.trim() || '';

    if (!code) {
      throw new Error('يرجى إدخال رمز الدخول الخاص بالدور.');
    }
    if ((input.role === 'representative' || input.role === 'department_head') && displayName.length < 2) {
      throw new Error('يرجى إدخال الاسم الكامل للمتابعة.');
    }

    let pool = input.roomId ? rooms.filter((r) => r.roomId === input.roomId) : rooms;
    const roomQuery = input.roomQuery?.trim();
    if (roomQuery) {
      const normQuery = roomQuery.toUpperCase();
      pool = pool.filter(
        (r) =>
          r.roomId.toUpperCase() === normQuery ||
          r.roomCode.toUpperCase() === normQuery ||
          (r.studentCode || '').toUpperCase() === normQuery
      );
      if (pool.length === 0) {
        throw new Error(`لم يتم العثور على غرفة بالمعرّف «${roomQuery}» أو أنها منتهية الصلاحية.`);
      }
    }

    const matched = pool.find((room) => {
      if (input.role === 'student') {
        return (room.studentCode || room.roomCode).toUpperCase() === normalized;
      }
      if (input.role === 'representative') {
        return (room.repCode || room.repPasscode).toUpperCase() === normalized;
      }
      return (room.headCode || '').toUpperCase() === normalized;
    });

    if (!matched) {
      const roleLabel =
        input.role === 'student'
          ? 'الطالب'
          : input.role === 'representative'
          ? 'ممثل الشعبة'
          : 'رئيس القسم';
      throw new Error(`رمز الدخول غير صحيح أو لا يطابق صلاحيات حساب «${roleLabel}».`);
    }

    if (isRoomExpired(matched.expiresAt)) {
      readRoomsRegistrySync();
      throw new RoomExpiredError();
    }

    let memberCount: number | undefined;
    if (
      (input.role === 'student' && !input.isSilentRefresh && !isGenericDisplayName(displayName)) ||
      (input.role === 'representative' && !isGenericDisplayName(displayName))
    ) {
      const rosterRes = await this.upsertLocalMember(
        matched.roomId,
        displayName,
        input.role === 'representative' ? 'representative' : 'student'
      );
      memberCount = rosterRes.totalCount;
      if (input.role === 'student') {
        saveRegisteredStudentNameForRoom(matched.roomId, displayName);
      }
    } else {
      const loaded = await this.load(matched.roomId);
      memberCount = loaded.members?.length ?? loaded.memberCount ?? 0;
    }

    const session: AuthenticatedRoomSession = {
      roomId: matched.roomId,
      role: input.role,
      displayName: input.role === 'student' ? displayName || 'طالب في الدفعة' : displayName,
      expiresAt: matched.expiresAt,
      authenticatedAt: new Date().toISOString(),
    };

    return { room: matched, session, memberCount };
  }

  private async upsertLocalMember(
    roomId: string,
    fullName: string,
    role: RoomMemberRole
  ): Promise<RoomMembersResult> {
    const cleaned = fullName.trim().replace(/\s+/g, ' ');
    const norm = normalizeMemberName(cleaned);
    const current = await this.load(roomId);
    const existing = current.members ?? [];
    if (!cleaned || !norm || isGenericDisplayName(cleaned)) {
      return { members: existing, totalCount: existing.length };
    }

    const nowIso = new Date().toISOString();
    const idx = existing.findIndex(
      (m) => normalizeMemberName(m.normalizedName || m.fullName) === norm
    );
    let updated: RoomMember[];
    if (idx >= 0) {
      const prev = existing[idx];
      updated = existing.map((m, i) =>
        i === idx
          ? {
              ...prev,
              fullName: cleaned,
              normalizedName: norm,
              role: prev.role === 'representative' || role === 'representative' ? 'representative' : 'student',
              lastSeenAt: nowIso,
            }
          : m
      );
    } else {
      updated = [
        ...existing,
        {
          id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          roomId,
          fullName: cleaned,
          normalizedName: norm,
          role,
          joinedAt: nowIso,
          lastSeenAt: nowIso,
        },
      ];
    }

    const sorted = sortMembersForRoster(updated);
    const nextData: HubData = {
      ...current,
      members: sorted,
      memberCount: sorted.length,
    };
    window.localStorage.setItem(getRoomDataStorageKey(roomId), JSON.stringify(nextData));
    return { members: sorted, totalCount: sorted.length };
  }

  async createRoom(input: CreateRoomInput): Promise<CreateRoomOutcome> {
    const rooms = readRoomsRegistrySync();
    const existing = rooms.find((r) => isSameHierarchy(r, input));
    if (existing) {
      return { status: 'duplicate', existingRoom: existing };
    }

    const customSlug = input.customRoomSlug?.trim().toLowerCase() || '';
    if (customSlug) {
      if (!/^[a-z0-9_-]{3,48}$/.test(customSlug)) {
        throw new Error(
          'معرّف الغرفة المختصر يجب أن يتكون من 3 إلى 48 حرفاً إنجليزياً صغيراً أو أرقاماً أو (-) أو (_) فقط.'
        );
      }
      if (rooms.some((r) => r.roomId.toLowerCase() === customSlug)) {
        throw new Error(`معرّف الغرفة «${customSlug}» مستخدم مسبقاً؛ اختر معرّفاً آخر.`);
      }
    }

    const durationOption =
      PROGRAM_DURATION_OPTIONS.find((p) => p.id === input.programType) ??
      PROGRAM_DURATION_OPTIONS[1];
    const createdAt = new Date().toISOString();
    const expiresAt = computeRoomExpirationIso(createdAt, durationOption.durationYears);

    const existingStudentCodes = new Set(
      rooms.flatMap((r) => [r.roomCode.toUpperCase(), (r.studentCode ?? '').toUpperCase()])
    );

    const customStudent = input.customStudentCode?.trim().toUpperCase();
    if (customStudent && existingStudentCodes.has(customStudent)) {
      throw new Error('رمز الطالب المدخل مستخدم في غرفة أخرى؛ اختر رمزاً مختلفاً.');
    }

    const studentCode =
      customStudent && customStudent.length >= 4
        ? customStudent
        : generateUniqueStudentCode(rooms, input.department);
    const repCode =
      input.customRepCode?.trim() && input.customRepCode.trim().length >= 4
        ? input.customRepCode.trim().toUpperCase()
        : generateRoleAccessCode('REP', [studentCode]);
    const headCode =
      input.customHeadCode?.trim() && input.customHeadCode.trim().length >= 4
        ? input.customHeadCode.trim().toUpperCase()
        : generateRoleAccessCode('HEAD', [studentCode, repCode]);

    if (
      new Set([studentCode.toUpperCase(), repCode.toUpperCase(), headCode.toUpperCase()]).size !== 3
    ) {
      throw new Error('يجب أن تكون رموز الطالب وممثل الشعبة ورئيس القسم الثلاثة مختلفة تماماً.');
    }

    const roomId = customSlug || `room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const creatorRole = input.creatorRole === 'department_head' ? 'department_head' : 'representative';
    const repName = input.repName.trim() || 'ممثل الدفعة';
    const headName = input.headName?.trim() || undefined;

    const resolvedUni = (input.institutionName || input.university).trim();
    const resolvedDept = (input.departmentName || input.department).trim();
    const resolvedStage = (input.academicStage || input.stage).trim();
    const resolvedShift = input.studyShift === 'evening' ? 'evening' : 'morning';

    const room: RoomInfo = {
      roomId,
      roomCode: studentCode,
      studentCode,
      repCode,
      headCode,
      repPasscode: repCode,
      programType: durationOption.id,
      durationYears: durationOption.durationYears,
      expiresAt,
      university: resolvedUni,
      college: input.college.trim(),
      department: resolvedDept,
      stage: resolvedStage,
      section: input.section.trim(),
      institutionName: resolvedUni,
      institutionCategory: input.institutionCategory ?? 'custom',
      collegeType: input.collegeType?.trim() || input.college.trim(),
      departmentName: resolvedDept,
      studyShift: resolvedShift,
      academicStage: resolvedStage,
      roomName: input.roomName.trim(),
      semesterLabel: input.semesterLabel?.trim() || 'الفصل الدراسي الأول 2026–2027',
      repName,
      headName,
      createdAt,
      isDemo: false,
    };

    const initialData = createInitialRoomHubData(room);
    const nextRooms = [room, ...rooms];
    writeRoomsRegistrySync(nextRooms);
    window.localStorage.setItem(getRoomDataStorageKey(roomId), JSON.stringify(initialData));

    const actorDisplayName = creatorRole === 'department_head' ? headName || repName : repName;
    const session: AuthenticatedRoomSession = {
      roomId,
      role: creatorRole,
      displayName: actorDisplayName,
      expiresAt,
      authenticatedAt: createdAt,
    };

    return { status: 'created', result: { room, data: initialData, session } };
  }

  async regenerateStudentCode(roomId: string): Promise<RoomInfo> {
    const rooms = readRoomsRegistrySync();
    const idx = rooms.findIndex((r) => r.roomId === roomId);
    if (idx === -1) throw new Error('الغرفة غير موجودة.');
    const target = rooms[idx];
    if (isRoomExpired(target.expiresAt)) {
      throw new RoomExpiredError();
    }

    const nextStudentCode = generateUniqueStudentCode(rooms, target.department);
    const updated: RoomInfo = normalizeRoomRecord({
      ...target,
      roomCode: nextStudentCode,
      studentCode: nextStudentCode,
    });
    const nextRooms = rooms.map((r) => (r.roomId === roomId ? updated : r));
    writeRoomsRegistrySync(nextRooms);

    try {
      const currentData = await this.load(roomId);
      const session = getRoomSession(roomId);
      const actorName = session?.displayName || target.repName || 'ممثل الشعبة';
      const actorRole: RoomRole =
        session?.role === 'department_head' ? 'department_head' : 'representative';
      const logEntry: ActivityLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomId,
        actorName,
        actorRole,
        actionType: 'تجديد كود الطلاب',
        targetTitle: `تم إصدار الكود الجديد: ${nextStudentCode}`,
        createdAt: new Date().toISOString(),
      };
      const updatedData: HubData = enforceRoomIsolation(
        roomId,
        {
          ...currentData,
          meta: { ...currentData.meta, roomCode: nextStudentCode },
          activityLogs: [logEntry, ...(currentData.activityLogs ?? [])].slice(0, 100),
        },
        updated
      );
      window.localStorage.setItem(getRoomDataStorageKey(roomId), JSON.stringify(updatedData));
    } catch {
      // Non-fatal if room data wasn't initialized yet
    }

    return updated;
  }

  async generateAssistantPasscode(roomId: string): Promise<RoomInfo> {
    const rooms = readRoomsRegistrySync();
    const idx = rooms.findIndex((r) => r.roomId === roomId);
    if (idx === -1) throw new Error('الغرفة غير موجودة.');
    const target = rooms[idx];
    const nextCode = generateSixDigitPasscode(target.repPasscode);
    const updated: RoomInfo = { ...target, assistantPasscode: nextCode };
    const nextRooms = rooms.map((r) => (r.roomId === roomId ? updated : r));
    writeRoomsRegistrySync(nextRooms);
    return updated;
  }

  async revokeAssistantPasscode(roomId: string): Promise<RoomInfo> {
    const rooms = readRoomsRegistrySync();
    const idx = rooms.findIndex((r) => r.roomId === roomId);
    if (idx === -1) throw new Error('الغرفة غير موجودة.');
    const { assistantPasscode: _removed, ...rest } = rooms[idx];
    const updated: RoomInfo = rest;
    const nextRooms = rooms.map((r) => (r.roomId === roomId ? updated : r));
    writeRoomsRegistrySync(nextRooms);
    return updated;
  }

  async load(roomId: string): Promise<HubData> {
    const rooms = readRoomsRegistrySync();
    const roomInfo = rooms.find((r) => r.roomId === roomId);
    if (roomInfo && isRoomExpired(roomInfo.expiresAt)) {
      throw new RoomExpiredError();
    }
    const key = getRoomDataStorageKey(roomId);

    const buildFallback = (): HubData => {
      const seed = SEED_HUB_DATA_BY_ROOM[roomId];
      if (seed) return structuredClone(seed);
      if (roomInfo) return createInitialRoomHubData(roomInfo);
      throw new Error('الغرفة المطلوبة غير موجودة.');
    };

    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) {
        const fresh = buildFallback();
        window.localStorage.setItem(key, JSON.stringify(fresh));
        return fresh;
      }
      const parsed = JSON.parse(raw) as HubData;
      if (!parsed || !Array.isArray(parsed.announcements) || !Array.isArray(parsed.subjects)) {
        const fresh = buildFallback();
        window.localStorage.setItem(key, JSON.stringify(fresh));
        return fresh;
      }
      return enforceRoomIsolation(roomId, parsed, roomInfo);
    } catch {
      return buildFallback();
    }
  }

  async save(roomId: string, data: HubData): Promise<void> {
    const session = getRoomSession(roomId);
    if (session && session.role === 'student') {
      throw new Error('حساب الطالب للقراءة والتفاعل فقط ولا يملك صلاحية التعديل.');
    }

    const rooms = readRoomsRegistrySync();
    const roomInfo = rooms.find((r) => r.roomId === roomId);
    if (roomInfo && isRoomExpired(roomInfo.expiresAt)) {
      throw new RoomExpiredError();
    }

    const isolated = enforceRoomIsolation(roomId, data, roomInfo);
    try {
      window.localStorage.setItem(getRoomDataStorageKey(roomId), JSON.stringify(isolated));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        throw new Error('مساحة التخزين المحلية ممتلئة؛ يرجى استخدام رابط خارجي أو ملف PDF أصغر حجماً.');
      }
      throw new Error('تعذر حفظ بيانات الغرفة محلياً.');
    }
  }

  async reset(roomId: string): Promise<HubData> {
    const rooms = readRoomsRegistrySync();
    const roomInfo = rooms.find((r) => r.roomId === roomId);
    const seed = SEED_HUB_DATA_BY_ROOM[roomId];
    const fresh = seed
      ? structuredClone(seed)
      : roomInfo
      ? createInitialRoomHubData(roomInfo)
      : structuredClone(SEED_HUB_DATA_BY_ROOM[SEED_ROOMS[0].roomId]);

    window.localStorage.setItem(getRoomDataStorageKey(roomId), JSON.stringify(fresh));
    return fresh;
  }

  async verifyRepPasscode(
    roomId: string,
    code: string,
    role?: RoomRole,
    displayName?: string
  ): Promise<VerifyPasscodeResult> {
    const rooms = readRoomsRegistrySync();
    const room = rooms.find((r) => r.roomId === roomId);
    if (!room) return { valid: false, role: null };
    if (isRoomExpired(room.expiresAt)) {
      throw new RoomExpiredError();
    }

    const trimmed = code.trim();
    const upper = trimmed.toUpperCase();
    const repCandidate = (room.repCode || room.repPasscode || '').toUpperCase();
    const headCandidate = (room.headCode || '').toUpperCase();

    if (role !== 'representative' && headCandidate && upper === headCandidate) {
      const actorName = displayName?.trim() || room.headName || 'رئيس القسم';
      const session: AuthenticatedRoomSession = {
        roomId,
        role: 'department_head',
        displayName: actorName,
        expiresAt: room.expiresAt,
        authenticatedAt: new Date().toISOString(),
      };
      return {
        valid: true,
        role: 'department_head',
        roomRole: 'department_head',
        displayName: actorName,
        room,
        session,
      };
    }

    if (role !== 'department_head' && repCandidate && upper === repCandidate) {
      const actorName = displayName?.trim() || room.repName || 'ممثل الشعبة';
      if (!isGenericDisplayName(actorName)) {
        await this.upsertLocalMember(roomId, actorName, 'representative');
      }
      const session: AuthenticatedRoomSession = {
        roomId,
        role: 'representative',
        displayName: actorName,
        expiresAt: room.expiresAt,
        authenticatedAt: new Date().toISOString(),
      };
      return {
        valid: true,
        role: 'representative',
        roomRole: 'representative',
        displayName: actorName,
        room,
        session,
      };
    }

    if (
      role !== 'department_head' &&
      room.assistantPasscode &&
      upper === room.assistantPasscode.toUpperCase()
    ) {
      const actorName = displayName?.trim() || 'مساعد الممثل';
      const session: AuthenticatedRoomSession = {
        roomId,
        role: 'representative',
        displayName: actorName,
        expiresAt: room.expiresAt,
        authenticatedAt: new Date().toISOString(),
      };
      return {
        valid: true,
        role: 'assistant',
        roomRole: 'representative',
        displayName: actorName,
        session,
      };
    }

    return { valid: false, role: null };
  }

  async getRoomMembers(roomId: string): Promise<RoomMembersResult> {
    const data = await this.load(roomId);
    const members = sortMembersForRoster(data.members ?? []);
    return { members, totalCount: members.length };
  }

  async registerStudentMember(roomId: string, fullName: string): Promise<RoomMembersResult> {
    const check = validateTripleName(fullName);
    if (!check.valid) {
      throw new Error(check.error || 'يرجى إدخال الاسم الثلاثي الكامل.');
    }
    const result = await this.upsertLocalMember(roomId, check.cleaned, 'student');
    saveRegisteredStudentNameForRoom(roomId, check.cleaned);
    return result;
  }

  async removeRoomMember(roomId: string, memberId: string): Promise<RoomMembersResult> {
    const session = getRoomSession(roomId);
    if (session && session.role === 'student') {
      throw new Error('حذف الأسماء من كشف طلبة الشعبة متاح لممثل الشعبة أو رئيس القسم فقط.');
    }
    const data = await this.load(roomId);
    const nextMembers = sortMembersForRoster((data.members ?? []).filter((m) => m.id !== memberId));
    const nextData: HubData = {
      ...data,
      members: nextMembers,
      memberCount: nextMembers.length,
    };
    window.localStorage.setItem(getRoomDataStorageKey(roomId), JSON.stringify(nextData));
    return { members: nextMembers, totalCount: nextMembers.length };
  }
}

const localFallbackAdapter = new LocalStorageAdapter();

// In-memory Bearer tokens per roomId (never persisted to localStorage or sessionStorage)
const roomTokensByRoom = new Map<string, string>();
const unlockedRoomSecretsByRoom = new Map<string, RoomInfo>();

export function hasInMemoryRoomToken(roomId: string | null): boolean {
  if (!roomId) return false;
  return roomTokensByRoom.has(roomId);
}

export function hasInMemoryRepToken(roomId: string | null): boolean {
  return hasInMemoryRoomToken(roomId);
}

export function setInMemoryRoomToken(roomId: string, token: string): void {
  roomTokensByRoom.set(roomId, token);
}

export function clearRepAuthToken(roomId: string | null): void {
  if (!roomId) return;
  roomTokensByRoom.delete(roomId);
  unlockedRoomSecretsByRoom.delete(roomId);
}

export function mergeUnlockedRoomSecrets(room: RoomInfo): RoomInfo {
  const secretRoom = unlockedRoomSecretsByRoom.get(room.roomId);
  if (!secretRoom) return room;
  return {
    ...room,
    repCode: secretRoom.repCode || room.repCode,
    headCode: secretRoom.headCode || room.headCode,
    repPasscode: secretRoom.repPasscode || room.repPasscode,
    assistantPasscode: secretRoom.assistantPasscode ?? room.assistantPasscode,
  };
}

class CloudApiAdapter implements DataAdapter {
  readonly adapterType = 'cloud' as const;

  private getAuthHeaders(roomId: string): Record<string, string> {
    const token = roomTokensByRoom.get(roomId);
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async listRooms(): Promise<RoomInfo[]> {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) throw new Error('تعذر جلب الغرف من الخادم.');
      const json = (await res.json()) as { rooms: RoomInfo[] };
      const merged = json.rooms.map((r) => mergeUnlockedRoomSecrets(normalizeRoomRecord(r)));
      try {
        window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // Ignore offline cache write failures
      }
      return merged;
    } catch (err) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return localFallbackAdapter.listRooms();
      }
      throw err;
    }
  }

  async findRoomByCode(code: string): Promise<RoomInfo | null> {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;
    try {
      const res = await fetch(`/api/rooms/by-code/${encodeURIComponent(normalized)}`);
      if (res.status === 410) {
        const json = (await res.json()) as { error?: string };
        throw new RoomExpiredError(json.error);
      }
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('تعذر البحث عن الغرفة.');
      const json = (await res.json()) as { room: RoomInfo | null };
      return json.room ? mergeUnlockedRoomSecrets(normalizeRoomRecord(json.room)) : null;
    } catch (err) {
      if (err instanceof RoomExpiredError) throw err;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return localFallbackAdapter.findRoomByCode(code);
      }
      throw err;
    }
  }

  async joinByRoleCode(input: JoinByRoleCodeInput): Promise<JoinByRoleCodeResult> {
    const res = await fetch('/api/rooms/join-by-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = (await res.json()) as Partial<JoinByRoleCodeResult> & {
      expired?: boolean;
      error?: string;
    };
    if (res.status === 410 || json.expired) {
      throw new RoomExpiredError(json.error);
    }
    if (!res.ok || !json.room || !json.session) {
      throw new Error(json.error || 'تعذر التحقق من رمز الدخول.');
    }
    if (json.token) {
      roomTokensByRoom.set(json.room.roomId, json.token);
    }
    if (input.role === 'representative' || input.role === 'department_head') {
      unlockedRoomSecretsByRoom.set(json.room.roomId, json.room);
    }
    if (
      input.role === 'student' &&
      !input.isSilentRefresh &&
      input.displayName &&
      !isGenericDisplayName(input.displayName)
    ) {
      saveRegisteredStudentNameForRoom(json.room.roomId, input.displayName);
    }
    return {
      room: normalizeRoomRecord(json.room),
      session: json.session,
      token: json.token,
      memberCount: json.memberCount,
    };
  }

  async createRoom(input: CreateRoomInput): Promise<CreateRoomOutcome> {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = (await res.json()) as CreateRoomOutcome & {
      repToken?: string;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(json.error || 'تعذر إنشاء الغرفة.');
    }
    if (json.status === 'created') {
      const token = json.result.token ?? json.repToken;
      if (token) {
        roomTokensByRoom.set(json.result.room.roomId, token);
      }
      unlockedRoomSecretsByRoom.set(json.result.room.roomId, json.result.room);
      try {
        window.localStorage.setItem(
          getRoomDataStorageKey(json.result.room.roomId),
          JSON.stringify(json.result.data)
        );
      } catch {
        // Ignore cache failures
      }
    }
    return json;
  }

  async regenerateStudentCode(roomId: string): Promise<RoomInfo> {
    const res = await fetch(
      `/api/rooms/${encodeURIComponent(roomId)}/regenerate-student-code`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...this.getAuthHeaders(roomId),
        },
      }
    );
    const json = (await res.json()) as {
      room?: RoomInfo;
      studentCode?: string;
      expired?: boolean;
      error?: string;
    };
    if (res.status === 410 || json.expired) {
      throw new RoomExpiredError(json.error);
    }
    if (!res.ok || !json.room) {
      throw new Error(json.error || 'تعذر تجديد كود الطلاب.');
    }
    const normalized = mergeUnlockedRoomSecrets(normalizeRoomRecord(json.room));
    unlockedRoomSecretsByRoom.set(roomId, normalized);
    try {
      const cachedRaw = window.localStorage.getItem(ROOMS_STORAGE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as RoomInfo[];
        if (Array.isArray(cached)) {
          window.localStorage.setItem(
            ROOMS_STORAGE_KEY,
            JSON.stringify(cached.map((r) => (r.roomId === roomId ? normalized : r)))
          );
        }
      }
    } catch {
      // Ignore cache update errors
    }
    return normalized;
  }

  async generateAssistantPasscode(roomId: string): Promise<RoomInfo> {
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/assistant-passcode`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeaders(roomId),
      },
    });
    const json = (await res.json()) as { room?: RoomInfo; expired?: boolean; error?: string };
    if (res.status === 410 || json.expired) throw new RoomExpiredError(json.error);
    if (!res.ok || !json.room) {
      throw new Error(json.error || 'تعذر توليد رمز المساعد.');
    }
    unlockedRoomSecretsByRoom.set(roomId, json.room);
    return json.room;
  }

  async revokeAssistantPasscode(roomId: string): Promise<RoomInfo> {
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/assistant-passcode`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(roomId),
    });
    const json = (await res.json()) as { room?: RoomInfo; expired?: boolean; error?: string };
    if (res.status === 410 || json.expired) throw new RoomExpiredError(json.error);
    if (!res.ok || !json.room) {
      throw new Error(json.error || 'تعذر إيقاف رمز المساعد.');
    }
    unlockedRoomSecretsByRoom.set(roomId, json.room);
    return json.room;
  }

  async load(roomId: string): Promise<HubData> {
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/data`, {
        headers: this.getAuthHeaders(roomId),
      });
      const json = (await res.json()) as { data?: HubData; expired?: boolean; error?: string };
      if (res.status === 410 || json.expired) {
        throw new RoomExpiredError(json.error);
      }
      if (!res.ok || !json.data) {
        throw new Error(json.error || 'تعذر تحميل بيانات الغرفة.');
      }
      const normalized = enforceRoomIsolation(roomId, json.data);
      try {
        window.localStorage.setItem(getRoomDataStorageKey(roomId), JSON.stringify(normalized));
      } catch {
        // Ignore offline cache failures
      }
      return normalized;
    } catch (err) {
      if (err instanceof RoomExpiredError) throw err;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return localFallbackAdapter.load(roomId);
      }
      throw err;
    }
  }

  async save(roomId: string, data: HubData): Promise<void> {
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/data`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeaders(roomId),
      },
      body: JSON.stringify({ data }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      data?: HubData;
      expired?: boolean;
      error?: string;
    };
    if (res.status === 410 || json.expired) {
      throw new RoomExpiredError(json.error);
    }
    if (!res.ok) {
      throw new Error(json.error || 'تعذر حفظ التغييرات على الخادم.');
    }
    try {
      window.localStorage.setItem(
        getRoomDataStorageKey(roomId),
        JSON.stringify(json.data ?? data)
      );
    } catch {
      // Ignore cache failures
    }
  }

  async reset(roomId: string): Promise<HubData> {
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/reset`, {
      method: 'POST',
      headers: this.getAuthHeaders(roomId),
    });
    const json = (await res.json()) as { data?: HubData; expired?: boolean; error?: string };
    if (res.status === 410 || json.expired) {
      throw new RoomExpiredError(json.error);
    }
    if (!res.ok || !json.data) {
      throw new Error(json.error || 'تعذر استعادة البيانات.');
    }
    try {
      window.localStorage.setItem(getRoomDataStorageKey(roomId), JSON.stringify(json.data));
    } catch {
      // Ignore
    }
    return json.data;
  }

  async verifyRepPasscode(
    roomId: string,
    code: string,
    role?: RoomRole,
    displayName?: string
  ): Promise<VerifyPasscodeResult> {
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/verify-passcode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, role, displayName }),
    });
    const json = (await res.json()) as VerifyPasscodeResult & {
      token?: string;
      room?: RoomInfo;
      expired?: boolean;
      error?: string;
    };
    if (res.status === 410 || json.expired) {
      throw new RoomExpiredError(json.error);
    }
    if (!res.ok || !json.valid || !json.role) {
      return { valid: false, role: null };
    }
    if (json.token) {
      roomTokensByRoom.set(roomId, json.token);
    }
    if (json.room) {
      unlockedRoomSecretsByRoom.set(roomId, json.room);
    }
    return {
      valid: true,
      role: json.role,
      roomRole: json.roomRole ?? null,
      displayName: json.displayName,
      room: json.room,
      session: json.session,
    };
  }

  async getRoomMembers(roomId: string): Promise<RoomMembersResult> {
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/members`, {
      headers: this.getAuthHeaders(roomId),
    });
    const json = (await res.json()) as Partial<RoomMembersResult> & {
      expired?: boolean;
      error?: string;
    };
    if (res.status === 410 || json.expired) throw new RoomExpiredError(json.error);
    if (!res.ok) {
      throw new Error(json.error || 'تعذر جلب كشف طلبة الشعبة.');
    }
    return {
      members: Array.isArray(json.members) ? sortMembersForRoster(json.members) : [],
      totalCount: typeof json.totalCount === 'number' ? json.totalCount : 0,
    };
  }

  async registerStudentMember(roomId: string, fullName: string): Promise<RoomMembersResult> {
    const check = validateTripleName(fullName);
    if (!check.valid) {
      throw new Error(check.error || 'يرجى إدخال الاسم الثلاثي الكامل.');
    }
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/members/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeaders(roomId),
      },
      body: JSON.stringify({ fullName: check.cleaned }),
    });
    const json = (await res.json()) as Partial<RoomMembersResult> & {
      expired?: boolean;
      error?: string;
    };
    if (res.status === 410 || json.expired) throw new RoomExpiredError(json.error);
    if (!res.ok) {
      throw new Error(json.error || 'تعذر تسجيل اسم الطالب في الكشف.');
    }
    saveRegisteredStudentNameForRoom(roomId, check.cleaned);
    return {
      members: Array.isArray(json.members) ? sortMembersForRoster(json.members) : [],
      totalCount: typeof json.totalCount === 'number' ? json.totalCount : 0,
    };
  }

  async removeRoomMember(roomId: string, memberId: string): Promise<RoomMembersResult> {
    const res = await fetch(
      `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(memberId)}`,
      {
        method: 'DELETE',
        headers: this.getAuthHeaders(roomId),
      }
    );
    const json = (await res.json()) as Partial<RoomMembersResult> & {
      expired?: boolean;
      error?: string;
    };
    if (res.status === 410 || json.expired) throw new RoomExpiredError(json.error);
    if (!res.ok) {
      throw new Error(json.error || 'تعذر إزالة الطالب من الكشف.');
    }
    return {
      members: Array.isArray(json.members) ? sortMembersForRoster(json.members) : [],
      totalCount: typeof json.totalCount === 'number' ? json.totalCount : 0,
    };
  }
}

const cloudAdapter = new CloudApiAdapter();

export let dataService: DataAdapter = localFallbackAdapter;
let roomCreationPinRequired = false;

export function isRoomCreationPinRequired(): boolean {
  return roomCreationPinRequired;
}

export async function initDataService(): Promise<'cloud' | 'local'> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      dataService = localFallbackAdapter;
      return 'local';
    }
    const health = (await res.json()) as {
      supabaseConfigured?: boolean;
      tablesReady?: boolean;
      roomCreationPinRequired?: boolean;
    };
    roomCreationPinRequired = Boolean(health.roomCreationPinRequired);
    if (health.supabaseConfigured && health.tablesReady) {
      dataService = cloudAdapter;
      return 'cloud';
    }
  } catch {
    // Offline or standalone static build -> fallback to local adapter
  }
  dataService = localFallbackAdapter;
  return 'local';
}

export async function fetchRoomActivityLogs(roomId: string): Promise<ActivityLogEntry[]> {
  if (dataService.adapterType !== 'cloud') {
    const loaded = await localFallbackAdapter.load(roomId);
    return loaded.activityLogs ?? [];
  }
  const token = roomTokensByRoom.get(roomId);
  if (!token) return [];
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/activity-logs`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 410) {
    const json = (await res.json()) as { error?: string };
    throw new RoomExpiredError(json.error);
  }
  if (!res.ok) return [];
  const json = (await res.json()) as { logs?: ActivityLogEntry[] };
  return Array.isArray(json.logs) ? json.logs : [];
}

export async function fetchRoomMembers(roomId: string): Promise<RoomMembersResult> {
  return dataService.getRoomMembers(roomId);
}

export async function registerStudentMember(
  roomId: string,
  fullName: string
): Promise<RoomMembersResult> {
  return dataService.registerStudentMember(roomId, fullName);
}

export async function removeRoomMember(
  roomId: string,
  memberId: string
): Promise<RoomMembersResult> {
  return dataService.removeRoomMember(roomId, memberId);
}

export async function syncStudentEngagement(
  roomId: string,
  action:
    | { type: 'ack'; announcementId: string }
    | { type: 'vote'; announcementId: string; optionId: string }
    | { type: 'question'; announcementId: string; author: string; text: string }
): Promise<HubData | null> {
  if (dataService.adapterType !== 'cloud') return null;

  let endpoint = '';
  let body: Record<string, string> = {};
  if (action.type === 'ack') {
    endpoint = `/api/rooms/${encodeURIComponent(roomId)}/announcements/${encodeURIComponent(
      action.announcementId
    )}/ack`;
  } else if (action.type === 'vote') {
    endpoint = `/api/rooms/${encodeURIComponent(roomId)}/announcements/${encodeURIComponent(
      action.announcementId
    )}/vote`;
    body = { optionId: action.optionId };
  } else {
    endpoint = `/api/rooms/${encodeURIComponent(roomId)}/announcements/${encodeURIComponent(
      action.announcementId
    )}/questions`;
    body = { author: action.author, text: action.text };
  }

  const token = roomTokensByRoom.get(roomId);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { data?: HubData; expired?: boolean; error?: string };
  if (res.status === 410 || json.expired) {
    throw new RoomExpiredError(json.error);
  }
  if (!res.ok || !json.data) {
    throw new Error(json.error || 'تعذر حفظ التفاعل مع الخادم.');
  }
  return json.data;
}

export function getActiveRoomId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_ROOM_KEY);
  } catch {
    return null;
  }
}

export function setActiveRoomId(roomId: string | null): void {
  try {
    if (roomId) {
      window.localStorage.setItem(ACTIVE_ROOM_KEY, roomId);
    } else {
      window.localStorage.removeItem(ACTIVE_ROOM_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function getRoomSession(roomId: string | null): AuthenticatedRoomSession | null {
  if (!roomId) return null;
  try {
    const raw = window.sessionStorage.getItem(`${ROOM_SESSION_KEY_PREFIX}${roomId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthenticatedRoomSession;
    if (
      !parsed ||
      parsed.roomId !== roomId ||
      (parsed.role !== 'student' &&
        parsed.role !== 'representative' &&
        parsed.role !== 'department_head')
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setRoomSession(
  roomId: string | null,
  session: AuthenticatedRoomSession | null
): void {
  if (!roomId) return;
  try {
    const key = `${ROOM_SESSION_KEY_PREFIX}${roomId}`;
    if (session) {
      window.sessionStorage.setItem(key, JSON.stringify(session));
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export function clearRoomSession(roomId: string | null): void {
  setRoomSession(roomId, null);
  setRepSessionRole(roomId, null);
  clearRepAuthToken(roomId);
}

export function getSavedRooms(): SavedRoomRecord[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedRoomRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addSavedRoom(
  roomId: string,
  lastRole?: RoomRole,
  displayName?: string
): SavedRoomRecord[] {
  const existing = getSavedRooms().filter((item) => item.roomId !== roomId);
  const next: SavedRoomRecord[] = [
    { roomId, lastVisitedAt: new Date().toISOString(), lastRole, displayName },
    ...existing,
  ];
  try {
    window.localStorage.setItem(SAVED_ROOMS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function removeSavedRoom(roomId: string): SavedRoomRecord[] {
  const next = getSavedRooms().filter((item) => item.roomId !== roomId);
  try {
    window.localStorage.setItem(SAVED_ROOMS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function getRepSessionRole(roomId: string | null): RepRole | null {
  if (!roomId) return null;
  try {
    const val = window.sessionStorage.getItem(`${REP_ROLE_KEY_PREFIX}${roomId}`);
    if (val === 'representative' || val === 'department_head' || val === 'assistant') return val;
    if (val === 'rep') return 'representative';
    return null;
  } catch {
    return null;
  }
}

export function setRepSessionRole(roomId: string | null, role: RepRole | null): void {
  if (!roomId) return;
  try {
    const key = `${REP_ROLE_KEY_PREFIX}${roomId}`;
    if (role) {
      window.sessionStorage.setItem(key, role);
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export function getRepSessionUnlocked(roomId: string | null): boolean {
  return getRepSessionRole(roomId) !== null;
}

// Per-room browser-level Acknowledgment tracking ("تم العلم")
export function getAcknowledgedAnnouncementIds(roomId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${ACK_KEY_PREFIX}${roomId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markAnnouncementAcknowledged(roomId: string, announcementId: string): boolean {
  const existing = getAcknowledgedAnnouncementIds(roomId);
  if (existing.includes(announcementId)) return false;
  try {
    window.localStorage.setItem(
      `${ACK_KEY_PREFIX}${roomId}`,
      JSON.stringify([...existing, announcementId])
    );
  } catch {
    // Ignore
  }
  return true;
}

// Per-room browser-level Poll Vote tracking
export function getPollVotes(roomId: string): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(`${POLL_VOTE_KEY_PREFIX}${roomId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordPollVote(roomId: string, announcementId: string, optionId: string): boolean {
  const existing = getPollVotes(roomId);
  if (existing[announcementId]) return false;
  try {
    window.localStorage.setItem(
      `${POLL_VOTE_KEY_PREFIX}${roomId}`,
      JSON.stringify({ ...existing, [announcementId]: optionId })
    );
  } catch {
    // Ignore
  }
  return true;
}

// Private Per-Room Student Grade Profile (stored exclusively on the student's device)
export function getRoomGradeProfile(roomId: string): RoomGradeProfile {
  const fallback: RoomGradeProfile = {
    roomId,
    system: 'courses',
    courseworkWeight: 40,
    entries: {},
    updatedAt: new Date().toISOString(),
  };
  try {
    const raw = window.localStorage.getItem(`${GRADES_KEY_PREFIX}${roomId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as RoomGradeProfile;
    if (!parsed || typeof parsed !== 'object' || parsed.roomId !== roomId) return fallback;
    return {
      ...fallback,
      ...parsed,
      entries: parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {},
    };
  } catch {
    return fallback;
  }
}

export function saveRoomGradeProfile(roomId: string, profile: RoomGradeProfile): void {
  try {
    const scoped: RoomGradeProfile = {
      ...profile,
      roomId,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(`${GRADES_KEY_PREFIX}${roomId}`, JSON.stringify(scoped));
  } catch {
    // Ignore storage access errors
  }
}

export function clearRoomGradeProfile(roomId: string): void {
  try {
    window.localStorage.removeItem(`${GRADES_KEY_PREFIX}${roomId}`);
  } catch {
    // Ignore
  }
}

// Contributors Badge Helpers (room-scoped)
export const CONTRIBUTOR_BADGE_META: Record<
  ContributorBadgeType,
  { emoji: string; label: string; shortLabel: string }
> = {
  star: { emoji: '⭐', label: 'مساهم متميز', shortLabel: 'مساهم متميز' },
  summaries: { emoji: '📚', label: 'صانع ملخصات', shortLabel: 'صانع ملخصات' },
  reminders: { emoji: '⏰', label: 'منبّه المواعيد', shortLabel: 'منبّه المواعيد' },
  helper: { emoji: '🤝', label: 'داعم الزملاء', shortLabel: 'داعم الزملاء' },
};

export function findContributorByName(
  contributors: ContributorHonor[] | undefined,
  authorName: string | undefined
): ContributorHonor | undefined {
  if (!contributors || !authorName) return undefined;
  const target = normalizeHierarchyPart(authorName);
  if (!target) return undefined;
  return contributors.find((c) => normalizeHierarchyPart(c.studentName) === target);
}

// Deep Link & Ready-to-Share Message Generators (strictly exposes studentCode only)
export function buildRoomDeepLink(studentCode: string): string {
  if (typeof window === 'undefined') return `?room=${encodeURIComponent(studentCode)}`;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?room=${encodeURIComponent(studentCode)}`;
}

export function buildRoomInviteShareMessage(room: RoomInfo): string {
  const code = room.studentCode || room.roomCode;
  const link = buildRoomDeepLink(code);
  const instLabel = room.institutionName || room.university;
  const catLabel = room.institutionCategory
    ? ` (${getInstitutionCategoryLabel(room.institutionCategory)})`
    : '';
  const shiftLabel = getStudyShiftLabel(room.studyShift);
  return [
    `🎓 *${room.roomName}*`,
    `🏛️ ${instLabel}${catLabel} — ${room.college}`,
    `📚 ${room.departmentName || room.department} | ${room.academicStage || room.stage} (${room.section} · ${shiftLabel})`,
    `🔑 رمز دخول الطالب: ${code}`,
    ``,
    `🔗 رابط الدخول المباشر لمتابعة التبليغات والملازم والجدول:`,
    link,
  ].join('\n');
}

const CATEGORY_SHARE_LABELS: Record<Announcement['category'], string> = {
  urgent: 'عاجل 🚨',
  lecture: 'محاضرات 📘',
  exam: 'امتحانات 📝',
  general: 'عام 📌',
  official: 'توجيه رسمي من رئيس القسم 🏛️',
};

export function buildAnnouncementShareMessage(
  ann: Announcement,
  room: RoomInfo,
  subjectName?: string
): string {
  const code = room.studentCode || room.roomCode;
  const link = buildRoomDeepLink(code);
  const lines = [
    `📢 *${ann.title}*`,
    `🏫 ${room.roomName} (${room.department} - ${room.section})`,
    `🏷️ التصنيف: ${CATEGORY_SHARE_LABELS[ann.category]}${subjectName ? ` | المادة: ${subjectName}` : ''}`,
    ``,
    ann.body,
  ];
  if (ann.attachment) {
    lines.push(``, `📎 مرفق: ${ann.attachment.title}`);
  }
  lines.push(``, `🔗 رابط الغرفة المباشر:`, link);
  return lines.join('\n');
}

export function buildMaterialShareMessage(
  mat: StudyMaterial,
  room: RoomInfo,
  subjectName?: string
): string {
  const code = room.studentCode || room.roomCode;
  const link = buildRoomDeepLink(code);
  return [
    `📚 *ملف / ملزمة جديدة: ${mat.title}*`,
    `${subjectName ? `📖 المادة: ${subjectName} | ` : ''}الصيغة: ${mat.fileFormat} (${mat.sizeLabel})`,
    `🏫 ${room.roomName} (${room.department} - ${room.section})`,
    ``,
    `🔗 افتح الغرفة للتحميل والمعاينة:`,
    link,
  ].join('\n');
}

export function getSyncStatus(isOnline: boolean, lastSyncedAt?: string): SyncStatus {
  if (!isOnline) {
    return {
      mode: 'offline',
      label: 'وضع دون اتصال',
      tooltipTitle: 'العمل دون إنترنت مفعّل',
      tooltipBody: 'تصفح بيانات الغرفة النشطة والجدول والملازم المحفوظة محلياً، وستتزامن أي تغييرات عند عودة الشبكة.',
      lastSyncedAt,
    };
  }

  if (dataService.adapterType === 'cloud') {
    return {
      mode: 'cloud',
      label: 'متزامن سحابياً',
      tooltipTitle: 'المزامنة السحابية مفعّلة',
      tooltipBody: 'تتزامن التبليغات والملازم والجدول تلقائياً مع الخادم السحابي عبر جميع أجهزة الطلبة.',
      lastSyncedAt,
    };
  }

  return {
    mode: 'local',
    label: 'تخزين محلي',
    tooltipTitle: 'وضع التخزين المحلي المعزول + ذاكرة عدم الاتصال (PWA)',
    tooltipBody: 'بيانات كل غرفة معزولة ومخزنة محلياً حسب roomId مع دعم العمل دون إنترنت وتثبيت التطبيق.',
    lastSyncedAt,
  };
}

export type WebNotificationState = NotificationPermission | 'unsupported';

export function getNotificationPermission(): WebNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestUrgentNotificationPermission(): Promise<WebNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const permission = await window.Notification.requestPermission();
    return permission;
  } catch {
    return 'denied';
  }
}

export function sendUrgentBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (window.Notification.permission !== 'granted') {
    return false;
  }
  try {
    const trimmedBody = body.length > 140 ? `${body.slice(0, 140)}...` : body;
    new window.Notification(`تبليغ عاجل — ${title}`, {
      body: trimmedBody,
      dir: 'rtl',
      lang: 'ar',
      tag: `urgent-${Date.now()}`,
    });
    return true;
  } catch {
    return false;
  }
}

export function formatArabicDate(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('ar-IQ', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'الآن';
  if (diffMins < 60) return `منذ ${diffMins} دقيقة`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `منذ ${diffHours} ساعة`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'أمس';
  if (diffDays < 7) return `منذ ${diffDays} أيام`;
  return formatArabicDate(isoString);
}

export function formatTime12Ar(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return time24;
  const period = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr ?? '00'} ${period}`;
}

export function getDaysRemaining(dateStr: string): number {
  const target = new Date(`${dateStr}T23:59:59`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = target.getTime() - today.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function triggerMaterialDownload(
  item: Pick<StudyMaterial, 'title' | 'dataUrl' | 'url' | 'previewSections' | 'uploadedAt' | 'sizeLabel'> | AttachmentRef
): void {
  if ('dataUrl' in item && item.dataUrl) {
    const a = document.createElement('a');
    a.href = item.dataUrl;
    a.download = item.title.endsWith('.pdf') ? item.title : `${item.title}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  if ('url' in item && item.url && !item.url.startsWith('#')) {
    const a = document.createElement('a');
    a.href = item.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  const sections = 'previewSections' in item && item.previewSections?.length
    ? item.previewSections
    : ['محتوى دراسي مرفق من منصة الدفعة.'];

  const htmlContent = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${item.title}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 720px; margin: 40px auto; padding: 24px; line-height: 1.8; color: #0f172a; }
    h1 { font-size: 22px; border-bottom: 1px solid #cbd5e1; padding-bottom: 12px; }
    .meta { color: #475569; font-size: 13px; margin-bottom: 24px; }
    li { margin-bottom: 10px; }
  </style>
</head>
<body>
  <h1>${item.title}</h1>
  <div class="meta">منصة الدفعة · ${'uploadedAt' in item ? item.uploadedAt : ''} ${item.sizeLabel ? `· ${item.sizeLabel}` : ''}</div>
  <ul>
    ${sections.map((s) => `<li>${s}</li>`).join('\n    ')}
  </ul>
</body>
</html>`;

  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  const safeName = item.title.replace(/\.pdf$/i, '').replace(/[^\u0600-\u06FF\w\s-]/g, '');
  a.download = `${safeName || 'study-material'}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

const ICS_DAY_MAP: Record<WeekDay, { jsDay: number; byDay: string }> = {
  sunday: { jsDay: 0, byDay: 'SU' },
  monday: { jsDay: 1, byDay: 'MO' },
  tuesday: { jsDay: 2, byDay: 'TU' },
  wednesday: { jsDay: 3, byDay: 'WE' },
  thursday: { jsDay: 4, byDay: 'TH' },
};

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsLocalDateTime(date: Date, time24: string): string {
  const [hStr = '09', mStr = '00'] = time24.split(':');
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = hStr.padStart(2, '0');
  const mm = mStr.padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}00`;
}

function formatIcsUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

export function downloadWeeklyScheduleIcs(
  schedule: ScheduleEntry[],
  cohortTitle = 'منصة الدفعة'
): void {
  const now = new Date();
  const dtStamp = formatIcsUtcStamp(now);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CohortHub//University Schedule//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`الجدول الأسبوعي - ${cohortTitle}`)}`,
  ];

  for (const entry of schedule) {
    const dayMeta = ICS_DAY_MAP[entry.day];
    if (!dayMeta) continue;

    const firstDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const deltaDays = (dayMeta.jsDay - firstDate.getDay() + 7) % 7;
    firstDate.setDate(firstDate.getDate() + deltaDays);

    const dtStart = formatIcsLocalDateTime(firstDate, entry.startTime);
    const dtEnd = formatIcsLocalDateTime(firstDate, entry.endTime);
    const summary = `${entry.subjectName} (${entry.sessionType})`;
    const description = `التدريسي: ${entry.instructor} — نوع المحاضرة: ${entry.sessionType}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${entry.id}@cohorthub.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${dayMeta.byDay};COUNT=15`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `LOCATION:${escapeIcsText(entry.hall)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');

  const icsContent = `${lines.join('\r\n')}\r\n`;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = 'weekly-schedule.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export function downloadSingleExamIcs(exam: ExamEntry, cohortTitle = 'منصة الدفعة'): void {
  const now = new Date();
  const dtStamp = formatIcsUtcStamp(now);
  const eventDate = new Date(`${exam.date}T00:00:00`);
  if (Number.isNaN(eventDate.getTime())) return;

  const dtStart = formatIcsLocalDateTime(eventDate, exam.time);
  const [hStr = '10', mStr = '00'] = exam.time.split(':');
  const endHour = Math.min(23, Number(hStr) + 1);
  const dtEnd = formatIcsLocalDateTime(
    eventDate,
    `${String(endHour).padStart(2, '0')}:${mStr}`
  );

  const kindLabel = exam.kind === 'exam' ? 'امتحان' : 'موعد تسليم';
  const summary = `${kindLabel}: ${exam.subjectName} — ${exam.title}`;
  const description = exam.notes ? `${cohortTitle} — ${exam.notes}` : cohortTitle;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CohortHub//Exam Event//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${exam.id}@cohorthub.local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(exam.hall)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const icsContent = `${lines.join('\r\n')}\r\n`;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = `${exam.id}-event.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
