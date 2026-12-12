ALTER TABLE public.maker_projects ADD COLUMN published boolean NOT NULL DEFAULT false;
ALTER TABLE public.maker_projects ADD COLUMN published_at timestamptz;
CREATE INDEX maker_projects_published_idx ON public.maker_projects (published_at DESC) WHERE published;

CREATE FUNCTION public.publish_maker_project(p_id uuid, p_key_hash text, p_published boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.maker_projects
  SET published = p_published,
      published_at = CASE WHEN p_published THEN COALESCE(published_at, now()) ELSE NULL END
  WHERE id = p_id AND edit_key_hash = p_key_hash;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.list_published_maker_projects()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(jsonb_agg(row ORDER BY ord DESC), '[]'::jsonb) FROM (
    SELECT published_at AS ord, jsonb_build_object(
      'id', id,
      'title', project->>'title',
      'grade', project->>'grade',
      'objective', project->>'objective',
      'summary', project->>'summary',
      'parts', jsonb_array_length(COALESCE(project->'components', '[]'::jsonb))
    ) AS row
    FROM public.maker_projects WHERE published
    ORDER BY published_at DESC LIMIT 24
  ) t
$$;

CREATE FUNCTION public.is_maker_project_published(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT published FROM public.maker_projects WHERE id = p_id), false)
$$;

REVOKE EXECUTE ON FUNCTION public.publish_maker_project(uuid, text, boolean) FROM public;
REVOKE EXECUTE ON FUNCTION public.list_published_maker_projects() FROM public;
REVOKE EXECUTE ON FUNCTION public.is_maker_project_published(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.publish_maker_project(uuid, text, boolean) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_published_maker_projects() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_maker_project_published(uuid) TO anon, authenticated, service_role;