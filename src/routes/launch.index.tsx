import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createLaunchBoard } from "@/lib/launchpad.functions";

export const Route = createFileRoute("/launch/")({
  head: () => ({
    meta: [
      { title: "Class launch board — Science Simulator" },
      {
        name: "description",
        content:
          "Collect every student's rocket design and launch them together in one shared simulation.",
      },
      { property: "og:title", content: "Class launch board — Science Simulator" },
      {
        property: "og:description",
        content: "Students send their rocket designs; the class launches them side by side.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewBoard,
});

function NewBoard() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = useServerFn(createLaunchBoard);
  const creating = useMutation({
    mutationFn: () => create({ data: { title } }),
    onSuccess: (result) => {
      if (!result.ok) return setError(result.message);
      void navigate({
        to: "/launch/$boardId",
        params: { boardId: result.id },
        search: { k: result.key },
      });
    },
    onError: () => setError("The class board could not be created. Try again."),
  });
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">Class launch board</h1>
      <p className="mt-2 text-muted-foreground">
        Every student designs a rocket their own way, then sends it here. You launch them all in the
        same simulation and compare peak heights.
      </p>
      <form
        className="mt-6 rounded-xl border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) creating.mutate();
        }}
      >
        <Label htmlFor="board-title">Name this launch</Label>
        <Input
          id="board-title"
          className="mt-2"
          maxLength={80}
          placeholder="For example: Period 3 water rockets"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Button className="mt-4" type="submit" disabled={!title.trim() || creating.isPending}>
          {creating.isPending ? "Creating…" : "Create the board"}
        </Button>
        {error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          No accounts. The board stores only nicknames and rocket designs. Keep the page that opens
          next: its address is your teacher link.
        </p>
      </form>
    </main>
  );
}
