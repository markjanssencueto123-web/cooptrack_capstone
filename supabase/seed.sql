-- Safe baseline content only; no fabricated member, financial, or login records.
insert into public.announcements (title, body, published, published_at)
select
  'Annual financial report & patronage refund briefing',
  'All Regular and Contributing Farmer Members are invited to the NProFaCo Covered Court in Barcenaga on December 12, 2026 at 8:00 AM for the annual financial report and patronage refund briefing.',
  true,
  '2026-12-03 08:00:00+08'
where not exists (
  select 1 from public.announcements
  where title = 'Annual financial report & patronage refund briefing'
);
