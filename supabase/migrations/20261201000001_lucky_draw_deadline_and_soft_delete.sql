-- ═══════════════════════════════════════════════════════════════════════════
-- 20261201000001 · Lucky Draw registration deadline (12 Dec 2026 00:00 IST)
--                   and audited soft-delete for participants
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Authoritative registration deadline on app_settings (Asia/Kolkata midnight start of Dec 12, 2026)
alter table public.app_settings
  add column if not exists registration_deadline timestamptz not null
  default '2026-12-12T00:00:00+05:30'::timestamptz;

update public.app_settings
   set registration_deadline = '2026-12-12T00:00:00+05:30'::timestamptz
 where id;

-- 2. Soft-delete columns on participants (preserves audit trail, checkins & draw integrity)
alter table public.participants
  add column if not exists is_deleted boolean not null default false,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid,
  add column if not exists delete_reason text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'participants_deleted_consistency'
  ) then
    alter table public.participants
      add constraint participants_deleted_consistency check (is_deleted = (deleted_at is not null));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'participants_delete_reason_len'
  ) then
    alter table public.participants
      add constraint participants_delete_reason_len check (delete_reason is null or char_length(delete_reason) <= 500);
  end if;
end $$;

-- Replace full unique constraints on mobile/email with active-only partial unique indexes
-- so soft-deleted guests do not permanently block valid re-registration if deleted in error.
alter table public.participants
  drop constraint if exists participants_normalized_mobile_key,
  drop constraint if exists participants_normalized_email_key;

create unique index if not exists participants_normalized_mobile_active_key
  on public.participants (normalized_mobile)
  where not is_deleted;

create unique index if not exists participants_normalized_email_active_key
  on public.participants (normalized_email)
  where not is_deleted;

create index if not exists participants_active_registered_idx
  on public.participants (registered_at desc)
  where not is_deleted;

-- 3. Update register_participant (12-arg + 11-arg wrapper) to enforce registration_deadline on DB server
drop function if exists public.register_participant(text,text,text,text,text,public.participant_gender,text,public.participant_side,boolean,text,uuid,text);

