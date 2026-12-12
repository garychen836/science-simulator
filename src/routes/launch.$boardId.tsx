import { createFileRoute, Link, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { encodeBuildSpec } from "@/lib/kit";
import { boardResults, PRESSURE_MAX_KPA } from "@/lib/launchpad";
import { PROJECTS } from "@/lib/projects";

const rocketStart = PROJECTS.find((p) => p.id === "rocket")?.spec;
import { addLaunchEntry, loadLaunchBoard, removeLaunchEntry } from "@/lib/launchpad.functions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const boardQuery = (id: string) =>
  queryOptions({
    queryKey: ["launch-board", id],
    queryFn: async () => {
      const board = await loadLaunchBoard({ data: { id } });
      if (!board) throw notFound();
      return board;
    },
    refetchInterval: 5000,
  });

export const Route = createFileRoute("/launch/$boardId")({
  validateSearch: (s): { k?: string; code?: string } => ({
    ...(typeof s["k"] === "string" ? { k: s["k"] } : {}),
    ...(typeof s["code"] === "string" ? { code: s["code"] } : {}),
  }),
  loader: ({ params, context }) => {
    if (!UUID.test(params.boardId)) throw notFound();
    return context.queryClient.ensureQueryData(boardQuery(params.boardId));
  },
  head: () => ({
    meta: [
      { title: "Class launch board — Science Simulator" },
      { name: "description", content: "Send your rocket design and launch it with the class." },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Class launch board — Science Simulator" },
      { property: "og:description", content: "One shared simulation for every rocket design." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-bold">The class board could not be opened</h1>
      <p className="mt-2 text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => (
    <main className="mx-auto max-w-3xl space-y-3 p-6">
      <h1 className="text-2xl font-bold">This class board link is not valid</h1>
      <Button asChild>
        <Link to="/launch">Create a class board</Link>
      </Button>
    </main>
  ),
  component: BoardPage,
});

const COLORS = [
  "var(--primary)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function BoardPage() {
  const { boardId } = Route.useParams();
  const { k, code: incoming } = Route.useSearch();
  const { data: board } = useSuspenseQuery(boardQuery(boardId));
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ["launch-board", boardId] });
  const [nickname, setNickname] = useState("");
  const [code, setCode] = useState(incoming ?? "");
  const [note, setNote] = useState<string | null>(null);
  const [common, setCommon] = useState(false);
  const [pressure, setPressure] = useState(250);
  const [flown, setFlown] = useState(false);
  const [studentLink, setStudentLink] = useState("");
  useEffect(() => {
    setStudentLink(`${window.location.origin}/launch/${boardId}`);
  }, [boardId]);

  const add = useServerFn(addLaunchEntry);
  const adding = useMutation({
    mutationFn: () => add({ data: { id: boardId, nickname, code } }),
    onSuccess: async (result) => {
      if (!result.ok) return setNote(result.message);
      setNote("Your rocket is on the board.");
      setCode("");
      await refresh();
    },
    onError: () => setNote("Your rocket could not be sent. Check the nickname and code."),
  });
  const remove = useServerFn(removeLaunchEntry);
  const removing = useMutation({
    mutationFn: (entry: string) => remove({ data: { id: boardId, key: k ?? "", entry } }),
    onSuccess: async (result) => {
      if (!result.ok) setNote(result.message);
      await refresh();
    },
  });

  const results = boardResults(board.entries, common ? pressure : undefined);
  const top = Math.max(10, ...results.map((r) => r.peak));
  const ceiling = Math.ceil(top / 10) * 10;

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <p className="font-mono text-xs text-primary">
        Class launch board{k ? " · teacher link" : ""}
      </p>
      <h1 className="mt-1 text-3xl font-bold">{board.title}</h1>
      <p className="mt-1 text-muted-foreground">
        Every rocket flies in the same simulation: same gravity, same air, same 2 L bottle. Only the
        designs differ.
      </p>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="min-w-0 rounded-xl border bg-card p-4" aria-label="Launch field">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Launch field</h2>
            <Button onClick={() => setFlown(!flown)} disabled={results.length === 0}>
              {flown ? "Back to the pad" : `Launch all ${results.length}`}
            </Button>
          </div>
          {results.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No rockets yet. Students add theirs with the form on this page.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <div
                className="relative flex h-80 items-end gap-3 border-b border-l pl-10"
                style={{ minWidth: `${results.length * 4.5 + 3}rem` }}
              >
                {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                  <span
                    key={f}
                    className="absolute left-0 w-full border-t border-dashed text-xs text-muted-foreground"
                    style={{ bottom: `${f * 90}%` }}
                  >
                    {Math.round(f * ceiling)} m
                  </span>
                ))}
                {results.map((r, i) => (
                  <div
                    key={r.id}
                    className="relative flex h-full w-16 shrink-0 flex-col justify-end"
                  >
                    <div
                      className="absolute left-1/2 flex -translate-x-1/2 flex-col items-center transition-[bottom] duration-[2500ms] ease-out motion-reduce:transition-none"
                      style={{ bottom: flown ? `${(r.peak / ceiling) * 90}%` : "0%" }}
                    >
                      <span className="whitespace-nowrap font-mono text-xs">
                        {flown ? `${r.peak.toFixed(1)} m` : ""}
                      </span>
                      <svg viewBox="0 0 20 44" className="h-11 w-5" aria-hidden>
                        <path
                          d="M10 1c5 6 6 12 6 18v14H4V19C4 13 5 7 10 1Z"
                          fill={COLORS[i % COLORS.length]}
                        />
                        <path d="M4 26 0 38h4ZM16 26l4 12h-4Z" fill={COLORS[i % COLORS.length]} />
                        <rect x="7" y="33" width="6" height="5" fill="currentColor" />
                      </svg>
                    </div>
                    <span className="absolute -bottom-6 left-1/2 w-20 -translate-x-1/2 truncate text-center text-xs">
                      {r.nickname}
                    </span>
                  </div>
                ))}
              </div>
              <div className="h-8" />
            </div>
          )}
          <div className="mt-2 rounded-lg border p-3 text-sm">
            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={common}
                onChange={(e) => setCommon(e.target.checked)}
              />
              Pump every rocket to the same pressure
            </label>
            {common && (
              <>
                <Label className="mt-3 block">Common air pressure: {pressure} kPa</Label>
                <Slider
                  className="mt-2"
                  aria-label="Common air pressure"
                  min={100}
                  max={PRESSURE_MAX_KPA}
                  step={25}
                  value={[pressure]}
                  onValueChange={([v]) => setPressure(v ?? pressure)}
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  A fair contest: only the parts and the water fill differ.
                </p>
              </>
            )}
          </div>
          {results.length > 0 && (
            <table className="mt-4 w-full text-left text-sm">
              <caption className="text-left font-medium">
                Results{flown ? "" : " (launch to reveal heights)"}
              </caption>
              <thead>
                <tr className="text-muted-foreground">
                  <th scope="col" className="pr-3">
                    Place
                  </th>
                  <th scope="col" className="pr-3">
                    Nickname
                  </th>
                  <th scope="col" className="pr-3">
                    Design
                  </th>
                  <th scope="col" className="pr-3">
                    Peak height
                  </th>
                  {k && (
                    <th scope="col" className="pr-3">
                      Remove
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.id} className="border-t align-top">
                    <td>{flown ? r.rank : "–"}</td>
                    <td>{r.nickname}</td>
                    <td>
                      {r.parts}
                      <span className="block text-xs text-muted-foreground">
                        {r.pressure} kPa · {r.water}% water
                      </span>
                    </td>
                    <td>{flown ? `${r.peak.toFixed(1)} m at ${r.peakTime.toFixed(1)} s` : "–"}</td>
                    {k && (
                      <td>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove ${r.nickname}`}
                          onClick={() => removing.mutate(r.id)}
                        >
                          Remove
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Virtual vertical flight only: expanding air, water loss, gravity and drag. No wind or
            tumbling. The board refreshes every few seconds.
          </p>
        </section>

        <div className="min-w-0 space-y-5">
          <form
            className="rounded-xl border bg-card p-4"
            aria-label="Send your rocket"
            onSubmit={(e) => {
              e.preventDefault();
              if (nickname.trim() && code.trim()) adding.mutate();
            }}
          >
            <h2 className="text-xl font-semibold">Send your rocket</h2>
            <Label htmlFor="nick" className="mt-3 block">
              Nickname
            </Label>
            <Input
              id="nick"
              className="mt-1"
              maxLength={24}
              placeholder="A team or made-up name, not your real name"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
            <Label htmlFor="code" className="mt-3 block">
              Design code
            </Label>
            <Input
              id="code"
              className="mt-1 font-mono"
              maxLength={40}
              placeholder="R1-BNFO-250-35"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Build your rocket in the workshop, then copy its design code from the test panel.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="submit" disabled={adding.isPending || !nickname.trim() || !code.trim()}>
                {adding.isPending ? "Sending…" : "Add to the board"}
              </Button>
              <Button asChild variant="outline">
                <Link
                  to="/workshop"
                  search={{
                    board: boardId,
                    ...(rocketStart ? { spec: encodeBuildSpec(rocketStart) } : {}),
                  }}
                >
                  Design a rocket
                </Link>
              </Button>
            </div>
            {note && (
              <p className="mt-3 text-sm" role="status">
                {note}
              </p>
            )}
          </form>
          {k && (
            <section className="rounded-xl border bg-card p-4" aria-label="Share with students">
              <h2 className="font-semibold">Share with students</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Give students this link. It can add rockets but cannot remove them. Keep this page’s
                own address private: it is your teacher link.
              </p>
              <Input
                className="mt-2 font-mono text-xs"
                readOnly
                value={studentLink}
                aria-label="Student link"
              />
              <Button
                className="mt-2"
                size="sm"
                variant="outline"
                onClick={() => void navigator.clipboard.writeText(studentLink)}
              >
                Copy student link
              </Button>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
