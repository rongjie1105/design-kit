import { useRef, useState } from "react";
import { ArrowLeft, CircleCheck, CircleDashed, CircleDot, Plus } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const stages = {
  计划中: { icon: CircleDashed, style: "bg-muted text-muted-foreground" },
  进行中: { icon: CircleDot, style: "bg-highlight text-highlight-foreground" },
  已完成: { icon: CircleCheck, style: "bg-success-soft text-success" },
};
type Project = { id: number; name: string; stage: keyof typeof stages };
const initial: Project[] = [
  { id: 1, name: "新品上市", stage: "计划中" },
  { id: 2, name: "门店巡检", stage: "进行中" },
  { id: 3, name: "活动复盘", stage: "已完成" },
];

function Stage({ stage }: Pick<Project, "stage">) {
  const { icon: Icon, style } = stages[stage];
  return <Badge variant="outline" className={style}><Icon aria-hidden />{stage}</Badge>;
}

function CreateProject({ onCreate }: { onCreate: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [invalid, setInvalid] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next);
      if (next) { setName(""); setInvalid(false); }
    }}>
      <DialogTrigger asChild><Button><Plus aria-hidden />新建项目</Button></DialogTrigger>
      <DialogContent showCloseButton={false} className="max-h-[90dvh] overflow-y-auto sm:max-w-[var(--dialog-width)]">
        <DialogHeader>
          <DialogTitle>新建项目</DialogTitle>
          <DialogDescription>新项目的初始状态为计划中。</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) {
            setInvalid(true);
            field.current?.focus();
            return;
          }
          onCreate(name.trim());
        }}>
          <div className="grid gap-2">
            <Label htmlFor="project-name">项目名称</Label>
            <Input ref={field} id="project-name" value={name}
              aria-invalid={invalid} aria-describedby={invalid ? "name-error" : undefined}
              onChange={e => { setName(e.target.value); setInvalid(false); }} />
            {invalid && <p role="alert" id="name-error" className="text-destructive">请输入项目名称</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>取消</Button>
            <Button type="submit">创建</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function App() {
  const [projects, setProjects] = useState(initial);
  const [selected, setSelected] = useState<Project | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const visible = projects.filter(p => (!status || p.stage === status)
    && p.name.toLowerCase().includes(query.trim().toLowerCase()));

  function clear() {
    setQuery("");
    setStatus("");
  }

  function create(name: string) {
    const project: Project = { id: projects.length + 1, name, stage: "计划中" };
    setProjects([project, ...projects]);
    clear();
    setSelected(project);
  }

  return (
    <main className="bg-background text-foreground min-h-dvh p-4 sm:p-8">
      <div className="mx-auto grid max-w-[var(--size-content)] grid-cols-1 gap-6">
        {selected ? (
          <>
            <Button autoFocus className="justify-self-start" variant="ghost" onClick={() => {
              setSelected(null);
              requestAnimationFrame(() => document.getElementById("project-" + selected.id)?.focus());
            }}><ArrowLeft aria-hidden />返回列表</Button>
            <div className="[overflow-wrap:anywhere]"><PageHeader title={selected.name} /></div>
            <div className="flex items-center gap-3"><span>项目状态</span><Stage stage={selected.stage} /></div>
          </>
        ) : (
          <>
            <PageHeader title="项目" action={<CreateProject onCreate={create} />} />
            <div className="flex flex-wrap items-center gap-2">
              <Input ref={search} className="min-w-0 flex-1 sm:max-w-xs" type="search"
                aria-label="搜索项目" placeholder="搜索项目" value={query}
                onChange={e => setQuery(e.target.value)} />
              <select aria-label="筛选状态" value={status} onChange={e => setStatus(e.target.value)}
                className="h-[var(--size-field)] rounded-md border border-input bg-background px-2">
                <option value="">全部状态</option>
                {Object.keys(stages).map(stage => <option key={stage}>{stage}</option>)}
              </select>
            </div>
            {visible.length ? (
              <Table aria-label="项目列表" className="table-fixed">
                <TableHeader><TableRow>
                  <TableHead>项目名称</TableHead><TableHead className="w-28">状态</TableHead>
                </TableRow></TableHeader>
                <TableBody>{visible.map(p => (
                  <TableRow key={p.id} className="h-[var(--size-row)]">
                    <TableCell className="whitespace-normal">
                      <button id={"project-" + p.id} className="text-left [overflow-wrap:anywhere] hover:underline"
                        onClick={() => setSelected(p)}>{p.name}</button>
                    </TableCell>
                    <TableCell><Stage stage={p.stage} /></TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            ) : (
              <EmptyState title="未找到匹配的项目" hint="试试其他名称或状态。" action="清除筛选"
                onAction={() => { clear(); search.current?.focus(); }} />
            )}
          </>
        )}
        <p className="text-xs text-muted-foreground">演示数据仅保留到本次刷新。</p>
      </div>
    </main>
  );
}
