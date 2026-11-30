-- NULL preserves existing released steps. A configured window has an explicit allowlist.
alter table public.service_segments add column allowed_overlap_services uuid[];

do $$ begin execute format('grant aesthenda_appointments_owner to %I with set true',current_user);end $$;
grant create on schema aesthenda_private to aesthenda_appointments_owner;
set local role aesthenda_appointments_owner;
create or replace function aesthenda_private.plan_fits(p_bid uuid,p_pid uuid,p_client uuid,p_start timestamptz,p_plan jsonb,p_hours jsonb,p_ignore uuid) returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare duration integer:=aesthenda_private.plan_duration(p_plan); finish timestamptz;  a public.appointments%rowtype; existing_plan jsonb; candidate jsonb; existing jsonb; boundary timestamptz; candidate_service uuid;
begin
 finish:=p_start+make_interval(mins=>duration);
 -- Reuse the established civil-time, complete-visit working-hours and DST rules.
 if not aesthenda_private.civil_visit_fits(p_start,duration,p_hours) then return false;end if;
 -- Existing blocks and unsnapshotted holds remain conservative full-visit reservations.
 if exists(select 1 from public.calendar_blocks where business_id=p_bid and professional_id=p_pid and removed_at is null and start_at<finish and end_at>p_start) then return false;end if;
 if exists(select 1 from public.booking_holds where business_id=p_bid and professional_id=p_pid and status='active' and expires_at>statement_timestamp() and start_at<finish and end_at>p_start) then return false;end if;
 select service_id into candidate_service from public.service_segments
 where id=(p_plan->0->>'serviceSegmentId')::uuid;
 for a in select * from public.appointments where business_id=p_bid and professional_id=p_pid and (p_ignore is null or id<>p_ignore) and status in ('pending','confirmed') and start_at<finish and end_at>p_start loop
  if (p_client is not null and a.client_id=p_client) then return false;end if;
  existing_plan:=case when a.timing_plan is not null and jsonb_array_length(a.timing_plan) between 1 and 20 and a.end_at=a.start_at+make_interval(mins=>aesthenda_private.plan_duration(a.timing_plan)) and aesthenda_private.timing_matches(a.id,a.timing_plan) then a.timing_plan else aesthenda_private.legacy_timing_plan(a.service_snapshot,ceil(extract(epoch from a.end_at-a.start_at)/60)::integer) end;
  -- Check either booking order. The entire shorter visit must fit in one open window.
  if not exists (
   select 1 from jsonb_array_elements(existing_plan) item(step)
   left join public.service_segments segment on segment.id=(item.step->>'serviceSegmentId')::uuid
   where item.step->>'kind'='processing' and not (item.step->>'occupied')::boolean
    and a.start_at+make_interval(mins=>(item.step->>'startOffset')::integer)<=p_start
    and a.start_at+make_interval(mins=>(item.step->>'startOffset')::integer+(item.step->>'durationMinutes')::integer)>=finish
    and (segment.allowed_overlap_services is null or candidate_service=any(segment.allowed_overlap_services))
  ) and not exists (
   select 1 from jsonb_array_elements(p_plan) item(step)
   left join public.service_segments segment on segment.id=(item.step->>'serviceSegmentId')::uuid
   where item.step->>'kind'='processing' and not (item.step->>'occupied')::boolean
    and p_start+make_interval(mins=>(item.step->>'startOffset')::integer)<=a.start_at
    and p_start+make_interval(mins=>(item.step->>'startOffset')::integer+(item.step->>'durationMinutes')::integer)>=a.end_at
    and (segment.allowed_overlap_services is null or a.service_id=any(segment.allowed_overlap_services))
  ) then return false; end if;
  for candidate in select value from jsonb_array_elements(p_plan) where (value->>'occupied')::boolean loop
   for existing in select value from jsonb_array_elements(existing_plan) where (value->>'occupied')::boolean loop
    if p_start+make_interval(mins=>(candidate->>'startOffset')::integer)<a.start_at+make_interval(mins=>(existing->>'startOffset')::integer+(existing->>'durationMinutes')::integer)
     and a.start_at+make_interval(mins=>(existing->>'startOffset')::integer)<p_start+make_interval(mins=>(candidate->>'startOffset')::integer+(candidate->>'durationMinutes')::integer) then return false;end if;
   end loop;
  end loop;
 end loop;
 -- Count full client visits at half-open interval boundaries, including released time.
 for boundary in select p_start union select greatest(p_start,start_at) from public.appointments where business_id=p_bid and professional_id=p_pid and (p_ignore is null or id<>p_ignore) and status in ('pending','confirmed') and start_at<finish and end_at>p_start loop
  if (select count(*) from public.appointments where business_id=p_bid and professional_id=p_pid and (p_ignore is null or id<>p_ignore) and status in ('pending','confirmed') and start_at<=boundary and end_at>boundary)+1>2 then return false;end if;
 end loop;
 return true;
