-- Helper functions are only needed by signed-in staff (inside RLS policies).
revoke execute on function public.is_staff(), public.is_admin(), public.my_staff_id() from public, anon;
grant execute on function public.is_staff(), public.is_admin(), public.my_staff_id() to authenticated;
