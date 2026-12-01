insert into public.recipe_review_targets (slug, enabled)
values ('riz-cremeux-champignons', true),
('sables-orange-chocolat-noir', true)
on conflict (slug) do nothing;
