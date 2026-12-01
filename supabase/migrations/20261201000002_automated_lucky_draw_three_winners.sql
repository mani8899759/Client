-- ═══════════════════════════════════════════════════════════════════════════
-- 20261201000002 · Automated 3-Winner Lucky Draw, Auto-Publication, & Claim Statuses
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Support 'not_present' gift collection status alongside 'pending', 'contacted', 'delivered'
alter type public.gift_status add value if not exists 'not_present';

-- 2. Track gift collection timestamp & administrator on lucky_draw_winners
alter table public.lucky_draw_winners
  add column if not exists status_updated_at timestamptz,
  add column if not exists status_updated_by uuid;

-- 3. Configure Lucky Draw defaults to 3 winners from all active pre-deadline registrations
alter table public.lucky_draw_config
  alter column winner_count set default 3,
  alter column eligibility_rule set default 'all_registered';

update public.lucky_draw_config
   set winner_count = 3,
       eligibility_rule = 'all_registered'
 where id;

-- 4. Update admin_dashboard_stats to include eligible_participants (pre-deadline & not deleted)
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

-- 5. Update execute_lucky_draw:
--    - Requires registration closed (manual or deadline reached)
--    - Draws from active pre-deadline registrations (no OTP/QR/manual verification required when eligibility_rule = 'all_registered')
--    - Saves actual participant full name for public winner announcement
--    - Automatically sets winners_public = true inside the same transaction so the homepage updates immediately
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

  -- Lock configuration row to prevent concurrent draw executions.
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
     and (v_deadline is null or p.registered_at < v_deadline)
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

  -- Unbiased Fisher-Yates shuffle on locked pool using pgcrypto CSPRNG.
  for v_i in 1 .. v_k loop
    v_j := v_i + public.secure_random_int(v_n - v_i + 1);
    v_tmp := v_pool[v_i];
    v_pool[v_i] := v_pool[v_j];
    v_pool[v_j] := v_tmp;
  end loop;

  insert into public.lucky_draw_winners (draw_id, participant_id, winner_position, public_display_name)
  select v_draw_id, w.pid, w.pos::integer, left(btrim(p.full_name), 80)
    from unnest(v_pool[1:v_k]) with ordinality as w(pid, pos)
    join public.participants p on p.id = w.pid;

  -- Automatically publish winners to the public homepage once draw completes.
  update public.app_settings
     set winners_public = true
   where id and not winners_public;

  perform public.write_audit('lucky_draw.execute', 'lucky_draw', v_draw_id::text, null,
    jsonb_build_object('winner_count', v_k, 'eligibility_rule', v_cfg.eligibility_rule, 'eligible_count', v_n));

  return v_draw_id;
end;
$$;

-- 6. Update admin_update_winner to record gift collection timestamp and admin user
create or replace function public.admin_update_winner(
  p_winner_id           uuid,
  p_gift_status         public.gift_status,
  p_public_display_name text,
  p_gift_notes          text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.lucky_draw_winners%rowtype;
  v_new public.lucky_draw_winners%rowtype;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  select * into v_old from public.lucky_draw_winners where id = p_winner_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  update public.lucky_draw_winners
     set gift_status = p_gift_status,
         public_display_name = coalesce(nullif(btrim(p_public_display_name), ''), v_old.public_display_name),
         gift_notes = nullif(btrim(coalesce(p_gift_notes, '')), ''),
         status_updated_at = case
           when p_gift_status is distinct from v_old.gift_status then now()
           else v_old.status_updated_at
         end,
         status_updated_by = case
           when p_gift_status is distinct from v_old.gift_status then auth.uid()
           else v_old.status_updated_by
         end
   where id = p_winner_id
  returning * into v_new;

  if v_new.gift_status is distinct from v_old.gift_status then
    perform public.write_audit('winner.gift_status', 'lucky_draw_winner', p_winner_id::text,
      jsonb_build_object('gift_status', v_old.gift_status, 'status_updated_at', v_old.status_updated_at),
      jsonb_build_object('gift_status', v_new.gift_status, 'status_updated_at', v_new.status_updated_at, 'status_updated_by', v_new.status_updated_by));
  end if;
  if v_new.public_display_name is distinct from v_old.public_display_name
     or v_new.gift_notes is distinct from v_old.gift_notes then
    perform public.write_audit('winner.update', 'lucky_draw_winner', p_winner_id::text,
      jsonb_build_object('public_display_name', v_old.public_display_name, 'gift_notes', v_old.gift_notes),
      jsonb_build_object('public_display_name', v_new.public_display_name, 'gift_notes', v_new.gift_notes));
  end if;
end;
$$;
