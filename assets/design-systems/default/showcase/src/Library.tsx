import { useState, useLayoutEffect } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { StatusBadge, stages } from "@/components/common/status-badge";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { patterns, icons, type Page } from "./model";
import { Diagram } from "./diagrams";
import registry from "../../components/registry.json";
export type Go = (p: Page) => void;
export function Picker({
  label,
  options,
  value,
  change,
}: {
  label: string;
  options: readonly string[];
  value: string;
  change: (s: string) => void;
}) {
  return (
    <Select value={value} onValueChange={change}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((t) => (
          <SelectItem key={t} value={t}>
            {t}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function Gallery({
  go,
  create,
}: {
  go: Go;
  create: (e?: React.MouseEvent<HTMLElement>) => void;
}) {
  const [group, setGroup] = useState("All"),
    [q, setQ] = useState(""),
    [layout, setLayout] = useState("Grid");
  const result = patterns.filter(
    (p) =>
      (group === "All" || p.group === group) &&
      (p.title + " " + p.copy).toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <Tabs defaultValue="pages" className="gap-0">
      <div className="tools">
        <TabsList aria-label="Pattern type">
          <TabsTrigger value="pages">Pages</TabsTrigger>
          <TabsTrigger value="actions">Interactions</TabsTrigger>
        </TabsList>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              className="ml-auto"
              variant="outline"
              size="icon-sm"
              aria-label="Layout"
            >
              <SlidersHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup value={layout} onValueChange={setLayout}>
              {["Grid", "List"].map((t) => (
                <DropdownMenuRadioItem key={t} value={t}>
                  {t}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <TabsContent value="pages" className="reading gallery">
        <PageHeader
          title="Page patterns"
          description="Explore six working layouts built with the default theme."
        />
        <div className="filters">
          <div className="chips">
            {["All", "Data", "Content", "Workspace"].map((t) => (
              <Button
                key={t}
                variant="ghost"
                aria-pressed={group === t}
                onClick={() => setGroup(t)}
              >
                {t}
              </Button>
            ))}
          </div>
          <div className="find">
            <Search />
            <Input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Find a pattern…"
              aria-label="Find a pattern"
            />
          </div>
        </div>
        <div className={"galleryGrid " + layout}>
          {result.map((p) => {
            const Icon = icons[p.page];
            return (
              <button
                className="pattern"
                key={p.page}
                onClick={() => go(p.page)}
                style={
                  { "--tone": "var(--" + p.tone + ")" } as React.CSSProperties
                }
              >
                <span className="mini">
                  <Diagram index={patterns.indexOf(p)} />
                </span>
                <span className="copy">
                  <Icon />
                  <strong>{p.title}</strong>
                  <span>{p.copy}</span>
                </span>
                <ArrowUpRight className="arrow" />
              </button>
            );
          })}
        </div>
        {!result.length && (
          <EmptyState
            title="No matching patterns"
            hint="Try a shorter name or another category."
            action="Clear filters"
            onAction={() => {
              setGroup("All");
              setQ("");
            }}
          />
        )}
      </TabsContent>
      <TabsContent value="actions" className="reading">
        <PageHeader
          title="Interaction patterns"
          description="Open an example to try its controls."
        />
        <div className={"scenarios " + layout}>
          {[
            ["Quick create", "Validate a name and add a project."],
            [
              "Find and filter",
              "Search across the workspace with ⌘ K or Ctrl K.",
            ],
            ["Insert a block", "Type / on a new line to choose a format."],
            ["Confirm deletion", "Open a project, then choose Delete."],
            ["Change appearance", "Switch themes or use compact rows."],
            [
              "Recover from errors",
              "Select Error and retry in the state preview.",
            ],
          ].map(([t, d], i) => (
            <button
              className="line"
              key={t}
              onClick={(e) =>
                i === 0
                  ? create(e)
                  : go(
                      (
                        [
                          "Projects",
                          "Search",
                          "Document",
                          "Detail",
                          "Settings",
                          "Components",
                        ] as Page[]
                      )[i],
                    )
              }
            >
              <span>
                <strong>{t}</strong>
                <small>{d}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
      </TabsContent>
    </Tabs>
  );
}
export function Foundations({ dark }: { dark: boolean }) {
  const keys = [
    "background",
    "surface",
    "rail",
    "accent",
    "border",
    "input",
    "muted-foreground",
    "foreground",
    "primary",
    "success",
    "warning",
    "destructive",
  ];
  const [colors, setColors] = useState<string[]>([]),
    [copied, setCopied] = useState("");
  useLayoutEffect(() => {
    setColors(
      keys.map((k) =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--" + k)
          .trim(),
      ),
    );
  }, [dark]);
  return (
    <div className="reading">
      <PageHeader
        title="Foundations"
        description="Semantic colors, typography and spacing in the active theme."
      />
      <section>
        <h2>Color</h2>
        <p>Choose a swatch to copy its CSS variable.</p>
        <div className="swatches">
          {keys.map((k, i) => (
            <button
              key={k}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText("var(--" + k + ")");
                  setCopied(k);
                } catch {
                  setCopied("!" + k);
                }
              }}
            >
              <span style={{ background: "var(--" + k + ")" }} />
              <strong>{k}</strong>
              <code>
                {copied === k
                  ? "Copied"
                  : copied === "!" + k
                    ? "var(--" + k + ")"
                    : colors[i]}
              </code>
            </button>
          ))}
        </div>
      </section>
      <Separator />
      <section>
        <h2>Typography</h2>
        {["title", "heading", "label", "body", "caption"].map((t) => (
          <div key={t} className="typeLine">
            <span
              style={{
                fontSize: "var(--text-" + t + ")",
                fontWeight: ["title", "heading"].includes(t) ? 600 : 400,
              }}
            >
              Design systems 设计系统
            </span>
            <code>--text-{t}</code>
          </div>
        ))}
      </section>
      <Separator />
      <section>
        <h2>Spacing</h2>
        {["micro", "inline", "item", "group", "section", "page", "stack"].map(
          (k) => (
            <div className="spaceLine" key={k}>
              <code>--space-{k}</code>
              <span style={{ width: "var(--space-" + k + ")" }} />
            </div>
          ),
        )}
      </section>
    </div>
  );
}
export function Components({
  go,
  create,
}: {
  go: Go;
  create: (e?: React.MouseEvent<HTMLElement>) => void;
}) {
  const [mode, set] = useState("Ready"),
    [v, setV] = useState(""),
    [check, toggle] = useState(true);
  return (
    <div className="reading">
      <PageHeader
        title="Components"
        description="16 shadcn/ui primitives and 3 shared components."
      />
      <section>
        <h2>Actions</h2>
        <div className="row">
          <Button onClick={create}>
            <Plus />
            New project
          </Button>
          <Button variant="outline" onClick={() => go("Projects")}>
            View projects
          </Button>
          <Button variant="ghost" onClick={() => setV("")}>
            Clear input
          </Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>
      <Separator />
      <section>
        <h2>Form controls</h2>
        <div className="row">
          <Label htmlFor="sample">Name</Label>
          <Input
            id="sample"
            className="max-w-52"
            placeholder="Type a name…"
            value={v}
            onChange={(e) => setV(e.target.value)}
          />
          <Checkbox
            id="check"
            checked={check}
            onCheckedChange={(b) => toggle(!!b)}
          />
          <Label htmlFor="check">Include notes</Label>
          <Switch aria-label="Preview updates" defaultChecked />
        </div>
      </section>
      <Separator />
      <section>
        <h2>Status</h2>
        <div className="row">
          {stages.map((stage) => (
            <StatusBadge key={stage} stage={stage} />
          ))}
        </div>
      </section>
      <Separator />
      <section>
        <div className="row justify-between">
          <h2>State preview</h2>
          <Picker
            label="Preview state"
            options={["Ready", "Loading", "Empty", "Error"]}
            value={mode}
            change={set}
          />
        </div>
        <div className="preview" role="status">
          {mode === "Loading" ? (
            <div
              aria-label="Loading"
              aria-busy="true"
              className="grid gap-3 w-full"
            >
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ) : mode === "Error" ? (
            <div className="row">
              <TriangleAlert className="text-destructive" />
              Preview unavailable.
              <Button variant="outline" onClick={() => set("Ready")}>
                Retry
              </Button>
            </div>
          ) : mode === "Empty" ? (
            <EmptyState
              title="No results"
              hint="Reset this example to see its content."
              action="Reset"
              onAction={() => set("Ready")}
            />
          ) : (
            <div className="row">
              <Check className="text-success" />
              {v || "Sample project"}
              {check && <small>Notes included</small>}
            </div>
          )}
        </div>
      </section>
      <Separator />
      <section>
        <h2>Source registry</h2>
        <p>Import paths for all installed components.</p>
        {registry.components.map((c) => (
          <div className="typeLine" id={c.id} key={c.id}>
            <strong>{c.name}</strong>
            <code>{c.import}</code>
          </div>
        ))}
      </section>
    </div>
  );
}
