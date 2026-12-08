-- Run only against a disposable PostgreSQL cluster that has both migrations.
begin;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');
insert into public.workout_sessions (id,user_id,routine_name,date)
  values ('00000000-0000-4000-8000-000000000099','00000000-0000-4000-8000-000000000002','other account','2026-12-01');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);

insert into public.routines (id, user_id, name, exercises) values (
  '00000000-0000-4000-8000-000000000011', auth.uid(), 'synthetic routine',
  '[{"id":"ex","name":"test","sets":2,"targetWeight":20,"targetReps":8,"incrementWeight":2}]');
insert into public.workout_sessions (id,user_id,routine_name,date)
  values ('00000000-0000-4000-8000-000000000020',auth.uid(),'unrelated history','2026-12-01');

do $test$
declare
  p jsonb := '{"id":"00000000-0000-4000-8000-000000000021","routine_id":"00000000-0000-4000-8000-000000000011","date":"2026-12-08","completed_at":"2026-12-08T02:00:00Z","exercises":[{"routineExerciseId":"ex","name":"test","targetSets":2,"targetWeight":20,"targetReps":8,"incrementWeight":2,"sets":[{"setNumber":2,"actualWeight":20,"actualReps":8}]}]}';
  result jsonb;
  full_id jsonb := '"00000000-0000-4000-8000-000000000022"';
  stale_id jsonb := '"00000000-0000-4000-8000-000000000023"';
begin
  result := public.nextset_commit_workout(p);
  if result#>>'{session,exercises,0,successful}' <> 'false' or
    result#>>'{session,exercises,0,sets,0,setNumber}' <> '2' or
    result#>>'{routine,exercises,0,targetWeight}' <> '20' then raise exception 'Partial workout'; end if;
  p := jsonb_set(jsonb_set(p, '{id}', full_id), '{exercises,0,sets}',
    '[{"setNumber":1,"actualWeight":20,"actualReps":8},{"setNumber":2,"actualWeight":20,"actualReps":8}]');
  result := public.nextset_commit_workout(p);
  if result#>>'{session,exercises,0,successful}' <> 'true' or
    result#>>'{routine,exercises,0,targetWeight}' <> '22' then raise exception 'Full workout'; end if;
  if public.nextset_commit_workout(p) <> result then raise exception 'Idempotent result'; end if;
  result := public.nextset_commit_workout(jsonb_set(p, '{id}', stale_id));
  if result#>>'{session,exercises,0,successful}' <> 'false' or
    result#>>'{routine,exercises,0,targetWeight}' <> '22' then raise exception 'Stale device'; end if;
  if (select count(*) from public.workout_sessions) <> 4 then raise exception 'Unrelated history lost'; end if;

  begin
    perform public.nextset_replace_data('[]', '{"monday":"00000000-0000-4000-8000-000000000011"}', '[]', '[]');
    raise exception 'Invalid backup was accepted';
  exception when others then
    if sqlerrm <> 'Invalid schedule routine' then raise; end if;
  end;
  if (select count(*) from public.workout_sessions) <> 4 then raise exception 'Backup failure changed data'; end if;

  perform public.nextset_replace_data('[]', '{}', null, null);
  if (select count(*) from public.workout_sessions) <> 4 then raise exception 'Routine reset lost history'; end if;
  perform public.nextset_replace_data(
    '[{"id":"00000000-0000-4000-8000-000000000011","name":"restored","exercises":[],"created_at":"2026-12-08T00:00Z","updated_at":"2026-12-08T00:00Z"}]',
    '{"monday":"00000000-0000-4000-8000-000000000011"}',
    '[{"id":"00000000-0000-4000-8000-000000000020","routine_id":"00000000-0000-4000-8000-000000000011","routine_name":"restored","date":"2026-12-01","exercises":[],"total_volume":0,"completed_at":"2026-12-08T00:00Z"}]',
    '[{"id":"00000000-0000-4000-8000-000000000031","date":"2026-12-08","weight":70,"created_at":"2026-12-08T00:00Z","updated_at":"2026-12-08T00:00Z"}]');
  if (select count(*) from public.workout_sessions where routine_id is not null) <> 1 or
     (select count(*) from public.weekly_schedules where monday is not null) <> 1 or
     (select count(*) from public.weight_logs where weight = 70) <> 1 then raise exception 'Restore lost references or data'; end if;

  perform public.nextset_replace_data('[]', '{}', '[]', '[]');
  if exists (select 1 from public.workout_sessions) then raise exception 'Explicit reset did not clear history'; end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  if (select count(*) from public.workout_sessions) <> 1 then raise exception 'Other account history lost'; end if;
end
$test$;
rollback;
