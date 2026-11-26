import {
  SEED_HUB_DATA_BY_ROOM,
  SEED_ROOMS,
  buildCohortMetaFromRoom,
  createInitialRoomHubData,
} from '../data/seedData';
import {
  Announcement,
  AttachmentRef,
  ContributorBadgeType,
  ContributorHonor,
  CreateRoomInput,
  CreateRoomOutcome,
  DataAdapter,
  ExamEntry,
  HubData,
  RepRole,
  RoomGradeProfile,
  RoomInfo,
  SavedRoomRecord,
  ScheduleEntry,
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
const ACK_KEY_PREFIX = 'cohort_hub_acks_v2_';
const POLL_VOTE_KEY_PREFIX = 'cohort_hub_poll_votes_v2_';
const GRADES_KEY_PREFIX = 'cohort_hub_grades_v1_';

export function getRoomDataStorageKey(roomId: string): string {
  return `${ROOM_DATA_KEY_PREFIX}${roomId}`;
}

function normalizeHierarchyPart(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

function isSameHierarchy(a: Pick<RoomInfo, 'university' | 'college' | 'department' | 'stage' | 'section'>, b: Pick<CreateRoomInput, 'university' | 'college' | 'department' | 'stage' | 'section'>): boolean {
  return (
    normalizeHierarchyPart(a.university) === normalizeHierarchyPart(b.university) &&
    normalizeHierarchyPart(a.college) === normalizeHierarchyPart(b.college) &&
    normalizeHierarchyPart(a.department) === normalizeHierarchyPart(b.department) &&
    normalizeHierarchyPart(a.stage) === normalizeHierarchyPart(b.stage) &&
    normalizeHierarchyPart(a.section) === normalizeHierarchyPart(b.section)
  );
}

function readRoomsRegistrySync(): RoomInfo[] {
  try {
    const raw = window.localStorage.getItem(ROOMS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(SEED_ROOMS));
      return structuredClone(SEED_ROOMS);
    }
    const parsed = JSON.parse(raw) as RoomInfo[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(SEED_ROOMS));
      return structuredClone(SEED_ROOMS);
    }
    const existingIds = new Set(parsed.map((r) => r.roomId));
    const missingSeeds = SEED_ROOMS.filter((s) => !existingIds.has(s.roomId));
    if (missingSeeds.length > 0) {
      const merged = [...parsed, ...missingSeeds];
      window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
    return parsed;
  } catch {
    return structuredClone(SEED_ROOMS);
  }
}

function writeRoomsRegistrySync(rooms: RoomInfo[]): void {
  window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(rooms));
}

