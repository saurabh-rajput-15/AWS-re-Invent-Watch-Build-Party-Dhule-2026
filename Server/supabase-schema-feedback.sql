-- ==============================================================================
-- AWS re:Invent Watch & Build Party Dhule 2026
-- Event Feedback & Certificate Issuance Schema
-- ==============================================================================

create table if not exists public.event_feedback (
  id bigint generated always as identity primary key,
  registration_id text not null references public.registrations(id) on delete cascade,
  certificate_id text not null,
  full_name text not null,
  email text not null,
  builder_id text not null,
  college text not null,
  overall_rating smallint not null check (overall_rating between 1 and 5),
  session_rating smallint not null check (session_rating between 1 and 5),
  organization_rating smallint not null check (organization_rating between 1 and 5),
  favorite_part text not null,
  key_takeaway text,
  improvements text,
  testimonial text,
  would_recommend boolean not null default true,
  interested_future_events boolean not null default true,
  certificate_issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint uq_event_feedback_registration_id unique (registration_id),
  constraint uq_event_feedback_certificate_id unique (certificate_id)
);

create index if not exists idx_event_feedback_created_at
  on public.event_feedback (created_at desc);

alter table public.event_feedback enable row level security;

revoke all on table public.event_feedback from public, anon, authenticated;
grant select, insert, update, delete on table public.event_feedback to service_role;
grant usage, select on sequence public.event_feedback_id_seq to service_role;

drop policy if exists "Allow service role full access to event_feedback" on public.event_feedback;
create policy "Allow service role full access to event_feedback"
  on public.event_feedback
  for all
  to service_role
  using (true)
  with check (true);
