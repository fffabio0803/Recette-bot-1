insert into public.recipe_review_targets (slug, enabled)
values ('paleron-boeuf-carottes-sans-vin', true),
('chou-rouge-mijote-pommes', true)
on conflict (slug) do nothing;
