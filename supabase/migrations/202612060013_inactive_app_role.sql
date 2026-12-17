-- System-only role used to deny existing JWTs immediately after account deactivation.
-- Keep this enum addition in its own migration so the following migration can use it.
alter type public.app_role add value if not exists 'inactive';
