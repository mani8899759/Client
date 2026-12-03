-- ═══════════════════════════════════════════════════════════════════════════
-- 20261203000001 · Scheduled Lucky Draw (12 Dec 00:00, 13 Dec 01:00, 13 Dec 10:00 IST),
--                   Winner Replacement with Full Audit History, & Extended Winner Statuses
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Extend gift_status enum with full attendance, replacement & collection lifecycle
alter type public.gift_status add value if not exists 'selected';
alter type public.gift_status add value if not exists 'pending_attendance';
alter type public.gift_status add value if not exists 'present_at_venue';
alter type public.gift_status add value if not exists 'replaced';

-- 2. Scheduled milestone timestamps on app_settings (Asia/Kolkata IST)
alter table public.app_settings
  add column if not exists draw_scheduled_at timestamptz not null default '2026-12-13T01:00:00+05:30'::timestamptz,
  add column if not exists announcement_scheduled_at timestamptz not null default '2026-12-13T10:00:00+05:30'::timestamptz,
  add column if not exists venue_announcement_at timestamptz not null default '2026-12-13T11:00:00+05:30'::timestamptz;

update public.app_settings
   set registration_deadline = '2026-12-12T00:00:00+05:30'::timestamptz,
       draw_scheduled_at = '2026-12-13T01:00:00+05:30'::timestamptz,
       announcement_scheduled_at = '2026-12-13T10:00:00+05:30'::timestamptz,
       venue_announcement_at = '2026-12-13T11:00:00+05:30'::timestamptz
 where id;

-- 3. Allow scheduled (non-interactive) lucky draw execution without auth.uid()
alter table public.lucky_draws
  alter column executed_by drop not null;

alter table public.lucky_draws
  add column if not exists execution_source text not null default 'manual'
    check (execution_source in ('scheduled', 'manual'));

-- Update draw immutability guard so scheduled metadata & fields remain immutable
create or replace function public.guard_lucky_draw_mutation()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'lucky_draw_immutable' using errcode = 'P0001';
  end if;
  if old.status = 'voided'
     or new.status <> 'voided'
     or new.id <> old.id
     or new.winner_count <> old.winner_count
     or new.eligibility_rule <> old.eligibility_rule
     or new.eligible_count <> old.eligible_count
     or new.eligible_participant_snapshot <> old.eligible_participant_snapshot
     or new.executed_by is distinct from old.executed_by
     or new.executed_at <> old.executed_at
     or new.execution_source <> old.execution_source
     or new.event_id is distinct from old.event_id then
    raise exception 'lucky_draw_immutable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- 4. Support winner replacement cleanly while preserving initial random picks permanently
alter table public.lucky_draw_winners
  add column if not exists selection_source text not null default 'random'
    check (selection_source in ('random', 'replacement')),
  add column if not exists is_active boolean not null default true,
  add column if not exists replaced_from_winner_id uuid references public.lucky_draw_winners (id),
  add column if not exists replaced_at timestamptz,
  add column if not exists replaced_by uuid,
  add column if not exists replace_reason text check (replace_reason is null or char_length(replace_reason) <= 500);

alter table public.lucky_draw_winners
  drop constraint if exists lucky_draw_winners_participant_key,
  drop constraint if exists lucky_draw_winners_position_key;

create unique index if not exists lucky_draw_winners_active_participant_key
  on public.lucky_draw_winners (draw_id, participant_id)
  where is_active;

create unique index if not exists lucky_draw_winners_active_position_key
  on public.lucky_draw_winners (draw_id, winner_position)
  where is_active;

