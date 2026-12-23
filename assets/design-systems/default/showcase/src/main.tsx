import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Sun,
  Moon,
  House,
  Menu,
  SquarePen,
  ChevronRight,
  Layers3,
  PanelLeft,
  Search,
  Inbox,
  PanelsTopLeft,
  Settings2,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  TooltipProvider,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogDescription,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { Gallery, Foundations, Components } from "./Library";
import {
  Projects,
  Detail,
  Document,
  Workbench,
  Create,
  Mail,
  GlobalSearch,
} from "./Examples";
import { seed, icons, type Page, type Project } from "./model";
import "./styles.css";
function Tool({
  name,
  Icon,
  click,
  active = false,
}: {
  name: string;
  Icon: LucideIcon;
  click: (e: React.MouseEvent<HTMLElement>) => void;
  active?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={name}
          aria-current={active ? "page" : undefined}
          className={active ? "on" : ""}
          onClick={click}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right">{name}</TooltipContent>
    </Tooltip>
  );
}
function App() {
  const [page, set] = useState<Page>("Patterns"),
    [dark, theme] = useState(false),
    [collapsed, fold] = useState(false),
    [menu, show] = useState(false),
    [creating, compose] = useState(false),
    [compact, condense] = useState(false);
  const [items, change] = useState(seed),
    [id, select] = useState(1),
    [doc, write] = useState("");
  const item = items.find((x) => x.id === id) ?? items[0],
    back = useRef<HTMLElement | null>(null),
    prev = useRef<Page>("Patterns");
  const go = (p: Page) => {
    show(false);
    if (p === "Search" && page !== "Search") prev.current = page;
    set(p);
  };
  const create = (e?: React.MouseEvent<HTMLElement>) => {
    back.current = e?.currentTarget ?? (document.activeElement as HTMLElement);
    show(false);
    compose(true);
  };
  const open = (p: Project) => {
    select(p.id);
    go("Detail");
  };
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    document.title = page + " · Design Kit";
    const main = document.querySelector("main")!;
    main.scrollTop = 0;
    if (page !== "Search") main.focus({ preventScroll: true });
  }, [page]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector(
          "[role=dialog],[role=alertdialog],[role=menu],[role=listbox]",
        )
      )
        return;
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        go("Search");
      }
      if (e.key === "Escape" && page === "Search") go(prev.current);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const link = (p: Page) => {
    const I = icons[p];
    return (
      <button
        key={p}
        onClick={() => go(p)}
        aria-current={page === p ? "page" : undefined}
      >
        <I />
        {p}
      </button>
    );
  };
  const nav = (
    <nav className="side" aria-label="Library and examples">
      <div className="sideTitle">
        <strong>Design Kit</strong>
        <Tool name="Quick create" Icon={SquarePen} click={create} />
      </div>
      <button onClick={() => go("Search")}>
        <Search />
        Search<kbd>⌘ K</kbd>
      </button>
      <h3>Design system</h3>
      {link("Foundations")}
      {link("Components")}
      {link("Patterns")}
      <h3>Examples</h3>
      {link("Projects")}
      {link("Document")}
      {link("Inbox")}
      {link("Workbench")}
      <div className="foot">
        {link("Settings")}
        <div>
          <Layers3 />
          Default<span>v1.0.0</span>
        </div>
      </div>
    </nav>
  );
  return (
    <TooltipProvider delayDuration={300}>
      <div className="app">
        <div className="rail">
          <div className="brand">
            <Layers3 />
          </div>
          <Tool
            name="Pattern library"
            Icon={House}
            click={() => go("Patterns")}
            active={["Patterns", "Foundations", "Components"].includes(page)}
          />
          <Tool
            name="Open inbox"
            Icon={Inbox}
            click={() => go("Inbox")}
            active={page === "Inbox"}
          />
          <Tool
            name="Open workbench"
            Icon={PanelsTopLeft}
            click={() => go("Workbench")}
            active={page === "Workbench"}
          />
          <Tool
            name="Global search"
            Icon={Search}
            click={() => go("Search")}
            active={page === "Search"}
          />
          <div className="mt-auto" />
          <Tool
            name={dark ? "Light theme" : "Dark theme"}
            Icon={dark ? Sun : Moon}
            click={() => theme(!dark)}
          />
          <Tool
            name="Preferences"
            Icon={Settings2}
            click={() => go("Settings")}
            active={page === "Settings"}
          />
        </div>
        {page !== "Search" && !collapsed && nav}
        <Dialog open={menu} onOpenChange={show}>
          <DialogContent className="drawer">
            <DialogTitle className="sr-only">Navigation</DialogTitle>
            <DialogDescription className="sr-only">
              Browse design system examples.
            </DialogDescription>
            {nav}
          </DialogContent>
        </Dialog>
        <div className="panel">
          <div className="top">
            <Button
              className="mobile"
              variant="ghost"
              size="icon-sm"
              aria-label="Open navigation"
              onClick={() => show(true)}
            >
              <Menu />
            </Button>
            {page === "Search" ? (
              <>
                <span>Search</span>
                <Button
                  aria-label="Exit search"
                  variant="ghost"
                  size="icon-sm"
                  className="ml-auto"
                  onClick={() => go(prev.current)}
                >
                  <X />
                </Button>
              </>
            ) : (
              <>
                {page === "Detail" ? (
                  <>
                    <button onClick={() => go("Projects")}>Projects</button>
                    <ChevronRight />
                    <span className="truncate">{item?.name || "Detail"}</span>
                  </>
                ) : (
                  <span>{page}</span>
                )}
                <Button
                  className="ml-auto desktop"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Toggle sidebar"
                  onClick={() => fold(!collapsed)}
                >
                  <PanelLeft />
                </Button>
              </>
            )}
          </div>
          <main tabIndex={-1} key={page}>
            {page === "Patterns" ? (
              <Gallery go={go} create={create} />
            ) : page === "Foundations" ? (
              <Foundations dark={dark} />
            ) : page === "Components" ? (
              <Components create={create} go={go} />
            ) : page === "Projects" ? (
              <Projects
                projects={items}
                compact={compact}
                open={open}
                create={create}
              />
            ) : page === "Detail" ? (
              item ? (
                <Detail
                  key={item.id}
                  item={item}
                  update={(p) =>
                    change(items.map((x) => (x.id === p.id ? p : x)))
                  }
                  remove={() => {
                    change(items.filter((p) => p.id !== item.id));
                    go("Projects");
                  }}
                />
              ) : (
                <EmptyState
                  title="No project selected"
                  hint="Add a record to view its details."
                  action="New project"
                  onAction={create}
                />
              )
            ) : page === "Document" ? (
              <Document value={doc} change={write} />
            ) : page === "Workbench" ? (
              <Workbench item={item} open={() => go("Projects")} />
            ) : page === "Inbox" ? (
              <Mail go={go} />
            ) : page === "Search" ? (
              <GlobalSearch projects={items} open={open} go={go} />
            ) : (
              <div className="reading">
                <PageHeader
                  title="Settings"
                  description="Preferences apply to this session."
                />
                <div className="line">
                  Dark theme
                  <Switch
                    aria-label="Dark theme"
                    checked={dark}
                    onCheckedChange={theme}
                  />
                </div>
                <div className="line">
                  Compact project rows
                  <Switch
                    aria-label="Compact project rows"
                    checked={compact}
                    onCheckedChange={condense}
                  />
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
      {creating && (
        <Create
          back={back.current}
          close={() => compose(false)}
          add={(p) => {
            change([p, ...items]);
            compose(false);
            open(p);
          }}
        />
      )}
    </TooltipProvider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
