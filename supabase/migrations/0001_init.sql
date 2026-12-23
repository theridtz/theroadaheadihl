-- Next Stop SG. Published content lives in the content tables. Drafts live only in `imports`,
-- so anonymous visitors can never reach unpublished data.
create table sources (
  id text primary key, url text not null check (url ~ '^https://'), publisher text not null, title text not null,
  publication_date date, page_or_section text, applicable_year int, checked_date date not null, reviewer text, status text not null default 'current' check (status in ('current','archived')));
create table institutions (id text primary key, type text not null check (type in ('JC','Poly','ITE')), name text not null, aliases text[] not null default '{}', source_id text references sources);
create table campuses (
  id text primary key, institution_id text not null references institutions, name text not null, short_name text not null, address text not null,
  lat double precision not null check (lat between 1.15 and 1.48), lng double precision not null check (lng between 103.55 and 104.15),
  nearest_station text, station_codes text, station_distance_m int, region text not null check (region in ('Central','East','North','North-East','West')),
  website text not null check (website ~ '^https://'), tour_url text check (tour_url ~ '^https://'), move_note text, effective_from date, effective_to date, source_id text references sources);
create table programmes (id text primary key, type text not null check (type in ('JC','Poly','ITE')), title text not null, field_ids text[] not null check (cardinality(field_ids) > 0), source_id text references sources);
create table offerings (
  id text primary key, programme_id text not null references programmes, campus_id text not null references campuses, intake int not null, code text not null, duration_years numeric not null,
  common_entry boolean not null default false, modules text[] not null default '{}', activities text[] not null default '{}', tags text[] not null default '{}', planned_intake int check (planned_intake >= 0),
  official_url text check (official_url ~ '^https://'), is_demo boolean not null default false, source_id text references sources, unique (campus_id, intake, code));
create table rules (
  id text primary key, version int not null, intake int not null, qualification text not null, rule_key text not null, spec jsonb not null, source_id text not null references sources, unique (rule_key, intake, version));
create table admission_options (
  id text primary key, exercise text not null, intake int not null, application_code text not null, aggregate_type text not null, rule_id text references rules,
  cluster_or_stream text, source_id text references sources, unique (exercise, intake, application_code));
create table admission_option_offerings (id text primary key, option_id text not null references admission_options on delete cascade, offering_id text not null references offerings on delete cascade, unique (option_id, offering_id));
create table posting_results (
  id text primary key, option_id text not null references admission_options on delete cascade, year int not null, aggregate_type text not null, basis text not null check (basis in ('net','gross')),
  range_best numeric, last_score numeric not null, endpoint_kind text not null default 'last_posted' check (endpoint_kind in ('last_posted','vacancy','reference')),
  comparability_group text not null, published_text text, source_id text not null references sources, is_demo boolean not null default false,
  check (range_best is null or range_best <= last_score), unique (option_id, year));
create table demand (
  id text primary key, option_id text not null references admission_options on delete cascade, year int not null, metric text not null check (metric in ('first_choice','any_choice','growth')), pool text not null,
  numerator int check (numerator >= 0), denominator int check (denominator > 0), official_percentage numeric, suppressed boolean not null default false, source_id text not null references sources, is_demo boolean not null default false,
  check (suppressed or official_percentage is not null or (numerator is not null and denominator is not null)), check (metric = 'growth' or numerator is null or denominator is null or numerator <= denominator), unique (option_id, year, metric, pool));
create table pathway_links (id text primary key, programme_id text not null references programmes on delete cascade, kind text not null check (kind in ('study','work','later')), title text not null, conditions text not null, source_id text not null references sources);
create table stories (
  id text primary key, offering_id text not null references offerings on delete cascade, prompt text not null, body text not null, is_quote boolean not null, programme_label text not null, year int not null,
  consent_status text not null check (consent_status = 'granted'), moderated boolean not null check (moderated), source_note text not null);
create table events (id text primary key, campus_id text not null references campuses on delete cascade, title text not null, starts_on date not null, ends_on date, details text, url text check (url ~ '^https://'), source_id text references sources, check (ends_on is null or ends_on >= starts_on));

create table editors (user_id uuid primary key, role text not null check (role in ('editor','reviewer')));
create table imports (
  id uuid primary key default gen_random_uuid(), kind text not null, rows jsonb not null check (jsonb_typeof(rows) = 'array'), issues jsonb not null default '[]', note text,
  status text not null default 'draft' check (status in ('draft','in_review','published','rejected','rolled_back')),
  created_by uuid not null default auth.uid(), created_at timestamptz not null default now(), reviewed_by uuid, published_at timestamptz, seq bigint, before jsonb);
create sequence publish_seq;

create function is_editor() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from editors where user_id = auth.uid()) $$;
create function is_reviewer() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from editors where user_id = auth.uid() and role = 'reviewer') $$;

