import { useState, useRef } from "react";
import {
  ArrowUp,
  ChevronRight,
  Columns2,
  FileText,
  Heading1,
  Heading2,
  Inbox,
  List,
  Plus,
  Search,
  Trash2,
  X,
  SquareCheck,
  Box,
  Layers3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  StatusBadge,
  stages,
  type Stage,
} from "@/components/common/status-badge";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { Picker, type Go } from "./Library";
import { patterns, type Project } from "./model";
import registry from "../../components/registry.json";
export function Create({
  close,
  add,
  back,
}: {
  close: () => void;
  add: (p: Project) => void;
  back: HTMLElement | null;
}) {
  const [name, n] = useState(""),
    [note, change] = useState(""),
    [stage, s] = useState("Planned"),
    [error, err] = useState(false);
  return (
    <Dialog open onOpenChange={(v) => !v && close()}>
      <DialogContent
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          (back?.isConnected
            ? back
            : document.querySelector<HTMLElement>("main")
          )?.focus();
        }}
      >
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) {
              err(true);
              document.getElementById("new-name")?.focus();
              return;
            }
            add({
              id: Date.now(),
              name: name.trim(),
              note,
              team: "Design",
              stage: stage as Stage,
              progress: stage === "Completed" ? 100 : 0,
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>
              Changes last until you reload this demo.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="new-name">Project name</Label>
          <Input
            id="new-name"
            aria-required="true"
            aria-invalid={error}
            aria-describedby={error ? "invalid" : undefined}
            value={name}
            onChange={(e) => {
              n(e.target.value);
              err(false);
            }}
            placeholder="Give your project a name"
            maxLength={90}
          />
          {error && (
            <div id="invalid" role="alert" className="text-destructive">
              Enter a project name.
            </div>
          )}
          <Label htmlFor="notes">Description</Label>
          <Textarea
            id="notes"
            value={note}
            onChange={(e) => change(e.target.value)}
            placeholder="What are you working on?"
          />
          <div className="row">
            <span>Status</span>
            <Picker label="Status" value={stage} options={stages} change={s} />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit">Create project</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function Projects({
  projects,
  open,
  create,
  compact,
}: {
  projects: Project[];
  open: (p: Project) => void;
  create: (e?: React.MouseEvent<HTMLElement>) => void;
  compact: boolean;
}) {
  const [stage, set] = useState("All statuses"),
    [q, query] = useState("");
  const filtered = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (stage === "All statuses" || p.stage === stage),
  );
  return (
    <div className="wide">
      <PageHeader
        title="Projects"
        action={
          <Button onClick={create}>
            <Plus />
            New project
          </Button>
        }
      />
      <div className="row my-5">
        <Input
          className="max-w-56"
          type="search"
          placeholder="Search projects…"
          aria-label="Search projects"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <Picker
          label="Filter status"
          options={["All statuses", ...stages]}
          value={stage}
          change={set}
        />
      </div>
      {filtered.length ? (
        <Table aria-label="Projects" className={compact ? "compact" : ""}>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="extra">Team</TableHead>
              <TableHead className="extra">Progress</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <button className="projectLink" onClick={() => open(p)}>
                    <Box />
                    {p.name}
                  </button>
                </TableCell>
                <TableCell>
                  <StatusBadge stage={p.stage} />
                </TableCell>
                <TableCell className="extra">{p.team}</TableCell>
                <TableCell className="extra">
                  <div className="row">
                    <progress
                      value={p.progress}
                      max="100"
                      aria-label={p.name}
                    />
                    {p.progress}%
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState
          title={projects.length ? "No matching projects" : "No projects yet"}
          hint={
            projects.length
              ? "Try another name or status."
              : "Create a project to get started."
          }
          action={projects.length ? "Clear filters" : "New project"}
          onAction={() => {
            if (!projects.length) create();
            set("All statuses");
            query("");
          }}
        />
      )}
    </div>
  );
}
export function Detail({
  item,
  update,
  remove,
}: {
  item: Project;
  update: (p: Project) => void;
  remove: () => void;
}) {
  const [draft, write] = useState(item.note),
    [stage, set] = useState<string>(item.stage),
    [saved, done] = useState(false);
  return (
    <div className="detail">
      <div>
        <PageHeader title={item.name} />
        <Label htmlFor="detail-note">Description</Label>
        <Textarea
          id="detail-note"
          className="my-3 min-h-28"
          value={draft}
          onChange={(e) => {
            write(e.target.value);
            done(false);
          }}
        />
        <div className="row">
          <Button
            disabled={draft === item.note && stage === item.stage}
            onClick={() => {
              update({
                ...item,
                note: draft,
                stage: stage as Stage,
                progress:
                  stage === "Completed"
                    ? 100
                    : stage === "Planned" || item.stage === "Completed"
                      ? 0
                      : item.progress,
              });
              done(true);
            }}
          >
            Save changes
          </Button>
          <span role="status">{saved ? "Saved for this session" : ""}</span>
        </div>
        <Separator className="my-7" />
        <h2>Activity</h2>
        <p>Project added to the workspace.</p>
        {saved && <p>Project updated just now.</p>}
      </div>
      <aside>
        <h2>Properties</h2>
        <p>Status</p>
        <Picker
          label="Project status"
          value={stage}
          change={(t) => {
            set(t);
            done(false);
          }}
          options={stages}
        />
        <p>Team</p>
        <strong>{item.team}</strong>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" className="text-destructive mt-8">
              <Trash2 />
              Delete project
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete “{item.name}”?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes the project and its notes from this session. You
                cannot undo this action.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={remove}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </aside>
    </div>
  );
}
export function Document({
  value,
  change,
}: {
  value: string;
  change: (s: string) => void;
}) {
  const [choice, pick] = useState(0),
    [pos, at] = useState(-1),
    ref = useRef<HTMLTextAreaElement>(null);
  const formats = [
    ["Heading 1", "# "],
    ["Heading 2", "## "],
    ["Bulleted list", "- "],
    ["Checklist", "- [ ] "],
  ];
  function insert(i: number) {
    const prefix = formats[i][1];
    change(value.slice(0, pos) + prefix + value.slice(pos + 1));
    at(-1);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(pos + prefix.length, pos + prefix.length);
    });
  }
  return (
    <div className="reading">
      <PageHeader
        title="Project brief"
        description="Plain text · Type / at the start of a line to insert Markdown."
      />
      <Textarea
        ref={ref}
        className="editor"
        aria-label="Document text"
        value={value}
        placeholder="Start writing…"
        onClick={() => at(-1)}
        onBlur={() => at(-1)}
        onChange={(e) => {
          let v = e.target.value,
            k = e.target.selectionStart;
          change(v);
          at(/(^|\n)\/$/.test(v.slice(0, k)) ? k - 1 : -1);
          pick(0);
        }}
        onKeyDown={(e) => {
          if (pos < 0 || e.nativeEvent.isComposing) return;
          if (["ArrowDown", "ArrowUp", "Escape", "Enter"].includes(e.key)) {
            e.preventDefault();
            if (e.key === "Enter") insert(choice);
            else if (e.key === "Escape") at(-1);
            else pick((choice + (e.key === "ArrowDown" ? 1 : 3)) % 4);
          } else at(-1);
        }}
      />
      {pos >= 0 && (
        <div className="slash" role="listbox" aria-label="Insert format">
          {formats.map(([t, code], i) => {
            const Icon = [Heading1, Heading2, List, SquareCheck][i];
            return (
              <button
                role="option"
                aria-selected={choice === i}
                key={t}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert(i)}
              >
                <Icon />
                {t}
                <code>{code}</code>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
export function Workbench({
  item,
  open,
}: {
  item?: Project;
  open: () => void;
}) {
  const [split, toggle] = useState(true),
    [text, set] = useState(""),
    [notes, append] = useState<string[]>([]);
  return (
    <div className={"bench " + (split ? "split" : "")}>
      <div className="notebook">
        <div className="row justify-between">
          <h2>Session notes</h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle reference"
            aria-pressed={split}
            onClick={() => toggle(!split)}
          >
            <Columns2 />
          </Button>
        </div>
        <div className="log">
          {notes.length ? (
            notes.map((t, i) => <p key={i}>{t}</p>)
          ) : (
            <div className="empty">
              <Layers3 />
              <h2>Capture an idea</h2>
              <p>Notes stay here until you leave this page.</p>
            </div>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) {
              append([...notes, text]);
              set("");
            }
          }}
        >
          <Textarea
            aria-label="Session note"
            value={text}
            onChange={(e) => set(e.target.value)}
            placeholder="Write a note…"
          />
          <Button
            type="submit"
            size="icon"
            aria-label="Add note"
            disabled={!text.trim()}
          >
            <ArrowUp />
          </Button>
        </form>
      </div>
      {split && (
        <article>
          <div className="row justify-between">
            <h2>Reference</h2>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close reference"
              onClick={() => toggle(false)}
            >
              <X />
            </Button>
          </div>
          <PageHeader title={item?.name || "No project selected"} />
          {item && (
            <>
              <StatusBadge stage={item.stage} />
              <p>{item.note || "No description yet."}</p>
            </>
          )}
          <Button variant="outline" onClick={open}>
            Open projects
            <ChevronRight />
          </Button>
        </article>
      )}
    </div>
  );
}
const messages = [
  [
    "Welcome to the workspace",
    "Start with a page pattern, then try the controls in the component library. All edits are local to this preview.",
    "Patterns",
  ],
  [
    "A new component library",
    "Explore button states, form elements and recovery actions.",
    "Components",
  ],
  [
    "Choose a theme",
    "Compare light and dark colors on the same page.",
    "Foundations",
  ],
] as const;
export function Mail({ go }: { go: Go }) {
  const [active, set] = useState(0);
  return (
    <div className="mail">
      <div>
        {messages.map(([t, d], i) => (
          <button key={t} aria-pressed={i === active} onClick={() => set(i)}>
            <Inbox />
            <span>
              {t}
              <small>{d}</small>
            </span>
          </button>
        ))}
      </div>
      <article>
        <Inbox size={30} />
        <PageHeader title={messages[active][0]} />
        <p>{messages[active][1]}</p>
        <Button variant="outline" onClick={() => go(messages[active][2])}>
          Open {messages[active][2]}
          <ChevronRight />
        </Button>
      </article>
    </div>
  );
}
export function GlobalSearch({
  go,
  projects,
  open,
}: {
  go: Go;
  projects: Project[];
  open: (p: Project) => void;
}) {
  const [q, set] = useState(""),
    [kind, filter] = useState("All");
  const rows = [
    ...projects.map((p) => ({
      label: p.name,
      kind: "Projects",
      act: () => open(p),
    })),
    ...patterns.map((p) => ({
      label: p.title,
      kind: "Pages",
      act: () => go(p.page),
    })),
    ...registry.components.map((c) => ({
      label: c.name,
      kind: "Components",
      act: () => {
        go("Components");
        requestAnimationFrame(() =>
          document.getElementById(c.id)?.scrollIntoView({ block: "center" }),
        );
      },
    })),
  ].filter(
    (x) =>
      (kind === "All" || kind === x.kind) &&
      (x.kind + " " + x.label).toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <div className="searchPage">
      <div className="row">
        <Search />
        <Input
          autoFocus
          type="search"
          aria-label="Search workspace"
          placeholder="Search projects, pages and components…"
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) rows[0]?.act();
          }}
        />
      </div>
      <div className="chips">
        {["All", "Projects", "Pages", "Components"].map((k) => (
          <Button
            variant="outline"
            key={k}
            aria-pressed={kind === k}
            onClick={() => filter(k)}
          >
            {k}
          </Button>
        ))}
      </div>
      {rows.map((r) => (
        <button key={r.kind + r.label} className="result" onClick={r.act}>
          <small>{r.kind}</small>
          <FileText />
          {r.label}
          <ChevronRight />
        </button>
      ))}
      {!rows.length && (
        <EmptyState
          title="No results"
          hint="Try another term or search all types."
          action="Reset search"
          onAction={() => {
            filter("All");
            set("");
          }}
        />
      )}
    </div>
  );
}