end $$;
create or replace function aesthenda_private.read_booking_preferences_v2(p_actor uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin
 return aesthenda_private.read_booking_preferences_v1(p_actor) ||
  '{"processingEnabled":true,"maxConcurrentClients":2}'::jsonb;
end $$;
create or replace function aesthenda_private.save_booking_preferences_v2(p_actor uuid,p_revision integer,p_auto boolean,p_processing boolean,p_limit integer) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare bid uuid; prior aesthenda_private.booking_preferences%rowtype;
begin
 -- Legacy callers still send these arguments during rollout.
 p_processing:=true;
 p_limit:=2;
 bid:=aesthenda_private.appointment_context(p_actor);
 if p_revision is null or p_revision<0 or p_auto is null or p_processing is null or p_limit is null or p_limit not between 2 and 10 then raise exception 'INVALID_INPUT';end if;
 perform pg_advisory_xact_lock(hashtextextended(bid::text,2));
 select * into prior from aesthenda_private.booking_preferences where business_id=bid;
 if coalesce(prior.revision,0)<>p_revision then
  if prior.auto_confirm=p_auto and prior.processing_enabled=p_processing and prior.max_concurrent_clients=p_limit and prior.revision=p_revision+1 then return;end if;
  raise exception 'STALE_PREFERENCES';
 end if;
 insert into aesthenda_private.booking_preferences(business_id,auto_confirm,processing_enabled,max_concurrent_clients) values(bid,p_auto,p_processing,p_limit)
 on conflict(business_id) do update set auto_confirm=excluded.auto_confirm,processing_enabled=excluded.processing_enabled,max_concurrent_clients=excluded.max_concurrent_clients,revision=booking_preferences.revision+1;
 insert into public.audit_events(business_id,actor_id,entity_type,entity_id,action,metadata) values(bid,p_actor,'Business',bid,'updateBookingPreferences',jsonb_build_object('auto_confirm',p_auto,'processing_enabled',p_processing,'max_concurrent_clients',p_limit,'prior_revision',p_revision));
end $$;
reset role;
revoke create on schema aesthenda_private from aesthenda_appointments_owner;
do $$ begin execute format('grant aesthenda_appointments_owner to %I with set false',current_user);end $$;
do $$ begin execute format('grant aesthenda_services_owner to %I with set true',current_user);end $$;
grant create on schema aesthenda_private to aesthenda_services_owner;
set local role aesthenda_services_owner;
create or replace function aesthenda_private.normalize_service_steps(p_steps jsonb) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare step jsonb; result jsonb:='[]'; offset_minutes integer:=0; duration integer;
begin
 if p_steps is null or jsonb_typeof(p_steps)<>'array' or jsonb_array_length(p_steps) not between 1 and 20 then raise exception 'INVALID_STEPS';end if;
 for step in select value from jsonb_array_elements(p_steps) loop
  if jsonb_typeof(step)<>'object' or (select count(*) from jsonb_object_keys(step))<>4+(step ? 'allowedOverlapServiceIds')::integer or not(step ?& array['label','kind','durationMinutes','released'])
   or jsonb_typeof(step->'label') is distinct from 'string' or length(btrim(step->>'label')) not between 1 and 80
   or step->>'kind' not in ('active','processing') or jsonb_typeof(step->'kind') is distinct from 'string'
   or jsonb_typeof(step->'durationMinutes') is distinct from 'number' or (step->>'durationMinutes') !~ '^[0-9]{1,4}$'
   or jsonb_typeof(step->'released') is distinct from 'boolean' then raise exception 'INVALID_STEPS';end if;
  duration:=(step->>'durationMinutes')::integer;
  if duration not between 1 and 1440 or offset_minutes+duration>1440 or (step->>'kind'='active' and (step->>'released')::boolean) then raise exception 'INVALID_STEPS';end if;
  if step ? 'allowedOverlapServiceIds' then
   if step->>'kind'<>'processing' or not (step->>'released')::boolean
    or jsonb_typeof(step->'allowedOverlapServiceIds') is distinct from 'array'
    or jsonb_array_length(step->'allowedOverlapServiceIds') not between 1 and 500
    or exists(select 1 from jsonb_array_elements(step->'allowedOverlapServiceIds') item
     where jsonb_typeof(item)<>'string' or (item #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
   then raise exception 'INVALID_STEPS'; end if;
  end if;
  result:=result||jsonb_build_array(jsonb_build_object('label',btrim(step->>'label'),'kind',step->>'kind','durationMinutes',duration,'occupied',not (step->>'released')::boolean,'startOffset',offset_minutes)||case when step ? 'allowedOverlapServiceIds' then jsonb_build_object('allowedOverlapServiceIds',step->'allowedOverlapServiceIds') else '{}'::jsonb end);offset_minutes:=offset_minutes+duration;
 end loop;
 return result;
end $$;
create or replace function aesthenda_private.save_service_v3(p_actor uuid,p_key uuid,p_id uuid,p_revision integer,p_name text,p_description text,p_cents bigint,p_steps jsonb,p_type text) returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare bid uuid; sid uuid; prior public.services%rowtype; replay aesthenda_private.service_timing_requests%rowtype; plan jsonb; step jsonb; total integer; version integer; fingerprint text;
begin
 bid:=aesthenda_private.service_context(p_actor);p_type:=btrim(p_type);if p_type is null or length(p_type) not between 1 and 80 then raise exception 'INVALID_SERVICE_TYPE';end if;plan:=aesthenda_private.normalize_service_steps(p_steps);
 if p_key is null or p_revision is null or p_revision<0 or (p_id is null and p_revision<>0) or (p_id is not null and p_revision<1) or p_name is null or length(btrim(p_name)) not between 1 and 160 or p_description is null or length(p_description)>2000 or p_cents is null or p_cents not between 0 and 99999999 then raise exception 'INVALID_INPUT';end if;
 fingerprint:=md5(jsonb_build_array(p_type,p_id,p_revision,btrim(p_name),btrim(p_description),p_cents,plan)::text);
 perform pg_advisory_xact_lock(hashtextextended(bid::text,2));
 select * into replay from aesthenda_private.service_timing_requests where business_id=bid and request_key=p_key;
 if found then if replay.fingerprint<>fingerprint then raise exception 'IDEMPOTENCY_CONFLICT';end if;return replay.service_id;end if;
 if exists (
  select 1 from jsonb_array_elements(plan) item(step)
  cross join lateral jsonb_array_elements_text(item.step->'allowedOverlapServiceIds') chosen(id)
  where not exists(select 1 from public.services s where s.id=chosen.id::uuid and s.business_id=bid and s.catalog_status='draft')
 ) then raise exception 'OVERLAP_SERVICE_UNAVAILABLE'; end if;
 select sum((value->>'durationMinutes')::integer) into total from jsonb_array_elements(plan);
 if p_id is null then
  insert into public.services(business_id,name,description,duration_minutes,price,price_cents,currency,catalog_status,is_active,is_public,create_request_key,timing_configured,service_type)
  values(bid,btrim(p_name),btrim(p_description),total,p_cents::numeric/100,p_cents,'USD','draft',false,false,p_key,true,p_type) returning id,revision into sid,version;
 else
  select * into prior from public.services where id=p_id for update;
  if not found or prior.catalog_status<>'draft' then raise exception 'SERVICE_UNAVAILABLE';end if;
  if prior.revision<>p_revision then raise exception 'STALE_SERVICE';end if;
  update public.services set service_type=p_type,name=btrim(p_name),description=btrim(p_description),duration_minutes=total,price=p_cents::numeric/100,price_cents=p_cents,revision=revision+1,timing_configured=true,updated_at=now() where id=p_id returning id,revision into sid,version;
 end if;
 for step in select value from jsonb_array_elements(plan) loop
  insert into public.service_segments(service_id,label,start_offset_minutes,duration_minutes,occupied_by_professional,kind,definition_revision,allowed_overlap_services)
  values(sid,step->>'label',(step->>'startOffset')::integer,(step->>'durationMinutes')::integer,(step->>'occupied')::boolean,step->>'kind',version,case when step ? 'allowedOverlapServiceIds' then array(select distinct value::uuid from jsonb_array_elements_text(step->'allowedOverlapServiceIds')) end);
 end loop;
 insert into aesthenda_private.service_timing_requests values(bid,p_key,fingerprint,sid);
 insert into public.audit_events(business_id,actor_id,entity_type,entity_id,action,metadata) values(bid,p_actor,'Service',sid,case when p_id is null then 'createService' else 'editService' end,jsonb_build_object('revision',version,'request_key',p_key,'step_count',jsonb_array_length(plan),'duration_minutes',total,'past_bookings_changed',false));
 return sid;
end $$;
create or replace function aesthenda_private.read_services_v1(p_actor uuid,p_id uuid default null) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform aesthenda_private.service_context(p_actor);
 return (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'description',s.description,'durationMinutes',s.duration_minutes,'priceCents',s.price_cents,'currency',s.currency,'status',s.catalog_status,'revision',s.revision,'serviceType',s.service_type,'steps',(select coalesce(jsonb_agg(jsonb_build_object('label',g.label,'kind',g.kind,'durationMinutes',g.duration_minutes,'released',g.kind='processing' and not g.occupied_by_professional)||case when g.allowed_overlap_services is null then '{}'::jsonb else jsonb_build_object('allowedOverlapServiceIds',g.allowed_overlap_services) end order by g.start_offset_minutes,g.id),'[]'::jsonb) from public.service_segments g where g.service_id=s.id and g.definition_revision=s.revision)) order by s.created_at,s.id),'[]'::jsonb) from public.services s where p_id is null or s.id=p_id);
