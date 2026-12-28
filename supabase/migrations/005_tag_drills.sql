alter table public.cat_papers
  add column if not exists reserve_for_mocks boolean not null default false;

create or replace function private.reserve_named_cat_mocks()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.source = 'PYQ' and (
    (new.year = 2026 and new.slot in (1, 3)) or
    (new.year = 2025 and new.slot in (1, 2, 3)) or
    (new.year = 2024 and new.slot = 3)
  ) then
    new.reserve_for_mocks := true;
  end if;
  return new;
end;
$$;

drop trigger if exists cat_papers_reserved_import on public.cat_papers;
create trigger cat_papers_reserved_import
before insert on public.cat_papers
for each row execute function private.reserve_named_cat_mocks();

update public.cat_papers
set reserve_for_mocks = true
where source = 'PYQ' and (
  (year = 2026 and slot in (1, 3)) or
  (year = 2025 and slot in (1, 2, 3)) or
  (year = 2024 and slot = 3)
);

alter table public.cat_attempts drop constraint if exists cat_attempts_mode_check;
alter table public.cat_attempts add constraint cat_attempts_mode_check
  check (mode in ('full_mock', 'sectional', 'topic_speed', 'dilr_set', 'rc', 'tag_drill'));

notify pgrst, 'reload schema';