create function content_kinds() returns text[] language sql immutable as $$ select array['sources','institutions','campuses','programmes','offerings','rules','admission_options','admission_option_offerings','posting_results','demand','pathway_links','stories','events'] $$;

-- Insert or update one row, touching only the columns given. Returns the row as it was before (null if new).
create function put_row(tbl text, r jsonb) returns jsonb language plpgsql set search_path = public as $$
declare old jsonb; cols text; sets text;
begin
  if not (tbl = any (content_kinds())) then raise exception 'Unknown content type %', tbl; end if;
  if coalesce(r->>'id','') = '' then raise exception 'Every row needs an id'; end if;
  execute format('select to_jsonb(t) from %I t where id = $1', tbl) into old using r->>'id';
  select string_agg(quote_ident(column_name), ','), string_agg(format('%1$I = excluded.%1$I', column_name), ',') into cols, sets
    from information_schema.columns where table_schema = 'public' and table_name = tbl and (coalesce(old,'{}') || r) ? column_name::text;
  execute format('insert into %1$I (%2$s) select %2$s from jsonb_populate_record(null::%1$I, $1) on conflict (id) do update set %3$s', tbl, cols, sets) using coalesce(old,'{}') || r;
  return old;
end $$;

create function publish_import(import_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare i imports; r jsonb; b jsonb := '[]';
begin
  if not is_reviewer() then raise exception 'Only a reviewer can publish'; end if;
  select * into i from imports where id = import_id for update;
  if i.id is null or i.status <> 'in_review' then raise exception 'This import is not waiting for review'; end if;
  if i.created_by = auth.uid() then raise exception 'Someone else must review your import'; end if;
  if exists (select 1 from jsonb_array_elements(i.issues) x where x->>'level' = 'error') then raise exception 'Fix the errors before publishing'; end if;
  if exists (select 1 from jsonb_array_elements(i.rows) x where (x->>'is_demo')::boolean) then raise exception 'Demo records cannot be published'; end if;
  for r in select * from jsonb_array_elements(i.rows) loop b := b || jsonb_build_array(jsonb_build_object('id', r->>'id', 'old', put_row(i.kind, r))); end loop;
  update imports set status = 'published', reviewed_by = auth.uid(), published_at = now(), seq = nextval('publish_seq'), before = b where id = import_id;
end $$;

create function reject_import(import_id uuid, reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_reviewer() then raise exception 'Only a reviewer can reject'; end if;
  update imports set status = 'rejected', reviewed_by = auth.uid(), note = concat_ws(' | ', note, reason) where id = import_id and status = 'in_review';
  if not found then raise exception 'This import is not waiting for review'; end if;
end $$;

create function rollback_import(import_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare i imports; x jsonb;
begin
  if not is_reviewer() then raise exception 'Only a reviewer can roll back'; end if;
  select * into i from imports where id = import_id for update;
  if i.id is null or i.status <> 'published' then raise exception 'Only a published import can be rolled back'; end if;
  if exists (select 1 from imports where kind = i.kind and status = 'published' and seq > i.seq) then raise exception 'Roll back the newer % import first', i.kind; end if;
  for x in select e from jsonb_array_elements(i.before) with ordinality t(e, n) order by n desc loop
    if x->'old' is null or x->'old' = 'null'::jsonb then execute format('delete from %I where id = $1', i.kind) using x->>'id'; else perform put_row(i.kind, x->'old'); end if;
  end loop;
  update imports set status = 'rolled_back' where id = import_id;
end $$;
revoke execute on function put_row(text, jsonb), publish_import(uuid), reject_import(uuid, text), rollback_import(uuid) from public;
grant execute on function publish_import(uuid), reject_import(uuid, text), rollback_import(uuid) to authenticated;

-- Row level security: everyone reads published content, nobody writes it directly.
do $$ declare t text; begin
  foreach t in array content_kinds() loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t); execute format('grant select on %I to anon, authenticated', t);
    execute format('create policy "read published" on %I for select using (%s)', t, case when t in ('offerings','posting_results','demand') then 'not is_demo' else 'true' end);
  end loop; end $$;
alter table editors enable row level security; alter table imports enable row level security;
revoke all on editors, imports from anon, authenticated;
grant select on editors, imports to authenticated; grant insert (kind, rows, issues, note), update (status, note), delete on imports to authenticated;
create policy "see own role" on editors for select to authenticated using (user_id = auth.uid());
create policy "editors read imports" on imports for select to authenticated using (is_editor());
create policy "editors add imports" on imports for insert to authenticated with check (is_editor() and created_by = auth.uid() and status = 'draft');
create policy "authors submit drafts" on imports for update to authenticated using (is_editor() and created_by = auth.uid() and status = 'draft') with check (created_by = auth.uid() and status in ('draft','in_review'));
create policy "authors delete drafts" on imports for delete to authenticated using (created_by = auth.uid() and status = 'draft');
