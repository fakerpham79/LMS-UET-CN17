-- LMS UET CN17: shared assignment bank and 40-minute answer unlock
-- Run in Supabase SQL Editor. Create a PRIVATE Storage bucket named assignment-answers.
create extension if not exists pgcrypto;
create table if not exists public.assignments (
 id uuid primary key default gen_random_uuid(),
 subject text not null check(subject in ('xstk','calc2','signals')),
 title text not null, topic text, week integer, description text,
 problem_path text not null, answer_path text not null,
 time_limit_minutes integer not null default 40 check(time_limit_minutes between 1 and 240),
 published boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.assignment_attempts (
 id uuid primary key default gen_random_uuid(),
 assignment_id uuid not null references public.assignments(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 started_at timestamptz not null default now(),
 deadline_at timestamptz not null,
 submitted_at timestamptz,
 status text not null default 'in_progress' check(status in ('in_progress','completed','expired')),
 unique(id,user_id)
);
create index if not exists assignment_attempts_user_status_idx on public.assignment_attempts(user_id,status);
alter table public.assignments enable row level security;
alter table public.assignment_attempts enable row level security;
drop policy if exists "published assignments readable" on public.assignments;
create policy "published assignments readable" on public.assignments for select to authenticated using(published=true);
drop policy if exists "users read own attempts" on public.assignment_attempts;
create policy "users read own attempts" on public.assignment_attempts for select to authenticated using(user_id=auth.uid());
-- No direct client insert/update/delete policy on attempts. All state transitions use RPCs.
create or replace function public.start_assignment_attempt(p_assignment_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare a assignments%rowtype; t assignment_attempts%rowtype;
begin
 if auth.uid() is null then raise exception 'Bạn cần đăng nhập.'; end if;
 select * into a from assignments where id=p_assignment_id and published=true;
 if not found then raise exception 'Bài tập không tồn tại hoặc chưa được phát hành.'; end if;
 select * into t from assignment_attempts where assignment_id=p_assignment_id and user_id=auth.uid() and status='in_progress' and deadline_at>clock_timestamp() order by started_at desc limit 1;
 if found then return jsonb_build_object('id',t.id,'assignment_id',t.assignment_id,'started_at',t.started_at,'deadline_at',t.deadline_at,'status',t.status); end if;
 update assignment_attempts set status='expired' where assignment_id=p_assignment_id and user_id=auth.uid() and status='in_progress' and deadline_at<=clock_timestamp();
 insert into assignment_attempts(assignment_id,user_id,deadline_at) values(p_assignment_id,auth.uid(),clock_timestamp()+make_interval(mins=>a.time_limit_minutes)) returning * into t;
 return jsonb_build_object('id',t.id,'assignment_id',t.assignment_id,'started_at',t.started_at,'deadline_at',t.deadline_at,'status',t.status);
end $$;
create or replace function public.get_active_assignment_attempt()
returns jsonb language plpgsql security definer set search_path=public as $$
declare t assignment_attempts%rowtype;
begin
 if auth.uid() is null then raise exception 'Bạn cần đăng nhập.'; end if;
 update assignment_attempts set status='expired' where user_id=auth.uid() and status='in_progress' and deadline_at<=clock_timestamp();
 select * into t from assignment_attempts where user_id=auth.uid() and status='in_progress' and deadline_at>clock_timestamp() order by started_at desc limit 1;
 if not found then return null; end if;
 return jsonb_build_object('id',t.id,'assignment_id',t.assignment_id,'started_at',t.started_at,'deadline_at',t.deadline_at,'status',t.status);
end $$;
create or replace function public.submit_assignment_attempt(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare t assignment_attempts%rowtype; ok boolean;
begin
 if auth.uid() is null then raise exception 'Bạn cần đăng nhập.'; end if;
 select * into t from assignment_attempts where id=p_attempt_id and user_id=auth.uid() for update;
 if not found then raise exception 'Không tìm thấy lượt làm.'; end if;
 ok := (t.status='in_progress' and clock_timestamp()<=t.deadline_at);
 if ok then update assignment_attempts set status='completed',submitted_at=clock_timestamp() where id=t.id;
 else update assignment_attempts set status='expired',submitted_at=coalesce(submitted_at,clock_timestamp()) where id=t.id and status='in_progress'; end if;
 return jsonb_build_object('unlocked',ok,'status',case when ok then 'completed' else 'expired' end);
end $$;
revoke all on function public.start_assignment_attempt(uuid) from public;
revoke all on function public.get_active_assignment_attempt() from public;
revoke all on function public.submit_assignment_attempt(uuid) from public;
grant execute on function public.start_assignment_attempt(uuid) to authenticated;
grant execute on function public.get_active_assignment_attempt() to authenticated;
grant execute on function public.submit_assignment_attempt(uuid) to authenticated;
-- Only the owner's completed attempt unlocks the private answer object.
drop policy if exists "answer readable after valid attempt" on storage.objects;
create policy "answer readable after valid attempt" on storage.objects for select to authenticated using (
 bucket_id='assignment-answers' and exists (
  select 1 from public.assignments a join public.assignment_attempts t on t.assignment_id=a.id
  where a.answer_path=name and a.published=true and t.user_id=auth.uid() and t.status='completed'
 )
);
-- Upload problem PDFs and answer PDFs to the PRIVATE bucket. For public problem delivery,
-- either use a separate public bucket or add a policy that only exposes problem_path objects.
-- Recommended: separate public bucket 'assignment-problems', then set problem_path to its object path.
