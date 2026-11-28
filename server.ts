import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  SEED_HUB_DATA_BY_ROOM,
  SEED_ROOMS,
  buildCohortMetaFromRoom,
  createInitialRoomHubData,
} from './src/data/seedData.ts';
import type {
  ActivityLogEntry,
  AuthenticatedRoomSession,
  CreateRoomInput,
  HubData,
  InstitutionCategory,
  MaterialType,
  ProgramDurationYears,
  ProgramType,
  RepRole,
  RoomInfo,
  RoomMember,
  RoomMemberRole,
  RoomMembersResult,
  RoomRole,
  SemesterTerm,
  StudyShift,
} from './src/types/hub.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_SUPABASE_URL = 'https://netxopfnfwkdfjqkhncm.supabase.co';

const PROGRAM_DURATION_YEARS: Record<ProgramType, ProgramDurationYears> = {
  diploma: 2,
  bachelor: 4,
  five_year: 5,
};

function resolveSafeSupabaseUrl(raw: string | undefined): string {
  const cleaned = (raw ?? '').trim().replace(/^["']|["']$/g, '').trim();
  if (!cleaned || cleaned.startsWith('MY_')) {
    return DEFAULT_SUPABASE_URL;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fall through to Postgres hostname extraction or default
  }

  const pgMatch = cleaned.match(/db\.([a-z0-9-]+)\.supabase\.co/i);
  if (pgMatch?.[1]) {
    return `https://${pgMatch[1]}.supabase.co`;
  }

  console.warn(
    '[server] Ignoring invalid SUPABASE_URL value; falling back to configured project HTTPS URL.'
  );
  return DEFAULT_SUPABASE_URL;
}

const SUPABASE_URL = resolveSafeSupabaseUrl(process.env.SUPABASE_URL);
const SUPABASE_SERVICE_ROLE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  ''
)
  .trim()
  .replace(/^["']|["']$/g, '')
  .trim();

const isSupabaseConfigured =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_SERVICE_ROLE_KEY) &&
  !SUPABASE_SERVICE_ROLE_KEY.startsWith('MY_');

let supabase: SupabaseClient | null = null;
if (isSupabaseConfigured) {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  } catch (err) {
    console.warn(
      '[server] Failed to initialize Supabase client; running in local fallback mode:',
      err instanceof Error ? err.message : err
    );
    supabase = null;
  }
}

const SESSION_SECRET: Buffer = process.env.SESSION_SECRET?.trim()
  ? Buffer.from(process.env.SESSION_SECRET.trim(), 'utf8')
  : crypto.randomBytes(32);

const ROOM_CREATION_PIN = (process.env.ROOM_CREATION_PIN ?? '')
  .trim()
  .replace(/^["']|["']$/g, '')
  .trim();

const EXPIRED_ROOM_AR_MESSAGE =
  'انتهت الفترة الزمنية لهذه الغرفة الدراسية وتم إغلاقها وحذف بياناتها تلقائياً';

function verifyRoomCreationPin(candidate: string): boolean {
  if (!ROOM_CREATION_PIN) return true;
  const expectedDigest = crypto.createHash('sha256').update(ROOM_CREATION_PIN, 'utf8').digest();
  const actualDigest = crypto.createHash('sha256').update(candidate.trim(), 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}

interface DbRoomRow {
  room_id: string;
  room_code: string;
  student_code?: string | null;
  student_code_hash?: string | null;
  rep_code_hash?: string | null;
  rep_code_preview?: string | null;
  head_code_hash?: string | null;
  head_code_preview?: string | null;
  rep_passcode_hash: string;
  rep_passcode_preview: string | null;
  assistant_passcode_hash: string | null;
  assistant_passcode_preview: string | null;
  program_type?: ProgramType | null;
  duration_years?: number | null;
  program_duration_years?: number | null;
  expires_at?: string | null;
  university: string;
  college: string;
  department: string;
  stage: string;
  section: string;
  institution_name?: string | null;
  institution_category?: string | null;
  college_type?: string | null;
  department_name?: string | null;
  study_shift?: string | null;
  academic_stage?: string | null;
  room_name: string;
  semester_label: string;
  rep_name: string;
  head_name?: string | null;
  created_by_name?: string | null;
  created_by_role?: string | null;
  is_demo: boolean;
  created_at: string;
}

interface DbRoomDataRow {
  room_id: string;
  payload: HubData;
  author_name?: string | null;
  author_role?: string | null;
  updated_at: string;
}

interface DbActivityLogRow {
  id: number;
  room_id: string;
  actor_name: string;
  actor_role: RoomRole;
  action_type: string;
  target_title: string;
  created_at: string;
}

interface DbRoomMemberRow {
  id: string;
  room_id: string;
  full_name: string;
  normalized_name: string;
  role: RoomMemberRole;
  joined_at: string;
  last_seen_at: string;
}

interface DbCohortMaterialRow {
  id: string;
  room_id: string;
  subject_id: string;
  semester: SemesterTerm;
  subject_name: string;
  material_category: MaterialType;
  title: string;
  file_format: 'PDF' | 'LINK';
  size_label: string;
  url: string | null;
  author_name: string | null;
  created_by_name: string | null;
  created_by_role: RoomRole | null;
  uploaded_at: string;
  created_at?: string;
}

type TokenRole = RoomRole | 'assistant';

interface TokenClaims {
  roomId: string;
  role: TokenRole;
  displayName: string;
  exp: number;
}

function hashPasscode(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeHash(plain: string, stored: string | null | undefined): boolean {
  if (!plain || !stored) return false;
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const expected = Buffer.from(hexHash, 'hex');
  const candidate = crypto.scryptSync(plain, salt, 32);
  if (expected.length !== candidate.length) return false;
  return crypto.timingSafeEqual(expected, candidate);
}

function signRoomToken(roomId: string, role: TokenRole, displayName: string): string {
  const claims: TokenClaims = {
    roomId,
    role,
    displayName: displayName.trim().slice(0, 80) || 'مستخدم الغرفة',
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyRoomToken(
  authHeader: string | undefined,
  expectedRoomId: string
): TokenClaims | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payloadB64 || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as TokenClaims;
    const validRoles: TokenRole[] = ['student', 'representative', 'department_head', 'assistant'];
    if (
      !parsed ||
      typeof parsed.roomId !== 'string' ||
      !validRoles.includes(parsed.role) ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp || parsed.roomId !== expectedRoomId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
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

function normalizeMemberName(name: string): string {
  return normalizeHierarchyPart(name);
}

function isGenericDisplayName(name: string): boolean {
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

function isMissingRelationError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybe = err as { code?: string; message?: string };
  const msg = (maybe.message ?? '').toLowerCase();
  return (
    maybe.code === '42P01' ||
    maybe.code === 'PGRST205' ||
    maybe.code === '42703' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

function resolveMaterialSemester(semester?: unknown, term?: unknown): SemesterTerm {
  if (semester === 'second') return 'second';
  if (semester === 'first') return 'first';
  if (typeof term === 'string' && (term.includes('الثاني') || term.toLowerCase().includes('second'))) {
    return 'second';
  }
  return 'first';
}

function normalizeMaterialCategory(raw: unknown): MaterialType {
  if (raw === 'lecture' || raw === 'summary' || raw === 'lab' || raw === 'exam_bank') {
    return raw;
  }
  return 'lecture';
}

function sortMembersForRoster(members: RoomMember[]): RoomMember[] {
  return [...members].sort((a, b) => {
    if (a.role !== b.role) {
      return a.role === 'representative' ? -1 : 1;
    }
    return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
  });
}

function normalizeInstitutionCategory(raw: unknown): InstitutionCategory | undefined {
  if (
    raw === 'public_university' ||
    raw === 'technical_university' ||
    raw === 'private_institution' ||
    raw === 'technical_institute' ||
    raw === 'custom'
  ) {
    return raw;
  }
  return undefined;
}

function normalizeStudyShift(raw: unknown): StudyShift {
  return raw === 'evening' ? 'evening' : 'morning';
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
    normalizeStudyShift(a.studyShift) === normalizeStudyShift(b.studyShift)
  );
}

function generateFourCharSuffix(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return suffix;
}

function generateUniqueStudentCode(existingCodes: Set<string>, _department?: string): string {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const candidate = `STD-${generateFourCharSuffix()}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  return `STD-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function generateRoleAccessCode(prefix: 'REP' | 'HEAD', excludeCodes: string[] = []): string {
  const excluded = new Set(excludeCodes.map((c) => c.trim().toUpperCase()));
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const candidate = `${prefix}-${generateFourCharSuffix()}`;
    if (!excluded.has(candidate.toUpperCase())) {
      return candidate;
    }
  }
  return `${prefix}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function generateSixDigitPasscode(exclude?: string): string {
  for (let i = 0; i < 20; i += 1) {
    const candidate = String(crypto.randomInt(100000, 1000000));
    if (candidate !== exclude) return candidate;
  }
  return String(crypto.randomInt(100000, 1000000));
}

function computeExpiresAt(createdAtIso: string, durationYears: ProgramDurationYears): string {
  const d = new Date(createdAtIso);
  d.setUTCFullYear(d.getUTCFullYear() + durationYears);
  return d.toISOString();
}

function resolveProgramMeta(programType: unknown): {
  programType: ProgramType;
  durationYears: ProgramDurationYears;
} {
  if (programType === 'diploma') {
    return { programType: 'diploma', durationYears: PROGRAM_DURATION_YEARS.diploma };
  }
  if (programType === 'five_year') {
    return { programType: 'five_year', durationYears: PROGRAM_DURATION_YEARS.five_year };
  }
  return { programType: 'bachelor', durationYears: PROGRAM_DURATION_YEARS.bachelor };
}

function isRowExpired(row: Pick<DbRoomRow, 'expires_at'>): boolean {
  if (!row.expires_at) return false;
  const ts = new Date(row.expires_at).getTime();
  return !Number.isNaN(ts) && ts <= Date.now();
}

function mapDbRowToRoomInfo(
  row: DbRoomRow,
  includePrivilegedSecrets: 'none' | 'representative' | 'department_head' = 'none'
): RoomInfo {
  const studentCode = (row.student_code || row.room_code).toUpperCase();
  const programType: ProgramType =
    row.program_type === 'diploma' || row.program_type === 'five_year'
      ? row.program_type
      : 'bachelor';
  const durationYears: ProgramDurationYears =
    row.duration_years === 2 || row.duration_years === 5 ? row.duration_years : 4;
  const expiresAt = row.expires_at || computeExpiresAt(row.created_at, durationYears);

  const showRep = includePrivilegedSecrets === 'representative' || row.is_demo;
  const showHead = includePrivilegedSecrets === 'department_head' || row.is_demo;

  return {
    roomId: row.room_id,
    roomCode: studentCode,
    studentCode,
    repCode: showRep ? row.rep_code_preview ?? row.rep_passcode_preview ?? undefined : undefined,
    headCode: showHead ? row.head_code_preview ?? undefined : undefined,
    repPasscode: showRep ? row.rep_code_preview ?? row.rep_passcode_preview ?? '' : '',
    assistantPasscode:
      includePrivilegedSecrets !== 'none' && row.assistant_passcode_preview
        ? row.assistant_passcode_preview
        : undefined,
    programType,
    durationYears,
    expiresAt,
    university: row.institution_name || row.university,
    college: row.college,
    department: row.department_name || row.department,
    stage: row.academic_stage || row.stage,
    section: row.section,
    institutionName: row.institution_name || row.university,
    institutionCategory: normalizeInstitutionCategory(row.institution_category),
    collegeType: row.college_type || row.college,
    departmentName: row.department_name || row.department,
    studyShift: normalizeStudyShift(row.study_shift),
    academicStage: row.academic_stage || row.stage,
    roomName: row.room_name,
    semesterLabel: row.semester_label,
    repName: row.rep_name,
    headName: row.head_name ?? undefined,
    createdAt: row.created_at,
    isDemo: row.is_demo,
  };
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
      const semester = resolveMaterialSemester(s.semester, s.term);
      return {
        ...s,
        roomId,
        semester,
        term: s.term || (semester === 'second' ? 'الكورس الثاني' : 'الكورس الأول'),
      };
    });

  const subjectLookup = new Map(normalizedSubjects.map((s) => [s.id, s]));

  const normalizedMaterials = (payload.materials ?? [])
    .filter((m) => !m.roomId || m.roomId === roomId)
    .map((m) => {
      const subj = subjectLookup.get(m.subjectId);
      const category = normalizeMaterialCategory(m.materialCategory ?? m.type);
      const semester = resolveMaterialSemester(m.semester ?? subj?.semester, subj?.term);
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
        id: rawMember.id || `mem-${norm.slice(0, 12)}-${Date.now()}`,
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

function mapDbMemberRow(row: DbRoomMemberRow): RoomMember {
  return {
    id: row.id,
    roomId: row.room_id,
    fullName: row.full_name,
    normalizedName: row.normalized_name,
    role: row.role === 'representative' ? 'representative' : 'student',
    joinedAt: row.joined_at,
    lastSeenAt: row.last_seen_at,
  };
}

async function syncPayloadMembersCache(
  client: SupabaseClient,
  roomId: string,
  members: RoomMember[]
): Promise<void> {
  try {
    const { data: dataRow } = await client
      .from('cohort_room_data')
      .select('payload')
      .eq('room_id', roomId)
      .maybeSingle();
    if (!dataRow) return;
    const payload = (dataRow as DbRoomDataRow).payload;
    const sorted = sortMembersForRoster(members);
    const updatedPayload: HubData = {
      ...payload,
      roomId,
      members: sorted,
      memberCount: sorted.length,
    };
    await client
      .from('cohort_room_data')
      .update({ payload: updatedPayload, updated_at: new Date().toISOString() })
      .eq('room_id', roomId);
  } catch {
    // Non-fatal cache sync
  }
}

async function getRoomMembersForRoom(
  client: SupabaseClient,
  roomId: string
): Promise<RoomMembersResult> {
  const { data: rows, error } = await client
    .from('room_members')
    .select('*')
    .eq('room_id', roomId)
    .order('joined_at', { ascending: true });

  if (!error && Array.isArray(rows)) {
    let mapped = sortMembersForRoster((rows as DbRoomMemberRow[]).map(mapDbMemberRow));
    if (mapped.length === 0) {
      const { data: dataRow } = await client
        .from('cohort_room_data')
        .select('payload')
        .eq('room_id', roomId)
        .maybeSingle();
      const payloadMembers = ((dataRow as DbRoomDataRow | null)?.payload?.members ?? []).filter(
        (m) => m && m.fullName
      );
      if (payloadMembers.length > 0) {
        const rowsToInsert = payloadMembers.map((m) => ({
          id: m.id || `mem-${crypto.randomBytes(4).toString('hex')}`,
          room_id: roomId,
          full_name: m.fullName.trim().replace(/\s+/g, ' '),
          normalized_name: normalizeMemberName(m.normalizedName || m.fullName),
          role: m.role === 'representative' ? 'representative' : 'student',
          joined_at: m.joinedAt || new Date().toISOString(),
          last_seen_at: m.lastSeenAt || new Date().toISOString(),
        }));
        await client
          .from('room_members')
          .upsert(rowsToInsert, { onConflict: 'room_id,normalized_name' });
        mapped = sortMembersForRoster(payloadMembers);
      }
    }
    return { members: mapped, totalCount: mapped.length };
  }

  if (error && !isMissingRelationError(error)) {
    throw error;
  }

  // Fallback when room_members table has not yet been applied to Supabase
  const { data: dataRow } = await client
    .from('cohort_room_data')
    .select('payload')
    .eq('room_id', roomId)
    .maybeSingle();
  const payload = (dataRow as DbRoomDataRow | null)?.payload;
  const members = sortMembersForRoster(
    (payload?.members ?? []).filter((m) => !m.roomId || m.roomId === roomId)
  );
  return { members, totalCount: members.length };
}

async function upsertRoomMember(
  client: SupabaseClient,
  roomId: string,
  rawFullName: string,
  role: RoomMemberRole
): Promise<{ member: RoomMember | null; members: RoomMember[]; totalCount: number }> {
  const cleanedName = rawFullName.trim().replace(/\s+/g, ' ');
  const normalizedName = normalizeMemberName(cleanedName);
  if (!cleanedName || !normalizedName || isGenericDisplayName(cleanedName)) {
    const current = await getRoomMembersForRoom(client, roomId);
    return { member: null, ...current };
  }

  const nowIso = new Date().toISOString();

  // Primary SQL path via room_members table
  const { data: existingRow, error: lookupErr } = await client
    .from('room_members')
    .select('*')
    .eq('room_id', roomId)
    .eq('normalized_name', normalizedName)
    .maybeSingle();

  if (!lookupErr) {
    let savedMember: RoomMember;
    if (existingRow) {
      const typedExisting = existingRow as DbRoomMemberRow;
      const nextRole: RoomMemberRole =
        typedExisting.role === 'representative' || role === 'representative'
          ? 'representative'
          : 'student';
      const { data: updatedRow, error: updErr } = await client
        .from('room_members')
        .update({
          full_name: cleanedName,
          role: nextRole,
          last_seen_at: nowIso,
        })
        .eq('id', typedExisting.id)
        .eq('room_id', roomId)
        .select('*')
        .single();
      if (updErr) throw updErr;
      savedMember = mapDbMemberRow(updatedRow as DbRoomMemberRow);
    } else {
      const newId = `mem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const { data: insertedRow, error: insErr } = await client
        .from('room_members')
        .upsert(
          {
            id: newId,
            room_id: roomId,
            full_name: cleanedName,
            normalized_name: normalizedName,
            role,
            joined_at: nowIso,
            last_seen_at: nowIso,
          },
          { onConflict: 'room_id,normalized_name' }
        )
        .select('*')
        .single();
      if (insErr) throw insErr;
      savedMember = mapDbMemberRow(insertedRow as DbRoomMemberRow);
    }

    const latest = await getRoomMembersForRoom(client, roomId);
    await syncPayloadMembersCache(client, roomId, latest.members);
    return { member: savedMember, ...latest };
  }

  if (!isMissingRelationError(lookupErr)) {
    throw lookupErr;
  }

  // Fallback path when room_members table hasn't been created yet
  const current = await getRoomMembersForRoom(client, roomId);
  const existingIdx = current.members.findIndex(
    (m) => normalizeMemberName(m.normalizedName || m.fullName) === normalizedName
  );
  let nextMembers: RoomMember[];
  let savedMember: RoomMember;
  if (existingIdx >= 0) {
    const existing = current.members[existingIdx];
    savedMember = {
      ...existing,
      fullName: cleanedName,
      normalizedName,
      role: existing.role === 'representative' || role === 'representative' ? 'representative' : 'student',
      lastSeenAt: nowIso,
    };
    nextMembers = current.members.map((m, i) => (i === existingIdx ? savedMember : m));
  } else {
    savedMember = {
      id: `mem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      roomId,
      fullName: cleanedName,
      normalizedName,
      role,
      joinedAt: nowIso,
      lastSeenAt: nowIso,
    };
    nextMembers = [...current.members, savedMember];
  }
  const sorted = sortMembersForRoster(nextMembers);
  await syncPayloadMembersCache(client, roomId, sorted);
  return { member: savedMember, members: sorted, totalCount: sorted.length };
}

async function removeRoomMemberFromRoom(
  client: SupabaseClient,
  roomId: string,
  memberId: string
): Promise<RoomMembersResult> {
  const { error: delErr } = await client
    .from('room_members')
    .delete()
    .eq('id', memberId)
    .eq('room_id', roomId);

  if (delErr && !isMissingRelationError(delErr)) {
    throw delErr;
  }

  const { data: dataRow } = await client
    .from('cohort_room_data')
    .select('payload')
    .eq('room_id', roomId)
    .maybeSingle();

  if (dataRow) {
    const payload = (dataRow as DbRoomDataRow).payload;
    const filtered = (payload.members ?? []).filter((m) => m.id !== memberId);
    await syncPayloadMembersCache(client, roomId, filtered);
  }

  return getRoomMembersForRoom(client, roomId);
}

async function syncMaterialsToTable(
  client: SupabaseClient,
  roomId: string,
  payload: HubData
): Promise<void> {
  try {
    const subjectMap = new Map(payload.subjects.map((s) => [s.id, s]));
    const rows: DbCohortMaterialRow[] = payload.materials.map((m) => {
      const subj = subjectMap.get(m.subjectId);
      const category = normalizeMaterialCategory(m.materialCategory ?? m.type);
      const semester = resolveMaterialSemester(m.semester ?? subj?.semester, subj?.term);
      return {
        id: m.id,
        room_id: roomId,
        subject_id: m.subjectId,
        semester,
        subject_name: m.subjectName?.trim() || subj?.name || 'مادة عامة',
        material_category: category,
        title: m.title,
        file_format: m.fileFormat === 'LINK' ? 'LINK' : 'PDF',
        size_label: m.sizeLabel,
        url: m.url ?? null,
        author_name: m.authorName ?? null,
        created_by_name: m.createdByName ?? null,
        created_by_role: m.createdByRole ?? null,
        uploaded_at: m.uploadedAt || new Date().toISOString().slice(0, 10),
      };
    });

    const { error: delErr } = await client
      .from('cohort_materials')
      .delete()
      .eq('room_id', roomId);
    if (delErr && isMissingRelationError(delErr)) return;

    if (rows.length > 0) {
      await client.from('cohort_materials').upsert(rows, { onConflict: 'id' });
    }
  } catch {
    // Non-fatal if cohort_materials table hasn't been created yet
  }
}

async function purgeRoomFromSupabase(client: SupabaseClient, roomId: string): Promise<void> {
  try {
    const { data: files } = await client.storage.from('room-files').list(roomId);
    if (files && files.length > 0) {
      const paths = files.map((f) => `${roomId}/${f.name}`);
      await client.storage.from('room-files').remove(paths);
    }
  } catch {
    // Storage bucket may not exist yet; safe to ignore
  }
  await client.from('cohort_rooms').delete().eq('room_id', roomId);
}

let lastCleanupAt = 0;
async function cleanupExpiredRooms(client: SupabaseClient, force = false): Promise<number> {
  const now = Date.now();
  if (!force && now - lastCleanupAt < 30_000) {
    return 0;
  }
  lastCleanupAt = now;

  try {
    const nowIso = new Date(now).toISOString();
    const { data: expiredRows, error } = await client
      .from('cohort_rooms')
      .select('room_id')
      .lte('expires_at', nowIso);

    if (error || !expiredRows || expiredRows.length === 0) {
      return 0;
    }

    for (const row of expiredRows as { room_id: string }[]) {
      await purgeRoomFromSupabase(client, row.room_id);
    }
    return expiredRows.length;
  } catch {
    return 0;
  }
}

async function fetchActiveRoomOrFail(
  client: SupabaseClient,
  roomId: string,
  res: Response
): Promise<DbRoomRow | null> {
  const { data: row, error } = await client
    .from('cohort_rooms')
    .select('*')
    .eq('room_id', roomId)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message || 'تعذر التحقق من الغرفة.' });
    return null;
  }
  if (!row) {
    res.status(404).json({ error: 'الغرفة المطلوبة غير موجودة.' });
    return null;
  }

  const typed = row as DbRoomRow;
  if (isRowExpired(typed)) {
    await purgeRoomFromSupabase(client, roomId);
    res.status(410).json({
      expired: true,
      error: EXPIRED_ROOM_AR_MESSAGE,
    });
    return null;
  }

  return typed;
}

async function recordActivityLog(
  client: SupabaseClient,
  roomId: string,
  actorName: string,
  actorRole: RoomRole,
  actionType: string,
  targetTitle: string
): Promise<void> {
  try {
    await client.from('cohort_activity_logs').insert({
      room_id: roomId,
      actor_name: actorName.slice(0, 80),
      actor_role: actorRole,
      action_type: actionType.slice(0, 80),
      target_title: targetTitle.slice(0, 200),
      created_at: new Date().toISOString(),
    });
  } catch {
    // Non-fatal if activity_logs table wasn't created yet on older DB
  }
}

function summarizePayloadDiff(
  prev: HubData | null,
  next: HubData,
  actorRole: RoomRole
): { actionType: string; targetTitle: string } {
  if (!prev) {
    return { actionType: 'تحديث بيانات الغرفة', targetTitle: next.meta.roomName };
  }
  if (next.announcements.length > prev.announcements.length) {
    const newest = next.announcements[0];
    return {
      actionType:
        actorRole === 'department_head' || newest?.category === 'official'
          ? 'نشر توجيه رسمي'
          : 'نشر تبليغ جديد',
      targetTitle: newest?.title ?? '',
    };
  }
  if (next.announcements.length < prev.announcements.length) {
    return { actionType: 'حذف تبليغ', targetTitle: `${prev.announcements.length - next.announcements.length} تبليغ` };
  }
  if (next.materials.length > prev.materials.length) {
    return { actionType: 'رفع ملزمة جديدة', targetTitle: next.materials[0]?.title ?? '' };
  }
  if (next.subjects.length > prev.subjects.length) {
    return {
      actionType: 'إضافة مادة دراسية',
      targetTitle: next.subjects[next.subjects.length - 1]?.name ?? '',
    };
  }
  if (next.schedule.length !== prev.schedule.length) {
    return { actionType: 'تحديث الجدول الأسبوعي', targetTitle: `${next.schedule.length} حصة` };
  }
  if (next.exams.length !== prev.exams.length) {
    return { actionType: 'تحديث مواعيد الامتحانات', targetTitle: `${next.exams.length} موعد` };
  }
  if ((next.contributors?.length ?? 0) > (prev.contributors?.length ?? 0)) {
    return {
      actionType: 'تكريم طالب في لوحة الشرف',
      targetTitle: next.contributors?.[0]?.studentName ?? '',
    };
  }
  return { actionType: 'تحديث محتوى الغرفة', targetTitle: next.meta.roomName };
}

let seedPromise: Promise<void> | null = null;

async function ensureSeeded(client: SupabaseClient): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const { data: existing, error } = await client
      .from('cohort_rooms')
      .select('room_id')
      .limit(1);

    if (error) {
      throw error;
    }

    if (existing && existing.length > 0) {
      return;
    }

    const roomRows: DbRoomRow[] = SEED_ROOMS.map((room) => {
      const repSecret = room.repCode || room.repPasscode;
      const headSecret = room.headCode || `HEAD-${room.roomCode}`;
      const studentCode = (room.studentCode || room.roomCode).toUpperCase();
      return {
        room_id: room.roomId,
        room_code: studentCode,
        student_code: studentCode,
        student_code_hash: hashPasscode(studentCode),
        rep_code_hash: hashPasscode(repSecret),
        rep_code_preview: room.isDemo ? repSecret : null,
        head_code_hash: hashPasscode(headSecret),
        head_code_preview: room.isDemo ? headSecret : null,
        rep_passcode_hash: hashPasscode(repSecret),
        rep_passcode_preview: room.isDemo ? repSecret : null,
        assistant_passcode_hash: room.assistantPasscode
          ? hashPasscode(room.assistantPasscode)
          : null,
        assistant_passcode_preview: null,
        program_type: room.programType,
        duration_years: room.durationYears,
        program_duration_years: room.durationYears,
        expires_at: room.expiresAt,
        university: room.university,
        college: room.college,
        department: room.department,
        stage: room.stage,
        section: room.section,
        institution_name: room.institutionName || room.university,
        institution_category: room.institutionCategory ?? 'public_university',
        college_type: room.collegeType ?? room.college,
        department_name: room.departmentName || room.department,
        study_shift: normalizeStudyShift(room.studyShift),
        academic_stage: room.academicStage || room.stage,
        room_name: room.roomName,
        semester_label: room.semesterLabel,
        rep_name: room.repName,
        head_name: room.headName ?? null,
        created_by_name: room.repName,
        created_by_role: 'representative',
        is_demo: Boolean(room.isDemo),
        created_at: room.createdAt,
      };
    });

    const { error: insertRoomsErr } = await client
      .from('cohort_rooms')
      .upsert(roomRows, { onConflict: 'room_id' });

    if (insertRoomsErr) throw insertRoomsErr;

    const dataRows = SEED_ROOMS.map((room) => ({
      room_id: room.roomId,
      payload: SEED_HUB_DATA_BY_ROOM[room.roomId] ?? createInitialRoomHubData(room),
      updated_at: new Date().toISOString(),
    }));

    const { error: insertDataErr } = await client
      .from('cohort_room_data')
      .upsert(dataRows, { onConflict: 'room_id' });

    if (insertDataErr) throw insertDataErr;

    // Best-effort sync of initial members and materials into dedicated tables
    for (const row of dataRows) {
      const members = (row.payload.members ?? []).map((m) => ({
        id: m.id,
        room_id: row.room_id,
        full_name: m.fullName,
        normalized_name: normalizeMemberName(m.normalizedName || m.fullName),
        role: m.role,
        joined_at: m.joinedAt,
        last_seen_at: m.lastSeenAt,
      }));
      if (members.length > 0) {
        try {
          await client
            .from('room_members')
            .upsert(members, { onConflict: 'room_id,normalized_name' });
        } catch {
          // Ignore if room_members table is not yet provisioned
        }
      }
      await syncMaterialsToTable(client, row.room_id, row.payload);
    }
  })().catch((err) => {
    seedPromise = null;
    throw err;
  });

  return seedPromise;
}

function getSafeRoomParam(req: Request): string {
  const raw = req.params.roomId;
  const val = Array.isArray(raw) ? raw[0] : raw;
  return (val ?? '').trim();
}

async function createServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '5mb' }));

  // Background TTL cleanup every 15 minutes
  if (supabase) {
    const client = supabase;
    const sweepTimer = setInterval(() => {
      void cleanupExpiredRooms(client, true);
    }, 15 * 60 * 1000);
    sweepTimer.unref();
  }

  app.get('/api/health', async (_req: Request, res: Response) => {
    const pinRequired = Boolean(ROOM_CREATION_PIN);
    if (!supabase) {
      res.json({
        ok: true,
        supabaseConfigured: false,
        tablesReady: false,
        supabaseUrl: SUPABASE_URL,
        roomCreationPinRequired: pinRequired,
      });
      return;
    }

    try {
      const { error } = await supabase.from('cohort_rooms').select('room_id').limit(1);
      if (error) {
        res.json({
          ok: true,
          supabaseConfigured: true,
          tablesReady: false,
          supabaseUrl: SUPABASE_URL,
          roomCreationPinRequired: pinRequired,
          message: error.message,
        });
        return;
      }
      await ensureSeeded(supabase);
      await cleanupExpiredRooms(supabase);
      res.json({
        ok: true,
        supabaseConfigured: true,
        tablesReady: true,
        supabaseUrl: SUPABASE_URL,
        roomCreationPinRequired: pinRequired,
      });
    } catch (err) {
      res.json({
        ok: true,
        supabaseConfigured: true,
        tablesReady: false,
        supabaseUrl: SUPABASE_URL,
        roomCreationPinRequired: pinRequired,
        message: err instanceof Error ? err.message : 'Supabase check failed',
      });
    }
  });

  function requireSupabase(_req: Request, res: Response): SupabaseClient | null {
    if (!supabase) {
      res.status(503).json({
        error: 'لم يتم تفعيل مفتاح Supabase على الخادم بعد.',
      });
      return null;
    }
    return supabase;
  }

  app.get('/api/rooms', async (_req: Request, res: Response) => {
    const client = requireSupabase(_req, res);
    if (!client) return;
    try {
      await ensureSeeded(client);
      await cleanupExpiredRooms(client);
      const { data, error } = await client
        .from('cohort_rooms')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const rooms = ((data ?? []) as DbRoomRow[])
        .filter((row) => !isRowExpired(row))
        .map((row) => mapDbRowToRoomInfo(row, 'none'));
      res.json({ rooms });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر جلب قائمة الغرف.',
      });
    }
  });

  app.get('/api/rooms/by-code/:code', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const rawCode = Array.isArray(req.params.code) ? req.params.code[0] : req.params.code;
    const normalized = (rawCode ?? '').trim().toUpperCase();
    if (!normalized) {
      res.status(400).json({ error: 'رمز الغرفة مطلوب.' });
      return;
    }

    try {
      await ensureSeeded(client);
      await cleanupExpiredRooms(client);
      const { data, error } = await client
        .from('cohort_rooms')
        .select('*')
        .or(`student_code.ilike.${normalized},room_code.ilike.${normalized}`)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        res.status(404).json({ room: null });
        return;
      }
      const typed = data as DbRoomRow;
      if (isRowExpired(typed)) {
        await purgeRoomFromSupabase(client, typed.room_id);
        res.status(410).json({
          expired: true,
          error: EXPIRED_ROOM_AR_MESSAGE,
        });
        return;
      }
      res.json({ room: mapDbRowToRoomInfo(typed, 'none') });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر البحث عن الغرفة.',
      });
    }
  });

  // Role-gated room login endpoint enforcing strict distinct codes per role
  app.post('/api/rooms/join-by-code', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;

    const role = req.body?.role as RoomRole | undefined;
    const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const requestedRoomId =
      typeof req.body?.roomId === 'string' ? req.body.roomId.trim() : '';
    const roomQuery =
      typeof req.body?.roomQuery === 'string' ? req.body.roomQuery.trim() : '';

    if (role !== 'student' && role !== 'representative' && role !== 'department_head') {
      res.status(400).json({ error: 'يرجى تحديد نوع الحساب (طالب، ممثل شعبة، أو رئيس قسم).' });
      return;
    }

    if (!accessCode) {
      res.status(400).json({ error: 'يرجى إدخال رمز الدخول الخاص بهذا الدور.' });
      return;
    }

    if ((role === 'representative' || role === 'department_head') && displayName.length < 2) {
      res.status(400).json({ error: 'يرجى إدخال الاسم الكامل للمتابعة.' });
      return;
    }

    try {
      await ensureSeeded(client);
      await cleanupExpiredRooms(client);

      let candidates: DbRoomRow[] = [];
      if (requestedRoomId) {
        const { data: oneRow, error } = await client
          .from('cohort_rooms')
          .select('*')
          .eq('room_id', requestedRoomId)
          .maybeSingle();
        if (error) throw error;
        if (oneRow) candidates = [oneRow as DbRoomRow];
      } else {
        const { data: allRows, error } = await client.from('cohort_rooms').select('*');
        if (error) throw error;
        candidates = (allRows ?? []) as DbRoomRow[];
        if (roomQuery) {
          const normQuery = roomQuery.toUpperCase();
          candidates = candidates.filter(
            (r) =>
              r.room_id.toUpperCase() === normQuery ||
              r.room_code.toUpperCase() === normQuery ||
              (r.student_code ?? '').toUpperCase() === normQuery
          );
          if (candidates.length === 0) {
            res.status(404).json({
              error: `لم يتم العثور على غرفة بالمعرّف «${roomQuery}» أو أنها منتهية الصلاحية.`,
            });
            return;
          }
        }
      }

      const normalizedCode = accessCode.toUpperCase();
      let matchedRow: DbRoomRow | null = null;

      for (const row of candidates) {
        if (role === 'student') {
          const rowStudentCode = (row.student_code || row.room_code || '').toUpperCase();
          const hashMatches = verifyPasscodeHash(normalizedCode, row.student_code_hash);
          if (rowStudentCode === normalizedCode || hashMatches) {
            matchedRow = row;
            break;
          }
        } else if (role === 'representative') {
          if (
            verifyPasscodeHash(accessCode, row.rep_code_hash) ||
            verifyPasscodeHash(accessCode, row.rep_passcode_hash)
          ) {
            matchedRow = row;
            break;
          }
        } else if (role === 'department_head') {
          if (verifyPasscodeHash(accessCode, row.head_code_hash)) {
            matchedRow = row;
            break;
          }
        }
      }

      if (!matchedRow) {
        const roleLabel =
          role === 'student'
            ? 'الطالب'
            : role === 'representative'
            ? 'ممثل الشعبة'
            : 'رئيس القسم';
        res.status(403).json({
          error: `رمز الدخول غير صحيح أو لا يطابق صلاحيات حساب «${roleLabel}».`,
        });
        return;
      }

      if (isRowExpired(matchedRow)) {
        await purgeRoomFromSupabase(client, matchedRow.room_id);
        res.status(410).json({
          expired: true,
          error: EXPIRED_ROOM_AR_MESSAGE,
        });
        return;
      }

      const isSilentRefresh = Boolean(req.body?.isSilentRefresh);
      const safeDisplayName =
        role === 'student'
          ? displayName || 'طالب في الدفعة'
          : displayName;
      const room = mapDbRowToRoomInfo(
        matchedRow,
        role === 'representative'
          ? 'representative'
          : role === 'department_head'
          ? 'department_head'
          : 'none'
      );
      if (role === 'representative') {
        room.repCode = accessCode;
        room.repPasscode = accessCode;
      } else if (role === 'department_head') {
        room.headCode = accessCode;
      }

      // Register or update student/representative in cohort roster (room_members)
      let memberCount: number | undefined;
      try {
        if (role === 'student' && !isSilentRefresh && !isGenericDisplayName(displayName)) {
          const rosterRes = await upsertRoomMember(client, room.roomId, displayName, 'student');
          memberCount = rosterRes.totalCount;
        } else if (role === 'representative' && !isGenericDisplayName(displayName)) {
          const rosterRes = await upsertRoomMember(
            client,
            room.roomId,
            displayName,
            'representative'
          );
          memberCount = rosterRes.totalCount;
        } else {
          const rosterRes = await getRoomMembersForRoom(client, room.roomId);
          memberCount = rosterRes.totalCount;
        }
      } catch {
        // Non-fatal if roster sync encounters transient issue
      }

      const nowIso = new Date().toISOString();
      const session: AuthenticatedRoomSession = {
        roomId: room.roomId,
        role,
        displayName: safeDisplayName,
        expiresAt: room.expiresAt,
        authenticatedAt: nowIso,
      };
      const token = signRoomToken(room.roomId, role, safeDisplayName);

      if (role === 'representative' || role === 'department_head') {
        await recordActivityLog(
          client,
          room.roomId,
          safeDisplayName,
          role,
          role === 'department_head' ? 'دخول رئيس القسم' : 'دخول ممثل الشعبة',
          room.roomName
        );
      }

      res.json({ room, session, token, memberCount });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر التحقق من رمز الدخول.',
      });
    }
  });

  app.post('/api/rooms', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;

    const body = req.body as Partial<CreateRoomInput> | undefined;
    const rawInstitution =
      typeof body?.institutionName === 'string' && body.institutionName.trim()
        ? body.institutionName.trim()
        : typeof body?.university === 'string'
        ? body.university.trim()
        : '';
    const university = rawInstitution.slice(0, 140);
    const institutionCategory =
      normalizeInstitutionCategory(body?.institutionCategory) ?? 'custom';
    const collegeType =
      typeof body?.collegeType === 'string' && body.collegeType.trim()
        ? body.collegeType.trim().slice(0, 140)
        : undefined;
    const college = (
      typeof body?.college === 'string' && body.college.trim()
        ? body.college.trim()
        : collegeType ?? ''
    ).slice(0, 140);
    const rawDept =
      typeof body?.departmentName === 'string' && body.departmentName.trim()
        ? body.departmentName.trim()
        : typeof body?.department === 'string'
        ? body.department.trim()
        : '';
    const department = rawDept.slice(0, 140);
    const rawStage =
      typeof body?.academicStage === 'string' && body.academicStage.trim()
        ? body.academicStage.trim()
        : typeof body?.stage === 'string'
        ? body.stage.trim()
        : '';
    const stage = rawStage.slice(0, 80);
    const studyShift = normalizeStudyShift(body?.studyShift);
    const section = (typeof body?.section === 'string' ? body.section.trim() : '').slice(0, 60);
    const roomName = (typeof body?.roomName === 'string' ? body.roomName.trim() : '').slice(0, 160);
    const repName =
      typeof body?.repName === 'string' && body.repName.trim()
        ? body.repName.trim().slice(0, 100)
        : 'ممثل الدفعة';
    const headName =
      typeof body?.headName === 'string' && body.headName.trim()
        ? body.headName.trim().slice(0, 100)
        : undefined;
    const semesterLabel =
      typeof body?.semesterLabel === 'string' && body.semesterLabel.trim()
        ? body.semesterLabel.trim().slice(0, 100)
        : 'الفصل الدراسي الأول 2026–2027';
    const creatorRole: 'representative' | 'department_head' =
      body?.creatorRole === 'department_head' ? 'department_head' : 'representative';
    const { programType, durationYears } = resolveProgramMeta(body?.programType);
    const creationPin = typeof body?.creationPin === 'string' ? body.creationPin : '';
    const customRoomSlugRaw =
      typeof body?.customRoomSlug === 'string' ? body.customRoomSlug.trim().toLowerCase() : '';

    if (ROOM_CREATION_PIN && !verifyRoomCreationPin(creationPin)) {
      res.status(403).json({
        error: 'مفتاح التفعيل غير صحيح؛ إنشاء الغرف الجديدة متاح للمخولين فقط.',
      });
      return;
    }

    if (customRoomSlugRaw && !/^[a-z0-9_-]{3,48}$/.test(customRoomSlugRaw)) {
      res.status(400).json({
        error: 'معرّف الغرفة المختصر يجب أن يتكون من 3 إلى 48 حرفاً إنجليزياً أو رقماً أو شرطة.',
      });
      return;
    }

    if (!university || !college || !department || !stage || !section || !roomName) {
      res.status(400).json({ error: 'يرجى إكمال جميع الحقول المطلوبة.' });
      return;
    }

    try {
      await ensureSeeded(client);
      await cleanupExpiredRooms(client);

      const { data: existingRows, error: listErr } = await client
        .from('cohort_rooms')
        .select('*');
      if (listErr) throw listErr;

      const typedRows = ((existingRows ?? []) as DbRoomRow[]).filter((r) => !isRowExpired(r));
      const existingInfos = typedRows.map((r) => mapDbRowToRoomInfo(r, 'none'));

      if (
        customRoomSlugRaw &&
        typedRows.some((r) => r.room_id.toLowerCase() === customRoomSlugRaw)
      ) {
        res.status(400).json({
          error: `معرّف الغرفة «${customRoomSlugRaw}» مستخدم مسبقاً؛ اختر معرّفاً آخر.`,
        });
        return;
      }

      const duplicate = existingInfos.find((r) =>
        isSameHierarchy(r, { university, college, department, stage, section, studyShift })
      );

      if (duplicate) {
        res.json({ status: 'duplicate', existingRoom: duplicate });
        return;
      }

      const existingStudentCodes = new Set(
        typedRows.flatMap((r) => [
          r.room_code.toUpperCase(),
          (r.student_code ?? '').toUpperCase(),
        ])
      );

      const customStudent = body?.customStudentCode?.trim().toUpperCase();
      const customRep = body?.customRepCode?.trim();
      const customHead = body?.customHeadCode?.trim();

      if (customStudent && existingStudentCodes.has(customStudent)) {
        res.status(400).json({ error: 'رمز الطالب المدخل مستخدم في غرفة أخرى؛ اختر رمزاً مختلفاً.' });
        return;
      }

      const studentCode =
        customStudent && customStudent.length >= 4
          ? customStudent
          : generateUniqueStudentCode(existingStudentCodes, department);
      const repCode =
        customRep && customRep.length >= 4
          ? customRep
          : generateRoleAccessCode('REP', [studentCode]);
      const headCode =
        customHead && customHead.length >= 4
          ? customHead
          : generateRoleAccessCode('HEAD', [studentCode, repCode]);

      const normalizedSet = new Set([
        studentCode.toUpperCase(),
        repCode.toUpperCase(),
        headCode.toUpperCase(),
      ]);
      if (normalizedSet.size !== 3) {
        res.status(400).json({
          error: 'يجب أن تكون رموز الطالب وممثل الشعبة ورئيس القسم الثلاثة مختلفة تماماً.',
        });
        return;
      }

      const roomId =
        customRoomSlugRaw || `room-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const createdAt = new Date().toISOString();
      const expiresAt = computeExpiresAt(createdAt, durationYears);

      const newRoomInfo: RoomInfo = {
        roomId,
        roomCode: studentCode,
        studentCode,
        repCode,
        headCode,
        repPasscode: repCode,
        programType,
        durationYears,
        expiresAt,
        university,
        college,
        department,
        stage,
        section,
        institutionName: university,
        institutionCategory,
        collegeType: collegeType ?? college,
        departmentName: department,
        studyShift,
        academicStage: stage,
        roomName,
        semesterLabel,
        repName,
        headName,
        createdAt,
        isDemo: false,
      };

      const actorDisplayName = creatorRole === 'department_head' ? headName || repName : repName;
      const initialData = createInitialRoomHubData(newRoomInfo);
      const dbRow: DbRoomRow = {
        room_id: roomId,
        room_code: studentCode,
        student_code: studentCode,
        student_code_hash: hashPasscode(studentCode),
        rep_code_hash: hashPasscode(repCode),
        rep_code_preview: null,
        head_code_hash: hashPasscode(headCode),
        head_code_preview: null,
        rep_passcode_hash: hashPasscode(repCode),
        rep_passcode_preview: null,
        assistant_passcode_hash: null,
        assistant_passcode_preview: null,
        program_type: programType,
        duration_years: durationYears,
        program_duration_years: durationYears,
        expires_at: expiresAt,
        university,
        college,
        department,
        stage,
        section,
        institution_name: university,
        institution_category: institutionCategory,
        college_type: collegeType ?? college,
        department_name: department,
        study_shift: studyShift,
        academic_stage: stage,
        room_name: roomName,
        semester_label: semesterLabel,
        rep_name: repName,
        head_name: headName ?? null,
        created_by_name: actorDisplayName,
        created_by_role: creatorRole,
        is_demo: false,
        created_at: createdAt,
      };

      let { error: roomInsertErr } = await client.from('cohort_rooms').insert(dbRow);
      if (roomInsertErr && isMissingRelationError(roomInsertErr)) {
        const {
          institution_name: _in,
          institution_category: _ic,
          college_type: _ct,
          department_name: _dn,
          study_shift: _ss,
          academic_stage: _as,
          ...legacyRow
        } = dbRow;
        const retry = await client.from('cohort_rooms').insert(legacyRow);
        roomInsertErr = retry.error;
      }
      if (roomInsertErr) throw roomInsertErr;

      const { error: dataInsertErr } = await client.from('cohort_room_data').insert({
        room_id: roomId,
        payload: initialData,
        author_name: actorDisplayName,
        author_role: creatorRole,
        updated_at: createdAt,
      });
      if (dataInsertErr) throw dataInsertErr;

      // Auto-register the Class Representative in room_members when room is created
      if (!isGenericDisplayName(repName)) {
        try {
          await upsertRoomMember(client, roomId, repName, 'representative');
        } catch {
          // Non-fatal if room_members table is not provisioned yet
        }
      }

      await recordActivityLog(
        client,
        roomId,
        actorDisplayName,
        creatorRole,
        'إنشاء الغرفة وتحديد مدة الدراسة',
        `${roomName} (${durationYears} سنوات)`
      );

      const session: AuthenticatedRoomSession = {
        roomId,
        role: creatorRole,
        displayName: actorDisplayName,
        expiresAt,
        authenticatedAt: createdAt,
      };
      const token = signRoomToken(roomId, creatorRole, actorDisplayName);

      res.status(201).json({
        status: 'created',
        result: { room: newRoomInfo, data: initialData, session, token },
        repToken: token,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر إنشاء الغرفة.',
      });
    }
  });

  app.post('/api/rooms/:roomId/verify-passcode', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const requestedRole = req.body?.role as RoomRole | undefined;
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';

    if (!roomId || !code) {
      res.json({ valid: false, role: null });
      return;
    }

    try {
      await ensureSeeded(client);
      const typedRow = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRow) return;

      const isHeadMatch = verifyPasscodeHash(code, typedRow.head_code_hash);
      const isRepMatch =
        verifyPasscodeHash(code, typedRow.rep_code_hash) ||
        verifyPasscodeHash(code, typedRow.rep_passcode_hash);
      const isAssistantMatch = verifyPasscodeHash(code, typedRow.assistant_passcode_hash);

      if (requestedRole === 'department_head' && !isHeadMatch) {
        res.json({ valid: false, role: null });
        return;
      }
      if (requestedRole === 'representative' && !isRepMatch && !isAssistantMatch) {
        res.json({ valid: false, role: null });
        return;
      }

      if (isHeadMatch) {
        const actorName = displayName || typedRow.head_name || 'رئيس القسم';
        const token = signRoomToken(roomId, 'department_head', actorName);
        const room = mapDbRowToRoomInfo(typedRow, 'department_head');
        room.headCode = code;
        const session: AuthenticatedRoomSession = {
          roomId,
          role: 'department_head',
          displayName: actorName,
          expiresAt: room.expiresAt,
          authenticatedAt: new Date().toISOString(),
        };
        res.json({
          valid: true,
          role: 'department_head',
          roomRole: 'department_head',
          displayName: actorName,
          token,
          room,
          session,
        });
        return;
      }

      if (isRepMatch) {
        const actorName = displayName || typedRow.rep_name || 'ممثل الشعبة';
        if (!isGenericDisplayName(actorName)) {
          try {
            await upsertRoomMember(client, roomId, actorName, 'representative');
          } catch {
            // Non-fatal
          }
        }
        const token = signRoomToken(roomId, 'representative', actorName);
        const room = mapDbRowToRoomInfo(typedRow, 'representative');
        room.repCode = code;
        room.repPasscode = code;
        const session: AuthenticatedRoomSession = {
          roomId,
          role: 'representative',
          displayName: actorName,
          expiresAt: room.expiresAt,
          authenticatedAt: new Date().toISOString(),
        };
        res.json({
          valid: true,
          role: 'representative',
          roomRole: 'representative',
          displayName: actorName,
          token,
          room,
          session,
        });
        return;
      }

      if (isAssistantMatch) {
        const actorName = displayName || 'مساعد الممثل';
        const token = signRoomToken(roomId, 'assistant', actorName);
        const room = mapDbRowToRoomInfo(typedRow, 'none');
        const session: AuthenticatedRoomSession = {
          roomId,
          role: 'representative',
          displayName: actorName,
          expiresAt: room.expiresAt,
          authenticatedAt: new Date().toISOString(),
        };
        res.json({
          valid: true,
          role: 'assistant',
          roomRole: 'representative',
          displayName: actorName,
          token,
          session,
        });
        return;
      }

      res.json({ valid: false, role: null });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر التحقق من الرمز.',
      });
    }
  });

  app.get('/api/rooms/:roomId/data', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    if (!roomId) {
      res.status(400).json({ error: 'معرّف الغرفة مطلوب.' });
      return;
    }

    try {
      await ensureSeeded(client);
      const typedRoom = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRoom) return;

      const { data: dataRow, error: dataErr } = await client
        .from('cohort_room_data')
        .select('*')
        .eq('room_id', roomId)
        .maybeSingle();

      if (dataErr) throw dataErr;

      const claims = verifyRoomToken(req.headers.authorization, roomId);
      const canViewFullRoster =
        Boolean(claims) &&
        (claims!.role === 'representative' || claims!.role === 'department_head');

      const roomInfo = mapDbRowToRoomInfo(typedRoom, 'none');
      let payloadToReturn: HubData;
      if (!dataRow) {
        const fresh =
          SEED_HUB_DATA_BY_ROOM[roomId] ?? createInitialRoomHubData(roomInfo);
        await client.from('cohort_room_data').upsert(
          {
            room_id: roomId,
            payload: fresh,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'room_id' }
        );
        payloadToReturn = enforceRoomIsolation(roomId, fresh, roomInfo);
      } else {
        const typedDataRow = dataRow as DbRoomDataRow;
        payloadToReturn = enforceRoomIsolation(roomId, typedDataRow.payload, roomInfo);
      }

      const roster = await getRoomMembersForRoom(client, roomId);
      payloadToReturn = {
        ...payloadToReturn,
        memberCount: roster.totalCount,
        members: canViewFullRoster ? roster.members : undefined,
      };

      res.json({ data: payloadToReturn });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر تحميل بيانات الغرفة.',
      });
    }
  });

  // Cohort Student Roster Endpoints (RBAC enforced)
  app.get('/api/rooms/:roomId/members', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول للوصول إلى إحصائيات الشعبة.' });
      return;
    }

    try {
      const activeRoomRow = await fetchActiveRoomOrFail(client, roomId, res);
      if (!activeRoomRow) return;

      const roster = await getRoomMembersForRoom(client, roomId);
      const canViewFullList =
        claims.role === 'representative' || claims.role === 'department_head';

      res.json({
        members: canViewFullList ? roster.members : [],
        totalCount: roster.totalCount,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر تحميل كشف طلبة الشعبة.',
      });
    }
  });

  app.post('/api/rooms/:roomId/members/register', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول برمز الطالب أولاً.' });
      return;
    }

    const rawName = typeof req.body?.fullName === 'string' ? req.body.fullName : '';
    const cleanedName = rawName.trim().replace(/\s+/g, ' ');
    const nameParts = cleanedName.split(' ').filter(Boolean);

    if (cleanedName.length < 4 || nameParts.length < 3 || isGenericDisplayName(cleanedName)) {
      res.status(400).json({
        error: 'يرجى كتابة الاسم الثلاثي الكامل (3 مقاطع على الأقل) لتسجيلك في كشف الشعبة.',
      });
      return;
    }

    try {
      const activeRoomRow = await fetchActiveRoomOrFail(client, roomId, res);
      if (!activeRoomRow) return;

      const result = await upsertRoomMember(client, roomId, cleanedName, 'student');
      const canViewFullList =
        claims.role === 'representative' || claims.role === 'department_head';

      res.json({
        members: canViewFullList ? result.members : [],
        totalCount: result.totalCount,
        member: result.member,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر تسجيل اسم الطالب في الكشف.',
      });
    }
  });

  app.delete('/api/rooms/:roomId/members/:memberId', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims || (claims.role !== 'representative' && claims.role !== 'department_head')) {
      res.status(403).json({
        error: 'حذف الأسماء من كشف طلبة الشعبة متاح حصراً لممثل الشعبة أو رئيس القسم.',
      });
      return;
    }

    const rawMemberId = Array.isArray(req.params.memberId)
      ? req.params.memberId[0]
      : req.params.memberId;
    const memberId = (rawMemberId ?? '').trim();
    if (!memberId) {
      res.status(400).json({ error: 'معرّف الطالب مطلوب.' });
      return;
    }

    try {
      const activeRoomRow = await fetchActiveRoomOrFail(client, roomId, res);
      if (!activeRoomRow) return;

      const before = await getRoomMembersForRoom(client, roomId);
      const target = before.members.find((m) => m.id === memberId);
      const updated = await removeRoomMemberFromRoom(client, roomId, memberId);

      await recordActivityLog(
        client,
        roomId,
        claims.displayName,
        claims.role === 'department_head' ? 'department_head' : 'representative',
        'إزالة سجل من كشف الطلبة',
        target?.fullName ?? memberId
      );

      res.json(updated);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر إزالة الطالب من الكشف.',
      });
    }
  });

  app.get('/api/rooms/:roomId/activity-logs', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims || (claims.role !== 'representative' && claims.role !== 'department_head')) {
      res.status(403).json({
        error: 'سجل النشاط متاح حصراً لممثل الشعبة ورئيس القسم.',
      });
      return;
    }

    try {
      const activeRoomRow = await fetchActiveRoomOrFail(client, roomId, res);
      if (!activeRoomRow) return;

      const { data: logsData, error: logsErr } = await client
        .from('cohort_activity_logs')
        .select('*')
        .eq('room_id', roomId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (!logsErr && Array.isArray(logsData)) {
        const logs: ActivityLogEntry[] = (logsData as DbActivityLogRow[]).map((l) => ({
          id: String(l.id),
          roomId: l.room_id,
          actorName: l.actor_name,
          actorRole: l.actor_role,
          actionType: l.action_type,
          targetTitle: l.target_title,
          createdAt: l.created_at,
        }));
        res.json({ logs });
        return;
      }

      const { data: dataRow } = await client
        .from('cohort_room_data')
        .select('payload')
        .eq('room_id', roomId)
        .maybeSingle();
      const fallbackLogs = ((dataRow as DbRoomDataRow | null)?.payload?.activityLogs ?? []).slice(
        0,
        100
      );
      res.json({ logs: fallbackLogs });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر تحميل سجل النشاط.',
      });
    }
  });

  app.put('/api/rooms/:roomId/data', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims) {
      res.status(401).json({ error: 'تتطلب هذه العملية المصادقة بدور إداري داخل الغرفة.' });
      return;
    }
    if (claims.role === 'student') {
      res.status(403).json({
        error: 'حساب الطالب للقراءة والتفاعل فقط ولا يملك صلاحية تعديل محتوى الغرفة.',
      });
      return;
    }

    const incoming = req.body?.data as HubData | undefined;
    if (!incoming || !Array.isArray(incoming.announcements) || !Array.isArray(incoming.subjects)) {
      res.status(400).json({ error: 'صيغة بيانات الغرفة غير صالحة.' });
      return;
    }

    try {
      const typedRoom = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRoom) return;

      const { data: existingRow, error: existingErr } = await client
        .from('cohort_room_data')
        .select('*')
        .eq('room_id', roomId)
        .maybeSingle();

      if (existingErr) throw existingErr;

      const roomInfo = mapDbRowToRoomInfo(typedRoom, 'none');
      const currentPayload = existingRow
        ? enforceRoomIsolation(roomId, (existingRow as DbRoomDataRow).payload, roomInfo)
        : null;
      let nextPayload = enforceRoomIsolation(roomId, incoming, roomInfo);

      const actorRole: RoomRole =
        claims.role === 'department_head' ? 'department_head' : 'representative';

      // Server-side RBAC: assistant can only update subjects, materials, schedule, exams
      if (claims.role === 'assistant' && currentPayload) {
        nextPayload = {
          ...currentPayload,
          subjects: nextPayload.subjects,
          materials: nextPayload.materials,
          schedule: nextPayload.schedule,
          exams: nextPayload.exams,
          materialsUpdatedAt: nextPayload.materialsUpdatedAt,
          scheduleUpdatedAt: nextPayload.scheduleUpdatedAt,
        };
      }

      // Preserve official directives authored by department_head from deletion/tampering by rep
      if (claims.role === 'representative' && currentPayload) {
        const officialHeadDirectives = currentPayload.announcements.filter(
          (a) => a.createdByRole === 'department_head' || a.category === 'official'
        );
        const incomingIds = new Set(nextPayload.announcements.map((a) => a.id));
        const restoredDirectives = officialHeadDirectives.filter((d) => !incomingIds.has(d.id));
        if (restoredDirectives.length > 0) {
          nextPayload.announcements = [...restoredDirectives, ...nextPayload.announcements];
        }
      }

      // Stamp author attribution on newly created items across all content collections
      const prevAnnIds = new Set((currentPayload?.announcements ?? []).map((a) => a.id));
      nextPayload.announcements = nextPayload.announcements.map((a) =>
        !prevAnnIds.has(a.id)
          ? {
              ...a,
              createdByName: a.createdByName || claims.displayName,
              createdByRole: a.createdByRole || actorRole,
            }
          : a
      );

      const prevSubjIds = new Set((currentPayload?.subjects ?? []).map((s) => s.id));
      nextPayload.subjects = nextPayload.subjects.map((s) =>
        !prevSubjIds.has(s.id)
          ? {
              ...s,
              createdByName: s.createdByName || claims.displayName,
              createdByRole: s.createdByRole || actorRole,
            }
          : s
      );

      const prevMatIds = new Set((currentPayload?.materials ?? []).map((m) => m.id));
      nextPayload.materials = nextPayload.materials.map((m) =>
        !prevMatIds.has(m.id)
          ? {
              ...m,
              createdByName: m.createdByName || claims.displayName,
              createdByRole: m.createdByRole || actorRole,
            }
          : m
      );

      const prevSchIds = new Set((currentPayload?.schedule ?? []).map((s) => s.id));
      nextPayload.schedule = nextPayload.schedule.map((s) =>
        !prevSchIds.has(s.id)
          ? {
              ...s,
              createdByName: s.createdByName || claims.displayName,
              createdByRole: s.createdByRole || actorRole,
            }
          : s
      );

      const prevExamIds = new Set((currentPayload?.exams ?? []).map((ex) => ex.id));
      nextPayload.exams = nextPayload.exams.map((ex) =>
        !prevExamIds.has(ex.id)
          ? {
              ...ex,
              createdByName: ex.createdByName || claims.displayName,
              createdByRole: ex.createdByRole || actorRole,
            }
          : ex
      );

      const prevConIds = new Set((currentPayload?.contributors ?? []).map((c) => c.id));
      nextPayload.contributors = (nextPayload.contributors ?? []).map((c) =>
        !prevConIds.has(c.id)
          ? {
              ...c,
              createdByName: c.createdByName || claims.displayName,
              createdByRole: c.createdByRole || actorRole,
            }
          : c
      );

      const diffSummary = summarizePayloadDiff(currentPayload, nextPayload, actorRole);
      const newLog: ActivityLogEntry = {
        id: `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        roomId,
        actorName: claims.displayName,
        actorRole,
        actionType: diffSummary.actionType,
        targetTitle: diffSummary.targetTitle,
        createdAt: new Date().toISOString(),
      };
      nextPayload.activityLogs = [newLog, ...(currentPayload?.activityLogs ?? [])].slice(0, 100);

      const roster = await getRoomMembersForRoom(client, roomId);
      nextPayload.members = roster.members;
      nextPayload.memberCount = roster.totalCount;

      const { error: saveErr } = await client.from('cohort_room_data').upsert(
        {
          room_id: roomId,
          payload: nextPayload,
          author_name: claims.displayName,
          author_role: actorRole,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_id' }
      );

      if (saveErr) throw saveErr;

      await syncMaterialsToTable(client, roomId, nextPayload);

      await recordActivityLog(
        client,
        roomId,
        claims.displayName,
        actorRole,
        diffSummary.actionType,
        diffSummary.targetTitle
      );

      res.json({ ok: true, data: nextPayload });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر حفظ بيانات الغرفة.',
      });
    }
  });

  // Student & member interactions scoped strictly to roomId and requiring authenticated session token
  app.post('/api/rooms/:roomId/announcements/:annId/ack', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول برمز الغرفة لتأكيد الاطلاع.' });
      return;
    }

    const annIdRaw = Array.isArray(req.params.annId) ? req.params.annId[0] : req.params.annId;
    const annId = (annIdRaw ?? '').trim();
    if (!roomId || !annId) {
      res.status(400).json({ error: 'بيانات الطلب غير مكتملة.' });
      return;
    }

    try {
      const typedRoom = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRoom) return;

      const { data: dataRow, error } = await client
        .from('cohort_room_data')
        .select('*')
        .eq('room_id', roomId)
        .maybeSingle();
      if (error) throw error;
      if (!dataRow) {
        res.status(404).json({ error: 'الغرفة غير موجودة.' });
        return;
      }

      const current = (dataRow as DbRoomDataRow).payload;
      const updated: HubData = {
        ...current,
        roomId,
        announcements: (current.announcements ?? []).map((a) =>
          a.id === annId
            ? { ...a, acknowledgedCount: (a.acknowledgedCount ?? 0) + 1 }
            : a
        ),
      };

      const { error: saveErr } = await client
        .from('cohort_room_data')
        .update({ payload: updated, updated_at: new Date().toISOString() })
        .eq('room_id', roomId);
      if (saveErr) throw saveErr;

      res.json({ ok: true, data: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر تسجيل تأكيد العلم.',
      });
    }
  });

  app.post('/api/rooms/:roomId/announcements/:annId/vote', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول برمز الغرفة للمشاركة في التصويت.' });
      return;
    }

    const annIdRaw = Array.isArray(req.params.annId) ? req.params.annId[0] : req.params.annId;
    const annId = (annIdRaw ?? '').trim();
    const optionId = typeof req.body?.optionId === 'string' ? req.body.optionId.trim() : '';

    if (!roomId || !annId || !optionId) {
      res.status(400).json({ error: 'بيانات التصويت غير مكتملة.' });
      return;
    }

    try {
      const typedRoom = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRoom) return;

      const { data: dataRow, error } = await client
        .from('cohort_room_data')
        .select('*')
        .eq('room_id', roomId)
        .maybeSingle();
      if (error) throw error;
      if (!dataRow) {
        res.status(404).json({ error: 'الغرفة غير موجودة.' });
        return;
      }

      const current = (dataRow as DbRoomDataRow).payload;
      const updated: HubData = {
        ...current,
        roomId,
        announcements: (current.announcements ?? []).map((a) =>
          a.id === annId && a.poll
            ? {
                ...a,
                poll: {
                  ...a.poll,
                  options: a.poll.options.map((opt) =>
                    opt.id === optionId ? { ...opt, votes: opt.votes + 1 } : opt
                  ),
                },
              }
            : a
        ),
      };

      const { error: saveErr } = await client
        .from('cohort_room_data')
        .update({ payload: updated, updated_at: new Date().toISOString() })
        .eq('room_id', roomId);
      if (saveErr) throw saveErr;

      res.json({ ok: true, data: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر تسجيل الصوت.',
      });
    }
  });

  app.post('/api/rooms/:roomId/announcements/:annId/questions', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول برمز الغرفة لإرسال الاستفسار.' });
      return;
    }

    const annIdRaw = Array.isArray(req.params.annId) ? req.params.annId[0] : req.params.annId;
    const annId = (annIdRaw ?? '').trim();
    const author =
      typeof req.body?.author === 'string' && req.body.author.trim()
        ? req.body.author.trim().slice(0, 80)
        : claims.displayName || 'طالب في الدفعة';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 1000) : '';

    if (!roomId || !annId || !text) {
      res.status(400).json({ error: 'نص الاستفسار مطلوب.' });
      return;
    }

    try {
      const typedRoom = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRoom) return;

      const { data: dataRow, error } = await client
        .from('cohort_room_data')
        .select('*')
        .eq('room_id', roomId)
        .maybeSingle();
      if (error) throw error;
      if (!dataRow) {
        res.status(404).json({ error: 'الغرفة غير موجودة.' });
        return;
      }

      const current = (dataRow as DbRoomDataRow).payload;
      const authorRole: RoomRole =
        claims.role === 'department_head'
          ? 'department_head'
          : claims.role === 'representative' || claims.role === 'assistant'
          ? 'representative'
          : 'student';

      const updated: HubData = {
        ...current,
        roomId,
        announcements: (current.announcements ?? []).map((a) =>
          a.id === annId
            ? {
                ...a,
                questions: [
                  ...(a.questions ?? []),
                  {
                    id: `q-${Date.now()}`,
                    author,
                    authorRole,
                    text,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : a
        ),
      };

      const { error: saveErr } = await client
        .from('cohort_room_data')
        .update({ payload: updated, updated_at: new Date().toISOString() })
        .eq('room_id', roomId);
      if (saveErr) throw saveErr;

      res.json({ ok: true, data: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر إرسال الاستفسار.',
      });
    }
  });

  app.post('/api/rooms/:roomId/assistant-passcode', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims || (claims.role !== 'representative' && claims.role !== 'department_head')) {
      res.status(403).json({ error: 'هذه الصلاحية محصورة بممثل الشعبة أو رئيس القسم فقط.' });
      return;
    }

    try {
      const typedRow = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRow) return;

      const nextCode = generateSixDigitPasscode(
        typedRow.rep_code_preview ?? typedRow.rep_passcode_preview ?? undefined
      );
      const nextHash = hashPasscode(nextCode);

      const { data: updatedRow, error: updErr } = await client
        .from('cohort_rooms')
        .update({
          assistant_passcode_hash: nextHash,
          assistant_passcode_preview: nextCode,
        })
        .eq('room_id', roomId)
        .select('*')
        .single();

      if (updErr) throw updErr;
      await recordActivityLog(
        client,
        roomId,
        claims.displayName,
        claims.role === 'department_head' ? 'department_head' : 'representative',
        'توليد رمز مساعد',
        typedRow.room_name
      );
      res.json({
        room: mapDbRowToRoomInfo(
          updatedRow as DbRoomRow,
          claims.role === 'department_head' ? 'department_head' : 'representative'
        ),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر توليد رمز المساعد.',
      });
    }
  });

  app.delete('/api/rooms/:roomId/assistant-passcode', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims || (claims.role !== 'representative' && claims.role !== 'department_head')) {
      res.status(403).json({ error: 'هذه الصلاحية محصورة بممثل الشعبة أو رئيس القسم فقط.' });
      return;
    }

    try {
      const typedRow = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRow) return;

      const { data: updatedRow, error } = await client
        .from('cohort_rooms')
        .update({
          assistant_passcode_hash: null,
          assistant_passcode_preview: null,
        })
        .eq('room_id', roomId)
        .select('*')
        .single();

      if (error) throw error;
      res.json({
        room: mapDbRowToRoomInfo(
          updatedRow as DbRoomRow,
          claims.role === 'department_head' ? 'department_head' : 'representative'
        ),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر إيقاف رمز المساعد.',
      });
    }
  });

  // Regenerate Student Access Code (STD-XXXX) when leaked — invalidates old student_code only
  app.post('/api/rooms/:roomId/regenerate-student-code', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims || (claims.role !== 'representative' && claims.role !== 'department_head')) {
      res.status(403).json({ error: 'تجديد كود الطلاب متاح حصراً لممثل الشعبة أو رئيس القسم.' });
      return;
    }

    try {
      const typedRow = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRow) return;

      const { data: allRows, error: listErr } = await client
        .from('cohort_rooms')
        .select('room_code, student_code');
      if (listErr) throw listErr;

      const existingStudentCodes = new Set(
        ((allRows ?? []) as { room_code: string; student_code?: string | null }[]).flatMap((r) => [
          r.room_code.toUpperCase(),
          (r.student_code ?? '').toUpperCase(),
        ])
      );

      const nextStudentCode = generateUniqueStudentCode(existingStudentCodes);
      const nextStudentHash = hashPasscode(nextStudentCode);

      const { data: updatedRow, error: updErr } = await client
        .from('cohort_rooms')
        .update({
          student_code: nextStudentCode,
          room_code: nextStudentCode,
          student_code_hash: nextStudentHash,
        })
        .eq('room_id', roomId)
        .select('*')
        .single();
      if (updErr) throw updErr;

      const mappedRoom = mapDbRowToRoomInfo(
        updatedRow as DbRoomRow,
        claims.role === 'department_head' ? 'department_head' : 'representative'
      );

      // Keep payload.meta.roomCode synchronized with the new studentCode
      const { data: dataRow } = await client
        .from('cohort_room_data')
        .select('payload')
        .eq('room_id', roomId)
        .maybeSingle();

      if (dataRow) {
        const currentPayload = (dataRow as DbRoomDataRow).payload;
        const nextPayload = enforceRoomIsolation(roomId, currentPayload, mappedRoom);
        await client
          .from('cohort_room_data')
          .update({
            payload: nextPayload,
            author_name: claims.displayName,
            author_role: claims.role,
            updated_at: new Date().toISOString(),
          })
          .eq('room_id', roomId);
      }

      await recordActivityLog(
        client,
        roomId,
        claims.displayName,
        claims.role === 'department_head' ? 'department_head' : 'representative',
        'تجديد كود الطلاب',
        `تم إصدار الكود الجديد: ${nextStudentCode}`
      );

      res.json({ room: mappedRoom, studentCode: nextStudentCode });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر تجديد كود الطلاب.',
      });
    }
  });

  app.post('/api/rooms/:roomId/reset', async (req: Request, res: Response) => {
    const client = requireSupabase(req, res);
    if (!client) return;
    const roomId = getSafeRoomParam(req);
    const claims = verifyRoomToken(req.headers.authorization, roomId);
    if (!claims || (claims.role !== 'representative' && claims.role !== 'department_head')) {
      res.status(403).json({ error: 'هذه الصلاحية محصورة بممثل الشعبة أو رئيس القسم فقط.' });
      return;
    }

    try {
      const typedRow = await fetchActiveRoomOrFail(client, roomId, res);
      if (!typedRow) return;

      const roomInfo = mapDbRowToRoomInfo(typedRow, 'none');
      const fresh =
        SEED_HUB_DATA_BY_ROOM[roomId] ?? createInitialRoomHubData(roomInfo);

      const { error: updErr } = await client.from('cohort_room_data').upsert(
        {
          room_id: roomId,
          payload: fresh,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_id' }
      );
      if (updErr) throw updErr;
      res.json({ data: fresh });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'تعذر استعادة البيانات.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    // Serve a WebSocket-free @vite/client shim when HMR is disabled so CSS/HMR imports work cleanly without WebSocket connection errors.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
    decline: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
