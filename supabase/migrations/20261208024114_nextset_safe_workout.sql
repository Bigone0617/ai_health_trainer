-- Workout completion and explicit backup replacement run atomically under existing RLS.
create or replace function public.nextset_commit_workout(p_session jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  session_id uuid := (p_session->>'id')::uuid;
  requested_routine uuid := (p_session->>'routine_id')::uuid;
  saved public.workout_sessions%rowtype;
  routine public.routines%rowtype;
  logs jsonb := '[]'::jsonb;
  log jsonb;
  ex jsonb;
  n integer;
  hit boolean;
  next_weight numeric;
  volume numeric := 0;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 419));
  select * into saved from public.workout_sessions where user_id = uid and id = session_id;
  if found then
    select * into routine from public.routines where user_id = uid and id = saved.routine_id;
    return jsonb_build_object('session', to_jsonb(saved), 'routine',
      case when routine.id is not null then to_jsonb(routine) end);
  end if;

  select * into strict routine from public.routines where user_id = uid and id = requested_routine for update;
  if p_session->'exercises' is null or jsonb_typeof(p_session->'exercises') <> 'array'
    or jsonb_array_length(p_session->'exercises') = 0 then
    raise exception 'At least one completed set is required';
  end if;
  if (select count(distinct value->>'routineExerciseId') from jsonb_array_elements(p_session->'exercises'))
    <> jsonb_array_length(p_session->'exercises') then raise exception 'Duplicate or missing exercise'; end if;

  for log in select value from jsonb_array_elements(p_session->'exercises') loop
    if log->'sets' is null or jsonb_typeof(log->'sets') <> 'array'
      or jsonb_array_length(log->'sets') = 0 then raise exception 'Empty set log'; end if;
    n := (log->>'targetSets')::integer;
    if n is null or n < 1 or
      (select count(distinct (s->>'setNumber')::integer) from jsonb_array_elements(log->'sets') as sets(s)) <>
        jsonb_array_length(log->'sets') or
      exists (select 1 from jsonb_array_elements(log->'sets') as sets(s)
        where jsonb_typeof(s->'actualWeight') is distinct from 'number'
          or jsonb_typeof(s->'actualReps') is distinct from 'number'
          or (s->>'setNumber')::integer not between 1 and n
          or (s->>'actualWeight')::numeric < 0
          or (s->>'actualReps')::numeric < 0
          or (s->>'actualReps')::numeric <> trunc((s->>'actualReps')::numeric)) then
      raise exception 'Invalid completed set';
    end if;
    select value into ex from jsonb_array_elements(routine.exercises)
      where value->>'id' = log->>'routineExerciseId';
    hit := coalesce(ex is not null
      and (ex->>'sets')::integer = n
      and (ex->>'targetReps')::numeric = (log->>'targetReps')::numeric
      and (ex->>'targetWeight')::numeric = (log->>'targetWeight')::numeric
      and (ex->>'incrementWeight')::numeric = (log->>'incrementWeight')::numeric
      and (ex->>'incrementWeight')::numeric > 0
      and jsonb_array_length(log->'sets') = n
      and not exists (select 1 from jsonb_array_elements(log->'sets') as sets(s)
        where (s->>'actualWeight')::numeric < (ex->>'targetWeight')::numeric
          or (s->>'actualReps')::numeric < (ex->>'targetReps')::numeric), false);
    next_weight := coalesce((ex->>'targetWeight')::numeric, (log->>'targetWeight')::numeric);
    if hit then
      next_weight := next_weight + (ex->>'incrementWeight')::numeric;
      select jsonb_agg(case when value->>'id' = log->>'routineExerciseId'
          then value || jsonb_build_object('targetWeight', next_weight) else value end order by ord)
        into routine.exercises from jsonb_array_elements(routine.exercises) with ordinality as r(value, ord);
      update public.routines set exercises = routine.exercises, updated_at = now()
        where user_id = uid and id = routine.id returning updated_at into routine.updated_at;
    end if;
    logs := logs || jsonb_build_array(log || jsonb_build_object('successful', hit, 'nextTargetWeight', next_weight));
    select volume + sum((s->>'actualWeight')::numeric * (s->>'actualReps')::numeric)
      into volume from jsonb_array_elements(log->'sets') as sets(s);
  end loop;

  insert into public.workout_sessions (id, user_id, routine_id, routine_name, date, exercises, total_volume, completed_at)
    values (session_id, uid, routine.id, routine.name, (p_session->>'date')::date,
      logs, volume, (p_session->>'completed_at')::timestamptz)
    returning * into saved;
  return jsonb_build_object('session', to_jsonb(saved), 'routine', to_jsonb(routine));
end;
$$;

create or replace function public.nextset_replace_data(
  p_routines jsonb, p_schedule jsonb, p_sessions jsonb, p_weights jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Authentication required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 419));
  if exists (select 1 from jsonb_each_text(p_schedule) as d(day, rid)
    where rid is not null and not exists (select 1 from jsonb_array_elements(p_routines) as item(r)
      where r->>'id' = rid)) then raise exception 'Invalid schedule routine'; end if;

  insert into public.routines (id, user_id, name, exercises, created_at, updated_at)
    select r.id, uid, r.name, r.exercises, r.created_at, r.updated_at
    from jsonb_to_recordset(p_routines) as r(id uuid, name text, exercises jsonb,
      created_at timestamptz, updated_at timestamptz)
    on conflict (id) do update set name = excluded.name, exercises = excluded.exercises,
      created_at = excluded.created_at, updated_at = excluded.updated_at;

  delete from public.weekly_schedules where user_id = uid;
  if p_schedule <> '{}'::jsonb then
    insert into public.weekly_schedules (user_id, monday, tuesday, wednesday, thursday, friday, saturday, sunday)
      values (uid, (p_schedule->>'monday')::uuid, (p_schedule->>'tuesday')::uuid,
        (p_schedule->>'wednesday')::uuid, (p_schedule->>'thursday')::uuid, (p_schedule->>'friday')::uuid,
        (p_schedule->>'saturday')::uuid, (p_schedule->>'sunday')::uuid);
  end if;
  delete from public.routines where user_id = uid and not exists (
    select 1 from jsonb_array_elements(p_routines) as item(r) where (r->>'id')::uuid = routines.id);

  if p_sessions is not null then
    delete from public.workout_sessions where user_id = uid;
    insert into public.workout_sessions (id, user_id, routine_id, routine_name, date, exercises, total_volume, completed_at)
      select s.id, uid, r.id, s.routine_name, s.date, s.exercises, s.total_volume, s.completed_at
      from jsonb_to_recordset(p_sessions) as s(id uuid, routine_id uuid, routine_name text, date date,
        exercises jsonb, total_volume numeric, completed_at timestamptz)
      left join public.routines r on r.user_id = uid and r.id = s.routine_id;
  end if;
  if p_weights is not null then
    delete from public.weight_logs where user_id = uid;
    insert into public.weight_logs (id, user_id, date, weight, created_at, updated_at)
      select w.id, uid, w.date, w.weight, w.created_at, w.updated_at
      from jsonb_to_recordset(p_weights) as w(id uuid, date date, weight numeric,
        created_at timestamptz, updated_at timestamptz);
  end if;
end;
$$;

revoke execute on function public.nextset_commit_workout(jsonb) from public, anon;
revoke execute on function public.nextset_replace_data(jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.nextset_commit_workout(jsonb) to authenticated;
grant execute on function public.nextset_replace_data(jsonb, jsonb, jsonb, jsonb) to authenticated;