end $$;
create or replace function aesthenda_private.set_service_deleted_v1(p_actor uuid,p_id uuid,p_revision integer,p_deleted boolean) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare bid uuid; prior public.services%rowtype; target text;
begin
 bid:=aesthenda_private.service_context(p_actor);
 if p_revision is null or p_revision<1 or p_deleted is null then raise exception 'INVALID_INPUT';end if;
 target:=case when p_deleted then 'archived' else 'draft' end;
 perform pg_advisory_xact_lock(hashtextextended(bid::text,2));
 select * into prior from public.services where id=p_id for update;
 if not found then raise exception 'SERVICE_NOT_FOUND';end if;
 if prior.catalog_status=target and prior.revision in (p_revision,p_revision+1) then return;end if;
 if prior.revision<>p_revision then raise exception 'STALE_SERVICE';end if;
 update public.services set catalog_status=target,revision=revision+1,updated_at=now() where id=p_id;
 -- Status revisions must not change timing-definition versions.
 insert into public.service_segments(service_id,label,start_offset_minutes,duration_minutes,occupied_by_professional,kind,definition_revision,allowed_overlap_services)
 select service_id,label,start_offset_minutes,duration_minutes,occupied_by_professional,kind,prior.revision+1,allowed_overlap_services from public.service_segments where service_id=p_id and definition_revision=prior.revision;
 insert into public.audit_events(business_id,actor_id,entity_type,entity_id,action,metadata) values(bid,p_actor,'Service',p_id,case when p_deleted then 'deleteService' else 'restoreService' end,jsonb_build_object('recoverable',true,'prior_revision',p_revision));
end $$;

reset role;
revoke create on schema aesthenda_private from aesthenda_services_owner;
do $$ begin execute format('grant aesthenda_services_owner to %I with set false',current_user);end $$;
