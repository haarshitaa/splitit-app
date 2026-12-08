-- Reference rows required in every environment (including production).
-- Kept idempotent because seeds are not run by `supabase db push`.

insert into public.currencies (code, minor_units, symbol)
values ('INR', 2, '₹')
on conflict (code) do nothing;

insert into public.expense_categories (key, name, icon, is_system, sort_order)
values
  ('food', 'Food', 'utensils', true, 10),
  ('rent', 'Rent', 'home', true, 20),
  ('utilities', 'Utilities', 'zap', true, 30),
  ('transport', 'Transport', 'car', true, 40),
  ('travel', 'Travel', 'plane', true, 50),
  ('entertainment', 'Entertainment', 'film', true, 60),
  ('shopping', 'Shopping', 'shopping-bag', true, 70),
  ('health', 'Health', 'heart-pulse', true, 80),
  ('gift', 'Gift', 'gift', true, 90),
  ('other', 'Other', 'receipt', true, 100)
on conflict (key) do update
  set name = excluded.name,
      icon = excluded.icon,
      sort_order = excluded.sort_order;
