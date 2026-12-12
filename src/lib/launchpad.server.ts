import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { boardSchema, readDesignCode, type Board } from "./launchpad";

function database() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    // Opaque sb_ keys aren't JWTs; send only apikey, not the default Authorization bearer.
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

async function hashKey(key: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export type CreateBoardResult =
  { ok: true; id: string; key: string } | { ok: false; message: string };
export type BoardActionResult = { ok: true } | { ok: false; message: string };

export async function createBoard(title: string): Promise<CreateBoardResult> {
  const key = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
  const { data, error } = await database().rpc("create_launch_board", {
    p_title: title,
    p_key_hash: await hashKey(key),
  });
  if (error || !data) {
    console.error("Creating launch board failed:", error?.message);
    return { ok: false, message: "The class board could not be created. Try again." };
  }
  return { ok: true, id: data, key };
}

export async function loadBoard(id: string): Promise<Board | null> {
  const { data, error } = await database().rpc("get_launch_board", { p_id: id });
  if (error) {
    console.error("Loading launch board failed:", error.message);
    throw new Error("The class board could not be loaded.");
  }
  const parsed = boardSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function addEntry(
  id: string,
  nickname: string,
  code: string,
): Promise<BoardActionResult> {
  const clean = code.trim().toUpperCase();
  if (!readDesignCode(clean))
    return {
      ok: false,
      message: "That design code is not a complete rocket. Copy it again from your rocket page.",
    };
  const { data, error } = await database().rpc("add_launch_entry", {
    p_board: id,
    p_nickname: nickname,
    p_code: clean,
  });
  if (error) {
    console.error("Adding launch entry failed:", error.message);
    return { ok: false, message: "Your rocket could not be sent. Try again." };
  }
  return data === "ok"
    ? { ok: true }
    : {
        ok: false,
        message:
          data === "full"
            ? "This board is full (40 rockets)."
            : data === "missing"
              ? "This class board no longer exists."
              : "Check the nickname and design code, then try again.",
      };
}

export async function removeEntry(
  id: string,
  key: string,
  entry: string,
): Promise<BoardActionResult> {
  const { data, error } = await database().rpc("remove_launch_entry", {
    p_board: id,
    p_key_hash: await hashKey(key),
    p_entry: entry,
  });
  if (error) console.error("Removing launch entry failed:", error.message);
  return data
    ? { ok: true }
    : { ok: false, message: "Only the teacher's link can remove a rocket." };
}