function generateUniqueRoomCode(rooms: RoomInfo[], department: string): string {
  const existingCodes = new Set(rooms.map((r) => r.roomCode.toUpperCase()));
  const asciiPrefix = department
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase();
  const prefix = asciiPrefix.length >= 2 ? asciiPrefix : 'RM';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  for (let attempt = 0; attempt < 40; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `${prefix}-${suffix}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  return `RM-${Date.now().toString(36).slice(-4).toUpperCase()}`;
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
        roomCode: roomInfo.roomCode,
        universityName: roomInfo.university,
        collegeName: roomInfo.college,
        departmentName: roomInfo.department,
        stageLabel: roomInfo.stage,
        sectionLabel: roomInfo.section,
        roomName: roomInfo.roomName,
      }
    : payload.meta;

  return {
    roomId,
    meta,
    announcements: (payload.announcements ?? [])
      .filter((a) => !a.roomId || a.roomId === roomId)
      .map((a) => ({ ...a, roomId })),
    subjects: (payload.subjects ?? [])
      .filter((s) => !s.roomId || s.roomId === roomId)
      .map((s) => ({ ...s, roomId })),
    materials: (payload.materials ?? [])
      .filter((m) => !m.roomId || m.roomId === roomId)
      .map((m) => ({ ...m, roomId })),
    schedule: (payload.schedule ?? [])
      .filter((sch) => !sch.roomId || sch.roomId === roomId)
      .map((sch) => ({ ...sch, roomId })),
    exams: (payload.exams ?? [])
      .filter((ex) => !ex.roomId || ex.roomId === roomId)
      .map((ex) => ({ ...ex, roomId })),
    contributors: (payload.contributors ?? [])
      .filter((c) => !c.roomId || c.roomId === roomId)
      .map((c) => ({ ...c, roomId })),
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
    return rooms.find((r) => r.roomCode.toUpperCase() === normalized) ?? null;
  }

  async createRoom(input: CreateRoomInput): Promise<CreateRoomOutcome> {
    const rooms = readRoomsRegistrySync();
    const existing = rooms.find((r) => isSameHierarchy(r, input));
    if (existing) {
      return { status: 'duplicate', existingRoom: existing };
    }

    const roomId = `room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const roomCode = generateUniqueRoomCode(rooms, input.department);
    const repPasscode = generateSixDigitPasscode();

    const room: RoomInfo = {
      roomId,
      roomCode,
      repPasscode,
      university: input.university.trim(),
      college: input.college.trim(),
      department: input.department.trim(),
      stage: input.stage.trim(),
      section: input.section.trim(),
      roomName: input.roomName.trim(),
      semesterLabel: input.semesterLabel?.trim() || 'الفصل الدراسي الأول 2026–2027',
      repName: input.repName.trim() || 'ممثل الدفعة',
      createdAt: new Date().toISOString(),
      isDemo: false,
    };

    const initialData = createInitialRoomHubData(room);
    const nextRooms = [room, ...rooms];
    writeRoomsRegistrySync(nextRooms);
    window.localStorage.setItem(getRoomDataStorageKey(roomId), JSON.stringify(initialData));

    return { status: 'created', result: { room, data: initialData } };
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
    const rooms = readRoomsRegistrySync();
    const roomInfo = rooms.find((r) => r.roomId === roomId);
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

  async verifyRepPasscode(roomId: string, code: string): Promise<VerifyPasscodeResult> {
    const rooms = readRoomsRegistrySync();
    const room = rooms.find((r) => r.roomId === roomId);
    if (!room) return { valid: false, role: null };
    const trimmed = code.trim();
    if (trimmed === room.repPasscode) {
      return { valid: true, role: 'rep' };
    }
    if (room.assistantPasscode && trimmed === room.assistantPasscode) {
      return { valid: true, role: 'assistant' };
    }
    return { valid: false, role: null };
  }
}

export const dataService: DataAdapter = new LocalStorageAdapter();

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

export function addSavedRoom(roomId: string): SavedRoomRecord[] {
  const existing = getSavedRooms().filter((item) => item.roomId !== roomId);
  const next: SavedRoomRecord[] = [
    { roomId, lastVisitedAt: new Date().toISOString() },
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
    if (val === 'rep' || val === 'assistant') return val;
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

// Deep Link & Ready-to-Share Message Generators
export function buildRoomDeepLink(roomCode: string): string {
  if (typeof window === 'undefined') return `?room=${encodeURIComponent(roomCode)}`;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?room=${encodeURIComponent(roomCode)}`;
}

export function buildRoomInviteShareMessage(room: RoomInfo): string {
  const link = buildRoomDeepLink(room.roomCode);
  return [
    `🎓 *${room.roomName}*`,
    `🏛️ ${room.university} — ${room.college}`,
    `📚 ${room.department} | ${room.stage} (${room.section})`,
    `🔑 رمز الغرفة: ${room.roomCode}`,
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
};

export function buildAnnouncementShareMessage(
  ann: Announcement,
  room: RoomInfo,
  subjectName?: string
): string {
  const link = buildRoomDeepLink(room.roomCode);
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
  const link = buildRoomDeepLink(room.roomCode);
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
