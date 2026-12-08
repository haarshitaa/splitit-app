-- PostgreSQL's regex engine limits repetition counts to 255.
-- Keep each VPA side within a practical bound (total <= 129 characters).

alter table public.payment_details
  drop constraint payment_details_upi_format;

alter table public.payment_details
  add constraint payment_details_upi_format check (
    upi_id is null
    or upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z]{2,64}$'
  );
