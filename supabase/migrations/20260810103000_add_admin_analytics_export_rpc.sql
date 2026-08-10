-- ADMIN ANALYTICS EXPORT RPC
-- Separate from the browsed event table so the dashboard can stay light while CSV exports pull a fuller window.

CREATE OR REPLACE FUNCTION public.admin_export_analytics_events(
  p_limit integer DEFAULT 10000,
  p_category text DEFAULT NULL,
  p_search text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  event_name text,
  event_category text,
  username text,
  user_id uuid,
  session_id text,
  attempt_id text,
  tmdb_id text,
  media_type text,
  season integer,
  episode integer,
  provider_id text,
  page_path text,
  client_context jsonb,
  payload jsonb,
  occurred_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  safe_limit integer := LEAST(GREATEST(COALESCE(p_limit, 10000), 1), 10000);
  safe_search text := NULLIF(trim(COALESCE(p_search, '')), '');
BEGIN
  IF NOT public.is_admin_user(auth.uid()) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  RETURN QUERY
  SELECT
    ae.id,
    ae.event_name::text,
    ae.event_category::text,
    p.username::text,
    ae.user_id,
    ae.session_id::text,
    ae.attempt_id::text,
    ae.tmdb_id::text,
    ae.media_type::text,
    ae.season,
    ae.episode,
    ae.provider_id::text,
    ae.page_path::text,
    ae.client_context,
    ae.payload,
    ae.occurred_at
  FROM public.analytics_events ae
  LEFT JOIN public.profiles p ON p.id = ae.user_id
  WHERE (p_category IS NULL OR ae.event_category = p_category)
    AND (
      safe_search IS NULL
      OR ae.event_name ILIKE '%' || safe_search || '%'
      OR ae.event_category ILIKE '%' || safe_search || '%'
      OR ae.provider_id ILIKE '%' || safe_search || '%'
      OR ae.tmdb_id ILIKE '%' || safe_search || '%'
      OR p.username ILIKE '%' || safe_search || '%'
      OR ae.payload::text ILIKE '%' || safe_search || '%'
      OR ae.client_context::text ILIKE '%' || safe_search || '%'
    )
  ORDER BY ae.occurred_at DESC
  LIMIT safe_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_export_analytics_events(integer, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_export_analytics_events(integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_export_analytics_events(integer, text, text) TO service_role;