-- Guard keeps initial selection columns immutable; only status updates or marking replaced (is_active = false) allowed
create or replace function public.guard_lucky_winner_mutation()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'lucky_draw_immutable' using errcode = 'P0001';
  end if;
  if new.draw_id <> old.draw_id
     or new.participant_id <> old.participant_id
     or new.winner_position <> old.winner_position
     or new.selection_source <> old.selection_source
     or new.replaced_from_winner_id is distinct from old.replaced_from_winner_id
     or new.created_at <> old.created_at then
    raise exception 'lucky_draw_immutable' using errcode = 'P0001';
  end if;
  if not old.is_active and new.is_active then
    raise exception 'lucky_draw_immutable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- 5. Dedicated replacement audit table (append-only)
create table if not exists public.lucky_draw_replacements (
  id                         uuid primary key default gen_random_uuid(),
  draw_id                    uuid not null references public.lucky_draws (id) on delete restrict,
  winner_position            integer not null check (winner_position between 1 and 3),
  previous_winner_id         uuid not null references public.lucky_draw_winners (id) on delete restrict,
  original_participant_id    uuid not null references public.participants (id) on delete restrict,
  replacement_winner_id      uuid not null references public.lucky_draw_winners (id) on delete restrict,
  replacement_participant_id uuid not null references public.participants (id) on delete restrict,
  reason                     text not null check (char_length(btrim(reason)) between 3 and 500),
  replaced_by                uuid not null,
  replaced_at                timestamptz not null default now()
);

create index if not exists lucky_draw_replacements_draw_idx
  on public.lucky_draw_replacements (draw_id, replaced_at desc);

alter table public.lucky_draw_replacements enable row level security;
drop policy if exists lucky_draw_replacements_admin_read on public.lucky_draw_replacements;
create policy lucky_draw_replacements_admin_read on public.lucky_draw_replacements
  for select to authenticated using (public.is_admin());

revoke all on public.lucky_draw_replacements from anon;
revoke insert, update, delete on public.lucky_draw_replacements from authenticated;

create or replace function public.prevent_replacement_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'lucky_draw_immutable' using errcode = 'P0001';
end;
$$;

drop trigger if exists lucky_draw_replacements_immutable on public.lucky_draw_replacements;
create trigger lucky_draw_replacements_immutable
  before update or delete on public.lucky_draw_replacements
  for each row execute function public.prevent_replacement_mutation();

-- 6. Scheduler execution status table (visible to admins; idempotent per milestone job)
create table if not exists public.lucky_draw_schedule_runs (
  job_key         text primary key check (job_key in ('close_registration', 'auto_draw', 'publish_winners')),
  scheduled_for   timestamptz not null,
  status          text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  attempt_count   integer not null default 0,
  last_checked_at timestamptz,
  executed_at     timestamptz,
  error_message   text,
  detail          jsonb not null default '{}'::jsonb,
  updated_at      timestamptz not null default now()
);

drop trigger if exists lucky_draw_schedule_runs_updated_at on public.lucky_draw_schedule_runs;
create trigger lucky_draw_schedule_runs_updated_at
  before update on public.lucky_draw_schedule_runs
  for each row execute function public.set_updated_at();

insert into public.lucky_draw_schedule_runs (job_key, scheduled_for)
values
  ('close_registration', '2026-12-12T00:00:00+05:30'::timestamptz),
  ('auto_draw',          '2026-12-13T01:00:00+05:30'::timestamptz),
  ('publish_winners',    '2026-12-13T10:00:00+05:30'::timestamptz)
on conflict (job_key) do update
  set scheduled_for = excluded.scheduled_for;

alter table public.lucky_draw_schedule_runs enable row level security;
drop policy if exists lucky_draw_schedule_runs_admin_read on public.lucky_draw_schedule_runs;
create policy lucky_draw_schedule_runs_admin_read on public.lucky_draw_schedule_runs
  for select to authenticated using (public.is_admin());

revoke all on public.lucky_draw_schedule_runs from anon;
revoke insert, update, delete on public.lucky_draw_schedule_runs from authenticated;

