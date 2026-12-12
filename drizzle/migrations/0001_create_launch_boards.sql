CREATE TABLE public.launch_boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  key_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.launch_boards TO service_role;
ALTER TABLE public.launch_boards ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.launch_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES public.launch_boards(id) ON DELETE CASCADE,
  nickname text NOT NULL,
  code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX launch_entries_board_id_idx ON public.launch_entries (board_id, created_at);
GRANT ALL ON public.launch_entries TO service_role;
ALTER TABLE public.launch_entries ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.create_launch_board(p_title text, p_key_hash text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_id uuid;
BEGIN
  IF length(p_key_hash) <> 64 OR length(btrim(p_title)) < 1 OR length(p_title) > 80 THEN
    RAISE EXCEPTION 'invalid board';
  END IF;
  INSERT INTO public.launch_boards (title, key_hash) VALUES (btrim(p_title), p_key_hash)
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE FUNCTION public.get_launch_board(p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'title', b.title,
    'entries', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', e.id, 'nickname', e.nickname, 'code', e.code)
                       ORDER BY e.created_at)
      FROM public.launch_entries e WHERE e.board_id = b.id), '[]'::jsonb))
  FROM public.launch_boards b WHERE b.id = p_id
$$;

CREATE FUNCTION public.add_launch_entry(p_board uuid, p_nickname text, p_code text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF length(btrim(p_nickname)) < 1 OR length(p_nickname) > 24
     OR p_code !~ '^R1-[BNFOP]{1,5}-[0-9]{1,3}-[0-9]{1,3}$' THEN
    RETURN 'invalid';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.launch_boards WHERE id = p_board) THEN
    RETURN 'missing';
  END IF;
  IF (SELECT count(*) FROM public.launch_entries WHERE board_id = p_board) >= 40 THEN
    RETURN 'full';
  END IF;
  INSERT INTO public.launch_entries (board_id, nickname, code)
  VALUES (p_board, btrim(p_nickname), p_code);
  RETURN 'ok';
END $$;

CREATE FUNCTION public.remove_launch_entry(p_board uuid, p_key_hash text, p_entry uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.launch_entries e
  USING public.launch_boards b
  WHERE e.id = p_entry AND e.board_id = p_board AND b.id = p_board AND b.key_hash = p_key_hash;
  RETURN FOUND;
END $$;

REVOKE EXECUTE ON FUNCTION public.create_launch_board(text, text) FROM public;
REVOKE EXECUTE ON FUNCTION public.get_launch_board(uuid) FROM public;
REVOKE EXECUTE ON FUNCTION public.add_launch_entry(uuid, text, text) FROM public;
REVOKE EXECUTE ON FUNCTION public.remove_launch_entry(uuid, text, uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.create_launch_board(text, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_launch_board(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.add_launch_entry(uuid, text, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_launch_entry(uuid, text, uuid) TO anon, authenticated, service_role;