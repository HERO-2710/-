-- منصة الدفعة — Supabase PostgreSQL Schema (RBAC + Role Access Codes + Room Lifecycle TTL + Roster + Categorized Library)
-- شغّل هذا الملف داخل Supabase Dashboard -> SQL Editor لمشروعك:
-- https://netxopfnfwkdfjqkhncm.supabase.co

create table if not exists public.cohort_rooms (
  room_id text primary key,
  room_code text unique not null,
  student_code text unique not null,
  student_code_hash text not null,
  rep_code_hash text not null,
  rep_code_preview text,
  head_code_hash text not null,
  head_code_preview text,
  rep_passcode_hash text not null,
  rep_passcode_preview text,
  assistant_passcode_hash text,
  assistant_passcode_preview text,
  program_type text not null default 'bachelor',
  duration_years integer not null default 4,
  program_duration_years integer not null default 4,
  expires_at timestamptz not null default (now() + interval '4 years'),
  university text not null,
  college text not null,
  department text not null,
  stage text not null,
  section text not null,
  institution_name text,
  institution_category text,
  college_type text,
  department_name text,
  study_shift text not null default 'morning',
  academic_stage text,
  room_name text not null,
  semester_label text not null,
  rep_name text not null,
  head_name text,
  created_by_name text,
  created_by_role text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

-- ترقية الجداول الحالية بأمان إذا كانت منشأة مسبقاً
alter table public.cohort_rooms add column if not exists student_code text;
alter table public.cohort_rooms add column if not exists student_code_hash text;
alter table public.cohort_rooms add column if not exists rep_code_hash text;
alter table public.cohort_rooms add column if not exists rep_code_preview text;
alter table public.cohort_rooms add column if not exists head_code_hash text;
alter table public.cohort_rooms add column if not exists head_code_preview text;
alter table public.cohort_rooms add column if not exists program_type text not null default 'bachelor';
alter table public.cohort_rooms add column if not exists duration_years integer not null default 4;
alter table public.cohort_rooms add column if not exists program_duration_years integer not null default 4;
alter table public.cohort_rooms add column if not exists expires_at timestamptz not null default (now() + interval '4 years');
alter table public.cohort_rooms add column if not exists institution_name text;
alter table public.cohort_rooms add column if not exists institution_category text;
alter table public.cohort_rooms add column if not exists college_type text;
alter table public.cohort_rooms add column if not exists department_name text;
alter table public.cohort_rooms add column if not exists study_shift text not null default 'morning';
alter table public.cohort_rooms add column if not exists academic_stage text;
alter table public.cohort_rooms add column if not exists head_name text;
alter table public.cohort_rooms add column if not exists created_by_name text;
alter table public.cohort_rooms add column if not exists created_by_role text;

create index if not exists idx_cohort_rooms_code
  on public.cohort_rooms (upper(room_code));

create index if not exists idx_cohort_rooms_student_code
  on public.cohort_rooms (upper(student_code));

create index if not exists idx_cohort_rooms_expires_at
  on public.cohort_rooms (expires_at);

create table if not exists public.cohort_room_data (
  room_id text primary key references public.cohort_rooms(room_id) on delete cascade,
  payload jsonb not null,
  author_name text,
  author_role text,
  updated_at timestamptz not null default now()
);

alter table public.cohort_room_data add column if not exists author_name text;
alter table public.cohort_room_data add column if not exists author_role text;

-- جدول كشف أسماء طلبة الشعبة وممثل الشعبة (مع منع تكرار الاسم المطبع في نفس الغرفة)
create table if not exists public.room_members (
  id text primary key,
  room_id text not null references public.cohort_rooms(room_id) on delete cascade,
  full_name text not null,
  normalized_name text not null,
  role text not null default 'student' check (role in ('student', 'representative')),
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (room_id, normalized_name)
);

alter table public.room_members add column if not exists normalized_name text;
alter table public.room_members add column if not exists role text not null default 'student';
alter table public.room_members add column if not exists joined_at timestamptz not null default now();
alter table public.room_members add column if not exists last_seen_at timestamptz not null default now();

create index if not exists idx_room_members_room_joined
  on public.room_members (room_id, joined_at asc);

-- جدول مكتبة الملازم والملخصات المقسمة حسب الكورس والمادة والتصنيف
create table if not exists public.cohort_materials (
  id text primary key,
  room_id text not null references public.cohort_rooms(room_id) on delete cascade,
  subject_id text not null,
  semester text not null default 'first' check (semester in ('first', 'second')),
  subject_name text not null,
  material_category text not null default 'lecture' check (material_category in ('lecture', 'summary', 'lab', 'exam_bank')),
  title text not null,
  file_format text not null default 'PDF',
  size_label text not null default '1.0 MB',
  url text,
  author_name text,
  created_by_name text,
  created_by_role text,
  uploaded_at text not null,
  created_at timestamptz not null default now()
);

alter table public.cohort_materials add column if not exists semester text not null default 'first';
alter table public.cohort_materials add column if not exists subject_name text not null default '';
alter table public.cohort_materials add column if not exists material_category text not null default 'lecture';

create index if not exists idx_cohort_materials_room_sem_subj
  on public.cohort_materials (room_id, semester, subject_name);

create table if not exists public.cohort_activity_logs (
  id bigserial primary key,
  room_id text not null references public.cohort_rooms(room_id) on delete cascade,
  actor_name text not null,
  actor_role text not null check (actor_role in ('student', 'representative', 'department_head')),
  action_type text not null,
  target_title text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_cohort_activity_logs_room_created
  on public.cohort_activity_logs (room_id, created_at desc);

-- تفعيل الحماية على مستوى الصفوف (Row Level Security)
-- يتصل الخادم الخلفي (server.ts) عبر SUPABASE_SERVICE_ROLE_KEY الآمن
-- لمنع أي وصول مباشر غير مصرح به من المتصفح إلى رموز الأدوار أو كشوفات الأسماء.
alter table public.cohort_rooms enable row level security;
alter table public.cohort_room_data enable row level security;
alter table public.room_members enable row level security;
alter table public.cohort_materials enable row level security;
alter table public.cohort_activity_logs enable row level security;

-- دالة التنظيف التلقائي للغرف المنتهية الصلاحية الدراسية (تُحذف مع كافة بياناتها وسجلاتها بالتتابع)
create or replace function public.cleanup_expired_cohort_rooms()
returns integer
language plpgsql
security definer
as $$
declare
  deleted_count integer;
begin
  delete from public.cohort_rooms
  where expires_at <= now();

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

-- جدولة تلقائية عبر pg_cron (تعمل إذا كان ملحق pg_cron مفعّلاً في مشروع Supabase)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'cleanup-expired-cohort-rooms',
      '0 * * * *',
      'select public.cleanup_expired_cohort_rooms();'
    );
  end if;
exception
  when others then
    null;
end
$$;