-- 7. Shared internal CSPRNG draw creation helper (used by both scheduled 1:00 AM job & manual admin fallback)
create or replace function public.internal_execute_lucky_draw(
  p_execution_source text,
  p_actor_id         uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cfg      public.lucky_draw_config%rowtype;
  v_deadline timestamptz;
  v_pool     uuid[];
  v_n        integer;
  v_k        integer := 3;
  v_i        integer;
  v_j        integer;
  v_tmp      uuid;
  v_draw_id  uuid;
begin
  select * into v_cfg from public.lucky_draw_config where id for update;

  if exists (select 1 from public.lucky_draws where status = 'completed') then
    raise exception 'draw_already_completed' using errcode = 'P0001';
  end if;

  select registration_deadline into v_deadline from public.app_settings where id;

  -- Close registration cleanly if still open when draw runs
  update public.app_settings
     set registration_open = false
   where id and registration_open;

  -- Freeze active registered pre-deadline pool (no OTP/QR/email verification required)
  select coalesce(array_agg(p.id order by p.id), '{}')
    into v_pool
    from public.participants p
   where p.registration_status = 'registered'
     and not p.is_deleted
     and (v_deadline is null or p.registered_at < v_deadline);

  v_n := coalesce(array_length(v_pool, 1), 0);
  v_k := coalesce(v_cfg.winner_count, 3);

  if v_n = 0 then
    raise exception 'no_eligible_participants' using errcode = 'P0001';
  end if;
  if v_n < v_k then
    raise exception 'insufficient_eligible_participants' using errcode = 'P0001';
  end if;

  insert into public.lucky_draws (
    event_id, winner_count, eligibility_rule, eligible_count,
    eligible_participant_snapshot, executed_by, execution_source
  )
  values (
    v_cfg.event_id, v_k, 'all_registered', v_n,
    to_jsonb(v_pool), p_actor_id, p_execution_source
  )
  returning id into v_draw_id;

  -- Partial Fisher-Yates shuffle using pgcrypto's CSPRNG
  for v_i in 1 .. v_k loop
    v_j := v_i + public.secure_random_int(v_n - v_i + 1);
    v_tmp := v_pool[v_i];
    v_pool[v_i] := v_pool[v_j];
    v_pool[v_j] := v_tmp;
  end loop;

  insert into public.lucky_draw_winners (
    draw_id, participant_id, winner_position, public_display_name,
    gift_status, selection_source, is_active
  )
  select v_draw_id, w.pid, w.pos::integer, left(btrim(p.full_name), 80),
         'selected'::public.gift_status, 'random', true
    from unnest(v_pool[1:v_k]) with ordinality as w(pid, pos)
    join public.participants p on p.id = w.pid;

  -- NOTE: Do NOT publish publicly yet at 1:00 AM IST!
  -- Operation C publishes at 10:00 AM IST.

  perform public.write_audit(
    case when p_execution_source = 'scheduled' then 'lucky_draw.auto_execute' else 'lucky_draw.execute' end,
    'lucky_draw',
    v_draw_id::text,
    null,
    jsonb_build_object('winner_count', v_k, 'eligible_count', v_n, 'execution_source', p_execution_source)
  );

  return v_draw_id;
end;
$$;
revoke execute on function public.internal_execute_lucky_draw(text, uuid) from public, anon, authenticated;

-- 8. Update manual execute_lucky_draw RPC to stay compatible while keeping winners hidden until published/10 AM
create or replace function public.execute_lucky_draw(
  p_expected_winner_count integer,
  p_expected_rule         public.eligibility_rule
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cfg      public.lucky_draw_config%rowtype;
  v_open     boolean;
  v_deadline timestamptz;
begin
  if not public.is_owner() then
    raise exception 'owner_required' using errcode = 'P0001';
  end if;

  select * into v_cfg from public.lucky_draw_config where id for update;

  select registration_open, registration_deadline into v_open, v_deadline from public.app_settings where id;
  if coalesce(v_open, true) and (v_deadline is null or now() < v_deadline) then
    raise exception 'registration_open' using errcode = 'P0001';
  end if;

  if v_cfg.winner_count <> p_expected_winner_count or v_cfg.eligibility_rule <> p_expected_rule then
    raise exception 'config_changed' using errcode = 'P0001';
  end if;

  return public.internal_execute_lucky_draw('manual', auth.uid());
end;
$$;

-- 9. Main idempotent scheduler entrypoint invoked by pg_cron and protected /api/cron/lucky-draw
create or replace function public.run_scheduled_lucky_draw_jobs(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_app           public.app_settings%rowtype;
  v_draw          public.lucky_draws%rowtype;
  v_draw_id       uuid;
  v_prev_status   text;
  v_err           text;
  v_active_count  integer;
  v_res_a         text := 'pending';
  v_res_b         text := 'pending';
  v_res_c         text := 'pending';
begin
  -- Advisory lock prevents concurrent cron ticks or manual cron calls from racing
  perform pg_advisory_xact_lock(918273645);

  select * into v_app from public.app_settings where id for update;

  -- Sync schedule table timestamps cleanly with app_settings
  update public.lucky_draw_schedule_runs set scheduled_for = v_app.registration_deadline where job_key = 'close_registration';
  update public.lucky_draw_schedule_runs set scheduled_for = v_app.draw_scheduled_at where job_key = 'auto_draw';
  update public.lucky_draw_schedule_runs set scheduled_for = v_app.announcement_scheduled_at where job_key = 'publish_winners';

  -- ── Operation A: Close Registrations (12 Dec 2026 00:00 IST) ────────────
  if p_now >= v_app.registration_deadline then
    if v_app.registration_open then
      update public.app_settings set registration_open = false where id;
    end if;

    update public.lucky_draw_schedule_runs
       set status = 'completed',
           attempt_count = attempt_count + 1,
           last_checked_at = p_now,
           executed_at = coalesce(executed_at, p_now),
           error_message = null,
           detail = jsonb_build_object('closed_at', coalesce(executed_at, p_now))
     where job_key = 'close_registration'
       and status <> 'completed';

    update public.lucky_draw_schedule_runs
       set last_checked_at = p_now
     where job_key = 'close_registration';

    v_res_a := 'completed';
  end if;

  -- ── Operation B: Auto-Select 3 Winners (13 Dec 2026 01:00 IST) ──────────
  if p_now >= v_app.draw_scheduled_at then
    select * into v_draw from public.lucky_draws where status = 'completed';

    if found then
      update public.lucky_draw_schedule_runs
         set status = 'completed',
             last_checked_at = p_now,
             executed_at = coalesce(executed_at, v_draw.executed_at),
             error_message = null,
             detail = jsonb_build_object('draw_id', v_draw.id, 'eligible_count', v_draw.eligible_count)
       where job_key = 'auto_draw';
      v_res_b := 'completed';
    else
      select status into v_prev_status from public.lucky_draw_schedule_runs where job_key = 'auto_draw';
      begin
        v_draw_id := public.internal_execute_lucky_draw('scheduled', null);
        update public.lucky_draw_schedule_runs
           set status = 'completed',
               attempt_count = attempt_count + 1,
               last_checked_at = p_now,
               executed_at = p_now,
               error_message = null,
               detail = jsonb_build_object('draw_id', v_draw_id)
         where job_key = 'auto_draw';
        v_res_b := 'completed';
      exception
        when others then
          v_err := sqlerrm;
          update public.lucky_draw_schedule_runs
             set status = 'failed',
                 attempt_count = attempt_count + 1,
                 last_checked_at = p_now,
                 error_message = case
                   when v_err in ('no_eligible_participants', 'insufficient_eligible_participants')
                     then 'At least 3 eligible registered participants are required before the draw can run.'
                   else v_err
                 end
           where job_key = 'auto_draw';

          if v_prev_status <> 'failed' then
            perform public.write_audit('lucky_draw.schedule_failed', 'lucky_draw_schedule', 'auto_draw', null,
              jsonb_build_object('error', v_err, 'checked_at', p_now));
          end if;
          v_res_b := 'failed';
      end;
    end if;
  end if;

  -- ── Operation C: Publish Winners Publicly (13 Dec 2026 10:00 IST) ───────
  if p_now >= v_app.announcement_scheduled_at then
    select * into v_draw from public.lucky_draws where status = 'completed';
    if found then
      select count(*)::integer into v_active_count
        from public.lucky_draw_winners
       where draw_id = v_draw.id and is_active;
    else
      v_active_count := 0;
    end if;

    if found and v_active_count >= coalesce(v_draw.winner_count, 3) then
      select winners_public into v_app.winners_public from public.app_settings where id;
      if not coalesce(v_app.winners_public, false) then
        update public.app_settings set winners_public = true where id;
        perform public.write_audit('lucky_draw.auto_publish', 'lucky_draw', v_draw.id::text,
          jsonb_build_object('winners_public', false), jsonb_build_object('winners_public', true, 'published_at', p_now));
      end if;

      update public.lucky_draw_schedule_runs
         set status = 'completed',
             attempt_count = case when status = 'completed' then attempt_count else attempt_count + 1 end,
             last_checked_at = p_now,
             executed_at = coalesce(executed_at, p_now),
             error_message = null,
             detail = jsonb_build_object('draw_id', v_draw.id, 'published_winners', v_active_count)
       where job_key = 'publish_winners';
      v_res_c := 'completed';
    else
      select status into v_prev_status from public.lucky_draw_schedule_runs where job_key = 'publish_winners';
      update public.lucky_draw_schedule_runs
         set status = 'failed',
             attempt_count = attempt_count + 1,
             last_checked_at = p_now,
             error_message = 'Cannot publish: no completed draw with 3 active winners exists.'
       where job_key = 'publish_winners';

      if v_prev_status <> 'failed' then
        perform public.write_audit('lucky_draw.schedule_failed', 'lucky_draw_schedule', 'publish_winners', null,
          jsonb_build_object('error', 'no_completed_draw', 'checked_at', p_now));
      end if;
      v_res_c := 'failed';
    end if;
  end if;

  return jsonb_build_object(
    'checked_at', p_now,
    'close_registration', v_res_a,
    'auto_draw', v_res_b,
    'publish_winners', v_res_c
  );
end;
$$;
revoke execute on function public.run_scheduled_lucky_draw_jobs(timestamptz) from public, anon, authenticated;
grant execute on function public.run_scheduled_lucky_draw_jobs(timestamptz) to service_role;

-- 10. Admin Mark-as-Winner / Replace-Winner RPC (audited, safe pre-deadline eligibility)
create or replace function public.admin_replace_winner(
  p_draw_id                    uuid,
  p_winner_position            integer,
  p_replacement_participant_id uuid,
  p_reason                     text default 'Original winner unavailable at venue'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_draw         public.lucky_draws%rowtype;
  v_old_winner   public.lucky_draw_winners%rowtype;
  v_candidate    public.participants%rowtype;
  v_deadline     timestamptz;
  v_new_winner   public.lucky_draw_winners%rowtype;
  v_clean_reason text := coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Original winner unavailable at venue');
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  -- Serialize concurrent replacements on the config row
  perform 1 from public.lucky_draw_config where id for update;

  select * into v_draw from public.lucky_draws where id = p_draw_id for update;
  if not found or v_draw.status <> 'completed' then
    raise exception 'draw_not_completed' using errcode = 'P0001';
  end if;

  if p_winner_position is null or p_winner_position < 1 or p_winner_position > v_draw.winner_count then
    raise exception 'invalid' using errcode = 'P0001';
  end if;

  select * into v_old_winner
    from public.lucky_draw_winners
   where draw_id = p_draw_id
     and winner_position = p_winner_position
     and is_active
   for update;

  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if v_old_winner.participant_id = p_replacement_participant_id then
    raise exception 'winner_already_selected' using errcode = 'P0001';
  end if;

  select registration_deadline into v_deadline from public.app_settings where id;

  select * into v_candidate
    from public.participants
   where id = p_replacement_participant_id
   for update;

  if not found or v_candidate.is_deleted or v_candidate.registration_status <> 'registered' then
    raise exception 'not_eligible' using errcode = 'P0001';
  end if;

  if v_deadline is not null and v_candidate.registered_at >= v_deadline then
    raise exception 'not_eligible' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.lucky_draw_winners
     where draw_id = p_draw_id
       and participant_id = p_replacement_participant_id
       and is_active
  ) then
    raise exception 'winner_already_selected' using errcode = 'P0001';
  end if;

  update public.lucky_draw_winners
     set is_active = false,
         gift_status = 'replaced',
         replaced_at = now(),
         replaced_by = auth.uid(),
         replace_reason = v_clean_reason,
         status_updated_at = now(),
         status_updated_by = auth.uid()
   where id = v_old_winner.id;

  insert into public.lucky_draw_winners (
    draw_id, participant_id, winner_position, public_display_name,
    gift_status, selection_source, is_active, replaced_from_winner_id,
    status_updated_at, status_updated_by
  )
  values (
    p_draw_id, p_replacement_participant_id, p_winner_position, left(btrim(v_candidate.full_name), 80),
    'selected'::public.gift_status, 'replacement', true, v_old_winner.id,
    now(), auth.uid()
  )
  returning * into v_new_winner;

  insert into public.lucky_draw_replacements (
    draw_id, winner_position, previous_winner_id, original_participant_id,
    replacement_winner_id, replacement_participant_id, reason, replaced_by
  )
  values (
    p_draw_id, p_winner_position, v_old_winner.id, v_old_winner.participant_id,
    v_new_winner.id, p_replacement_participant_id, v_clean_reason, auth.uid()
  );

  perform public.write_audit(
    'lucky_draw.winner_replaced',
    'lucky_draw_winner',
    v_new_winner.id::text,
    jsonb_build_object(
      'winner_position', p_winner_position,
      'previous_winner_id', v_old_winner.id,
      'previous_participant_id', v_old_winner.participant_id,
      'previous_name', v_old_winner.public_display_name
    ),
    jsonb_build_object(
      'winner_position', p_winner_position,
      'replacement_winner_id', v_new_winner.id,
      'replacement_participant_id', p_replacement_participant_id,
      'replacement_name', v_new_winner.public_display_name
    ),
    v_clean_reason
  );

  return v_new_winner.id;
end;
$$;
revoke execute on function public.admin_replace_winner(uuid, integer, uuid, text) from public, anon;
grant execute on function public.admin_replace_winner(uuid, integer, uuid, text) to authenticated;

-- 11. Update get_public_winners to expose ONLY current active 3 winners when publicly announced
create or replace function public.get_public_winners()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_public boolean;
  v_draw   public.lucky_draws%rowtype;
begin
  select winners_public into v_public from public.app_settings where id;
  if not coalesce(v_public, false) then
    return jsonb_build_object('status', 'pending');
  end if;

  select * into v_draw from public.lucky_draws where status = 'completed';
  if not found then
    return jsonb_build_object('status', 'pending');
  end if;

  return jsonb_build_object(
    'status', 'announced',
    'announced_at', v_draw.executed_at,
    'winners', coalesce((
      select jsonb_agg(jsonb_build_object(
               'position', w.winner_position,
               'display_name', w.public_display_name,
               'side', p.side) order by w.winner_position)
        from public.lucky_draw_winners w
        join public.participants p on p.id = w.participant_id
       where w.draw_id = v_draw.id
         and w.is_active
    ), '[]'::jsonb)
  );
end;
$$;

-- 12. Update admin_dashboard_stats to count only active winners for winner_count
create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_deadline timestamptz;
  v_result   jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  select registration_deadline into v_deadline from public.app_settings where id;

  select jsonb_build_object(
    'total_registered',      count(*) filter (where not is_deleted and registration_status = 'registered'),
    'eligible_participants', count(*) filter (where not is_deleted and registration_status = 'registered' and (v_deadline is null or registered_at < v_deadline)),
    'bride_eligible',        count(*) filter (where not is_deleted and registration_status = 'registered' and side = 'bride' and (v_deadline is null or registered_at < v_deadline)),
    'groom_eligible',        count(*) filter (where not is_deleted and registration_status = 'registered' and side = 'groom' and (v_deadline is null or registered_at < v_deadline)),
    'total_cancelled',       count(*) filter (where not is_deleted and registration_status = 'cancelled'),
    'total_deleted',         count(*) filter (where is_deleted),
    'bride_registered',      count(*) filter (where not is_deleted and registration_status = 'registered' and side = 'bride'),
    'groom_registered',      count(*) filter (where not is_deleted and registration_status = 'registered' and side = 'groom'),
    'total_verified',        count(*) filter (where not is_deleted and registration_status = 'registered' and verification_status = 'verified'),
    'total_pending',         count(*) filter (where not is_deleted and registration_status = 'registered' and verification_status = 'pending'),
    'bride_verified',        count(*) filter (where not is_deleted and registration_status = 'registered' and verification_status = 'verified' and side = 'bride'),
    'groom_verified',        count(*) filter (where not is_deleted and registration_status = 'registered' and verification_status = 'verified' and side = 'groom'),
    'male_registered',       count(*) filter (where not is_deleted and registration_status = 'registered' and gender = 'male'),
    'female_registered',     count(*) filter (where not is_deleted and registration_status = 'registered' and gender = 'female')
  )
  into v_result
  from public.participants;

  return v_result || jsonb_build_object(
    'winner_count', (select count(*) from public.lucky_draw_winners w
                       join public.lucky_draws d on d.id = w.draw_id and d.status = 'completed'
                      where w.is_active),
    'failed_verifications_24h', (select count(*) from public.security_events
                                  where event_type = 'verification_not_found'
                                    and created_at > now() - interval '24 hours'),
    'rate_limited_24h', (select count(*) from public.security_events
                          where event_type = 'rate_limited'
                            and created_at > now() - interval '24 hours')
  );
end;
$$;

-- 13. Register server-side pg_cron schedules when running on Supabase PostgreSQL
--     (Safely skipped inside ephemeral PGlite test instances where pg_cron is absent)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid)
      from cron.job
     where jobname in (
       'lucky-draw-scheduler-tick',
       'lucky-draw-close-registration',
       'lucky-draw-auto-draw',
       'lucky-draw-publish-winners'
     );

    -- Reliable 1-minute idempotent tick (also retries safely if a transient failure occurs)
    perform cron.schedule(
      'lucky-draw-scheduler-tick',
      '* * * * *',
      'select public.run_scheduled_lucky_draw_jobs();'
    );

    -- Exact milestone UTC schedules matching IST milestones:
    -- Operation A: Dec 12, 2026 12:00 AM IST = Dec 11, 2026 18:30 UTC
    perform cron.schedule('lucky-draw-close-registration', '30 18 11 12 *', 'select public.run_scheduled_lucky_draw_jobs();');
    -- Operation B: Dec 13, 2026 01:00 AM IST = Dec 12, 2026 19:30 UTC
    perform cron.schedule('lucky-draw-auto-draw', '30 19 12 12 *', 'select public.run_scheduled_lucky_draw_jobs();');
    -- Operation C: Dec 13, 2026 10:00 AM IST = Dec 13, 2026 04:30 UTC
    perform cron.schedule('lucky-draw-publish-winners', '30 4 13 12 *', 'select public.run_scheduled_lucky_draw_jobs();');
  end if;
end $$;