create or replace function public.register_participant(
  p_full_name              text,
  p_mobile_number          text,
  p_normalized_mobile      text,
  p_email                  text,
  p_normalized_email       text,
  p_gender                 public.participant_gender,
  p_address                text,
  p_side                   public.participant_side,
  p_consent                boolean,
  p_consent_policy_version text,
  p_request_id             uuid,
  p_visitor_id             text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_open       boolean;
  v_deadline   timestamptz;
  v_row        public.participants%rowtype;
  v_constraint text;
begin
  select registration_open, registration_deadline
    into v_open, v_deadline
    from public.app_settings
   where id;

  if not coalesce(v_open, false) then
    return jsonb_build_object('status', 'closed');
  end if;

  if v_deadline is not null and now() >= v_deadline then
    return jsonb_build_object('status', 'closed');
  end if;

  if p_consent is not true then
    return jsonb_build_object('status', 'invalid');
  end if;

  if p_request_id is not null then
    select * into v_row
      from public.participants
     where registration_request_id = p_request_id
       and not is_deleted;
    if found then
      if p_visitor_id is not null then
        update public.participants set visitor_id = p_visitor_id where id = v_row.id and visitor_id is null;
        update public.event_interests set participant_id = v_row.id where visitor_id = p_visitor_id and participant_id is null;
      end if;
      return jsonb_build_object('status', 'created', 'participant_id', v_row.id,
                                'full_name', v_row.full_name, 'side', v_row.side);
    end if;
  end if;

  begin
    insert into public.participants (
      full_name, mobile_number, normalized_mobile, email, normalized_email,
      gender, address, side, consent, consent_timestamp, consent_policy_version,
      registration_request_id, visitor_id
    ) values (
      btrim(p_full_name), btrim(p_mobile_number), p_normalized_mobile, btrim(p_email), p_normalized_email,
      p_gender, btrim(p_address), p_side, true, now(), p_consent_policy_version,
      p_request_id, p_visitor_id
    )
    returning * into v_row;

    if p_visitor_id is not null then
      update public.event_interests set participant_id = v_row.id where visitor_id = p_visitor_id and participant_id is null;
    end if;
  exception
    when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'participants_registration_request_id_key' then
        select * into v_row
          from public.participants
         where registration_request_id = p_request_id
           and not is_deleted;
        if found then
          if p_visitor_id is not null then
            update public.participants set visitor_id = p_visitor_id where id = v_row.id and visitor_id is null;
            update public.event_interests set participant_id = v_row.id where visitor_id = p_visitor_id and participant_id is null;
          end if;
          return jsonb_build_object('status', 'created', 'participant_id', v_row.id,
                                    'full_name', v_row.full_name, 'side', v_row.side);
        end if;
      end if;
      return jsonb_build_object('status', 'duplicate');
    when check_violation then
      return jsonb_build_object('status', 'invalid');
  end;

  return jsonb_build_object('status', 'created', 'participant_id', v_row.id,
                            'full_name', v_row.full_name, 'side', v_row.side);
end;
$$;

create or replace function public.register_participant(
  p_full_name              text,
  p_mobile_number          text,
  p_normalized_mobile      text,
  p_email                  text,
  p_normalized_email       text,
  p_gender                 public.participant_gender,
  p_address                text,
  p_side                   public.participant_side,
  p_consent                boolean,
  p_consent_policy_version text,
  p_request_id             uuid
)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select public.register_participant(
    p_full_name, p_mobile_number, p_normalized_mobile, p_email, p_normalized_email,
    p_gender, p_address, p_side, p_consent, p_consent_policy_version, p_request_id, null::text
  );
$$;

revoke execute on function public.register_participant(text, text, text, text, text, public.participant_gender, text, public.participant_side, boolean, text, uuid) from public, anon, authenticated;
grant execute on function public.register_participant(text, text, text, text, text, public.participant_gender, text, public.participant_side, boolean, text, uuid) to service_role;

revoke execute on function public.register_participant(text, text, text, text, text, public.participant_gender, text, public.participant_side, boolean, text, uuid, text) from public, anon, authenticated;
grant execute on function public.register_participant(text, text, text, text, text, public.participant_gender, text, public.participant_side, boolean, text, uuid, text) to service_role;

-- 4. Update verification functions to exclude soft-deleted participants
create or replace function public.lookup_registration_for_verification(p_mobile text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean;
  v_digits  text;
  v_p       public.participants%rowtype;
  v_c       public.checkins%rowtype;
begin
  select verification_enabled into v_enabled from public.app_settings where id;
  if not coalesce(v_enabled, false) then
    return jsonb_build_object('status', 'disabled', 'message', 'Verification is currently closed.');
  end if;

  if to_regclass('public.lucky_draws') is not null
     and exists (select 1 from public.lucky_draws where status = 'completed') then
    return jsonb_build_object('status', 'closed', 'message', 'Verification has ended for the lucky draw.');
  end if;

  v_digits := right(regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g'), 10);

  if char_length(v_digits) <> 10 then
    return jsonb_build_object('status', 'invalid', 'message', 'Enter a valid 10-digit mobile number.');
  end if;

  select * into v_p from public.participants
   where not is_deleted
     and (
       normalized_mobile = p_mobile
       or mobile_number = p_mobile
       or right(regexp_replace(coalesce(normalized_mobile, ''), '\D', '', 'g'), 10) = v_digits
       or right(regexp_replace(coalesce(mobile_number, ''), '\D', '', 'g'), 10) = v_digits
     )
   order by registered_at desc
   limit 1;

  if not found then
    return jsonb_build_object(
      'status', 'not_found',
      'message', 'We couldn''t find a registration associated with this mobile number. Please check your number and try again.'
    );
  end if;

  if v_p.registration_status <> 'registered' then
    return jsonb_build_object('status', 'inactive', 'message', 'This registration is cancelled or inactive.');
  end if;

  select * into v_c from public.checkins where participant_id = v_p.id;

  return jsonb_build_object(
    'status', v_p.verification_status,
    'participant_id', v_p.id,
    'full_name', v_p.full_name,
    'display_name', split_part(btrim(v_p.full_name), ' ', 1),
    'mobile_number', v_p.mobile_number,
    'normalized_mobile', v_p.normalized_mobile,
    'side', v_p.side,
    'registered_at', v_p.registered_at,
    'verified_at', v_p.verified_at,
    'verification_method', coalesce(v_p.verification_method, v_c.verification_method)
  );
end;
$$;

create or replace function public.verify_participant(p_normalized_mobile text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean;
  v_digits  text;
  v_p       public.participants%rowtype;
begin
  select verification_enabled into v_enabled from public.app_settings where id;
  if not coalesce(v_enabled, false) then
    return jsonb_build_object('status', 'disabled');
  end if;

  if to_regclass('public.lucky_draws') is not null
     and exists (select 1 from public.lucky_draws where status = 'completed') then
    return jsonb_build_object('status', 'closed');
  end if;

  v_digits := right(regexp_replace(coalesce(p_normalized_mobile, ''), '\D', '', 'g'), 10);

  select * into v_p from public.participants
   where not is_deleted
     and (
       normalized_mobile = p_normalized_mobile
       or mobile_number = p_normalized_mobile
       or (char_length(v_digits) = 10 and (
         right(regexp_replace(coalesce(normalized_mobile, ''), '\D', '', 'g'), 10) = v_digits
         or right(regexp_replace(coalesce(mobile_number, ''), '\D', '', 'g'), 10) = v_digits
       ))
     )
   order by registered_at desc
   limit 1;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_p.registration_status <> 'registered' then
    return jsonb_build_object('status', 'inactive');
  end if;

  update public.participants
     set verification_status = 'verified',
         verified_at = now(),
         verification_method = 'common_qr_mobile_match'
   where id = v_p.id and verification_status = 'pending' and not is_deleted
  returning * into v_p;

  if not found then
    select * into v_p from public.participants where id = v_p.id;
    return jsonb_build_object(
      'status', 'already_verified',
      'participant_id', v_p.id,
      'full_name', v_p.full_name,
      'display_name', split_part(btrim(v_p.full_name), ' ', 1),
      'side', v_p.side,
      'verified_at', v_p.verified_at
    );
  end if;

  insert into public.checkins (participant_id, verification_method, verified_at)
  values (v_p.id, 'common_qr_mobile_match', v_p.verified_at)
  on conflict (participant_id) do update set
    verification_method = excluded.verification_method,
    verified_at = excluded.verified_at;

  return jsonb_build_object(
    'status', 'verified',
    'participant_id', v_p.id,
    'full_name', v_p.full_name,
    'display_name', split_part(btrim(v_p.full_name), ' ', 1),
    'side', v_p.side,
    'verified_at', v_p.verified_at
  );
end;
$$;

-- 5. Update execute_lucky_draw so soft-deleted participants are excluded from eligibility
--    and deadline-expired registration counts as closed automatically.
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
  v_pool     uuid[];
  v_n        integer;
  v_k        integer;
  v_i        integer;
  v_j        integer;
  v_tmp      uuid;
  v_draw_id  uuid;
begin
  if not public.is_owner() then
    raise exception 'owner_required' using errcode = 'P0001';
  end if;

  select * into v_cfg from public.lucky_draw_config where id for update;

  if exists (select 1 from public.lucky_draws where status = 'completed') then
    raise exception 'draw_already_completed' using errcode = 'P0001';
  end if;

  select registration_open, registration_deadline into v_open, v_deadline from public.app_settings where id;
  if coalesce(v_open, true) and (v_deadline is null or now() < v_deadline) then
    raise exception 'registration_open' using errcode = 'P0001';
  end if;

  if v_cfg.winner_count <> p_expected_winner_count or v_cfg.eligibility_rule <> p_expected_rule then
    raise exception 'config_changed' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(p.id order by p.id), '{}')
    into v_pool
    from public.participants p
   where p.registration_status = 'registered'
     and not p.is_deleted
     and (v_cfg.eligibility_rule = 'all_registered' or p.verification_status = 'verified');

  v_n := coalesce(array_length(v_pool, 1), 0);
  v_k := v_cfg.winner_count;

  if v_n = 0 then
    raise exception 'no_eligible_participants' using errcode = 'P0001';
  end if;
  if v_n < v_k then
    raise exception 'insufficient_eligible_participants' using errcode = 'P0001';
  end if;

  insert into public.lucky_draws (event_id, winner_count, eligibility_rule, eligible_count,
                                  eligible_participant_snapshot, executed_by)
  values (v_cfg.event_id, v_k, v_cfg.eligibility_rule, v_n, to_jsonb(v_pool), auth.uid())
  returning id into v_draw_id;

  for v_i in 1 .. v_k loop
    v_j := v_i + public.secure_random_int(v_n - v_i + 1);
    v_tmp := v_pool[v_i];
    v_pool[v_i] := v_pool[v_j];
    v_pool[v_j] := v_tmp;
  end loop;

  insert into public.lucky_draw_winners (draw_id, participant_id, winner_position, public_display_name)
  select v_draw_id, w.pid, w.pos::integer, public.public_display_name(p.full_name)
    from unnest(v_pool[1:v_k]) with ordinality as w(pid, pos)
    join public.participants p on p.id = w.pid;

  perform public.write_audit('lucky_draw.execute', 'lucky_draw', v_draw_id::text, null,
    jsonb_build_object('winner_count', v_k, 'eligibility_rule', v_cfg.eligibility_rule, 'eligible_count', v_n));

  return v_draw_id;
end;
$$;

-- 6. Update admin_dashboard_stats to count only active (non-deleted) participants + track total_deleted
create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'total_registered',  count(*) filter (where not is_deleted and registration_status = 'registered'),
    'total_cancelled',   count(*) filter (where not is_deleted and registration_status = 'cancelled'),
    'total_deleted',     count(*) filter (where is_deleted),
    'bride_registered',  count(*) filter (where not is_deleted and registration_status = 'registered' and side = 'bride'),
    'groom_registered',  count(*) filter (where not is_deleted and registration_status = 'registered' and side = 'groom'),
    'total_verified',    count(*) filter (where not is_deleted and registration_status = 'registered' and verification_status = 'verified'),
    'total_pending',     count(*) filter (where not is_deleted and registration_status = 'registered' and verification_status = 'pending'),
    'bride_verified',    count(*) filter (where not is_deleted and registration_status = 'registered' and verification_status = 'verified' and side = 'bride'),
    'groom_verified',    count(*) filter (where not is_deleted and registration_status = 'registered' and verification_status = 'verified' and side = 'groom'),
    'male_registered',   count(*) filter (where not is_deleted and registration_status = 'registered' and gender = 'male'),
    'female_registered', count(*) filter (where not is_deleted and registration_status = 'registered' and gender = 'female')
  )
  into v_result
  from public.participants;

  return v_result || jsonb_build_object(
    'winner_count', (select count(*) from public.lucky_draw_winners w
                       join public.lucky_draws d on d.id = w.draw_id and d.status = 'completed'),
    'failed_verifications_24h', (select count(*) from public.security_events
                                  where event_type = 'verification_not_found'
                                    and created_at > now() - interval '24 hours'),
    'rate_limited_24h', (select count(*) from public.security_events
                          where event_type = 'rate_limited'
                            and created_at > now() - interval '24 hours')
  );
end;
$$;

-- 7. Update admin_event_interests_view so deleted participants are not shown as active linked guests
create or replace view public.admin_event_interests_view as
select
  ei.id,
  ei.event_id,
  ei.visitor_id,
  ei.created_at,
  e.name as event_name,
  e.slug as event_slug,
  e.event_date,
  coalesce(v.name, 'Eco Villagio Resorts & Gardens') as venue_name,
  p.id as participant_id,
  coalesce(p.full_name, 'Anonymous Guest') as guest_name,
  p.email as guest_email,
  p.mobile_number as guest_phone,
  (p.id is not null) as is_registered
from public.event_interests ei
join public.events e on e.id = ei.event_id
left join public.venues v on v.id = e.venue_id
left join public.participants p on (
  not p.is_deleted
  and (p.id = ei.participant_id or (ei.participant_id is null and p.visitor_id = ei.visitor_id))
);

-- 8. Audited soft-delete and restore RPCs (strictly restricted to active administrators)
create or replace function public.admin_soft_delete_participant(
  p_participant_id uuid,
  p_reason         text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p      public.participants%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  -- Prevent deleting a participant who is a recorded winner of a completed draw.
  if exists (
    select 1
      from public.lucky_draw_winners w
      join public.lucky_draws d on d.id = w.draw_id
     where w.participant_id = p_participant_id
       and d.status = 'completed'
  ) then
    raise exception 'draw_already_completed' using errcode = 'P0001';
  end if;

  select * into v_p from public.participants where id = p_participant_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if v_p.is_deleted then
    return;
  end if;

  update public.participants
     set is_deleted = true,
         deleted_at = now(),
         deleted_by = auth.uid(),
         delete_reason = v_reason
   where id = p_participant_id
  returning * into v_p;

  perform public.write_audit(
    'participant.deleted',
    'participant',
    p_participant_id::text,
    jsonb_build_object(
      'full_name', v_p.full_name,
      'mobile_number', v_p.mobile_number,
      'email', v_p.email,
      'side', v_p.side,
      'registration_status', v_p.registration_status,
      'verification_status', v_p.verification_status,
      'is_deleted', false
    ),
    jsonb_build_object(
      'is_deleted', true,
      'deleted_at', v_p.deleted_at,
      'deleted_by', v_p.deleted_by
    ),
    v_reason
  );
end;
$$;

create or replace function public.admin_restore_participant(
  p_participant_id uuid,
  p_reason         text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p      public.participants%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  select * into v_p from public.participants where id = p_participant_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if not v_p.is_deleted then
    return;
  end if;

  begin
    update public.participants
       set is_deleted = false,
           deleted_at = null,
           deleted_by = null,
           delete_reason = null
     where id = p_participant_id;
  exception
    when unique_violation then
      raise exception 'duplicate' using errcode = 'P0001';
  end;

  perform public.write_audit(
    'participant.restored',
    'participant',
    p_participant_id::text,
    jsonb_build_object('is_deleted', true, 'deleted_at', v_p.deleted_at, 'deleted_by', v_p.deleted_by),
    jsonb_build_object('is_deleted', false),
    v_reason
  );
end;
$$;

revoke execute on function public.admin_soft_delete_participant(uuid, text) from public, anon;
revoke execute on function public.admin_restore_participant(uuid, text) from public, anon;
grant execute on function public.admin_soft_delete_participant(uuid, text) to authenticated;
grant execute on function public.admin_restore_participant(uuid, text) to authenticated;
