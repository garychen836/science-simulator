CREATE TABLE public.maker_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edit_key_hash text NOT NULL,
  project jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.maker_projects TO service_role;
ALTER TABLE public.maker_projects ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.get_maker_project(p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT project FROM public.maker_projects WHERE id = p_id
$$;

CREATE FUNCTION public.create_maker_project(p_key_hash text, p_project jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_id uuid;
BEGIN
  IF length(p_key_hash) <> 64 OR jsonb_typeof(p_project) <> 'object'
     OR length(p_project::text) > 60000 THEN
    RAISE EXCEPTION 'invalid project';
  END IF;
  INSERT INTO public.maker_projects (edit_key_hash, project)
  VALUES (p_key_hash, p_project) RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE FUNCTION public.update_maker_project(p_id uuid, p_key_hash text, p_project jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF jsonb_typeof(p_project) <> 'object' OR length(p_project::text) > 60000 THEN
    RAISE EXCEPTION 'invalid project';
  END IF;
  UPDATE public.maker_projects SET project = p_project, updated_at = now()
  WHERE id = p_id AND edit_key_hash = p_key_hash;
  RETURN FOUND;
END $$;

REVOKE EXECUTE ON FUNCTION public.get_maker_project(uuid) FROM public;
REVOKE EXECUTE ON FUNCTION public.create_maker_project(text, jsonb) FROM public;
REVOKE EXECUTE ON FUNCTION public.update_maker_project(uuid, text, jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.get_maker_project(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_maker_project(text, jsonb) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_maker_project(uuid, text, jsonb) TO anon, authenticated, service_role;