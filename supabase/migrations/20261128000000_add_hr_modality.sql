-- Adds the fingertip heart-rate check ('hr') to the results modality list, plus its rate column.
-- Summaries only, never media. The first migration is left untouched.

alter table public.results drop constraint if exists results_modality_check;
alter table public.results
  add constraint results_modality_check
  check (modality in ('skin', 'audio', 'resp', 'hr', 'fusion'));

alter table public.results
  add column if not exists heart_bpm real
  check (heart_bpm is null or (heart_bpm >= 20 and heart_bpm <= 250));
