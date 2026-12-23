import {
  Table2,
  PanelRight,
  FileText,
  Inbox,
  PanelsTopLeft,
  Search,
  Shapes,
  Layers3,
  Component,
  Settings2,
} from "lucide-react";
import type { Stage } from "@/components/common/status-badge";
export const icons = {
  Patterns: Layers3,
  Foundations: Shapes,
  Components: Component,
  Projects: Table2,
  Detail: PanelRight,
  Document: FileText,
  Inbox,
  Workbench: PanelsTopLeft,
  Search,
  Settings: Settings2,
};
export type Page = keyof typeof icons;
export const patterns: {
  title: string;
  page: Page;
  copy: string;
  group: string;
  tone: string;
}[] = [
  {
    title: "Resource list",
    page: "Projects",
    copy: "Filter projects and compare their progress.",
    group: "Data",
    tone: "primary",
  },
  {
    title: "Record detail",
    page: "Detail",
    copy: "Edit a record alongside its properties.",
    group: "Data",
    tone: "aqua",
  },
  {
    title: "Document editor",
    page: "Document",
    copy: "Write with inline commands and a clear reading column.",
    group: "Content",
    tone: "info",
  },
  {
    title: "Inbox",
    page: "Inbox",
    copy: "Read updates without losing your place in the list.",
    group: "Content",
    tone: "rose",
  },
  {
    title: "Split workspace",
    page: "Workbench",
    copy: "Draft notes while keeping a project in view.",
    group: "Workspace",
    tone: "warning",
  },
  {
    title: "Global search",
    page: "Search",
    copy: "Find projects, pages and components in one place.",
    group: "Workspace",
    tone: "success",
  },
];
export type Project = {
  id: number;
  name: string;
  stage: Stage;
  note: string;
  progress: number;
  team: string;
};
export const seed: Project[] = [
  {
    id: 1,
    name: "Navigation refresh",
    stage: "In progress",
    note: "Make primary destinations easier to find across desktop and mobile.",
    progress: 64,
    team: "Design",
  },
  {
    id: 2,
    name: "Component audit",
    stage: "In progress",
    note: "Review focus, contrast and disabled states.",
    progress: 42,
    team: "Design",
  },
  {
    id: 3,
    name: "Workspace search",
    stage: "Planned",
    note: "Unify results across content types.",
    progress: 0,
    team: "Platform",
  },
  {
    id: 4,
    name: "Onboarding guide",
    stage: "Completed",
    note: "Write a short introduction for new members.",
    progress: 100,
    team: "Content",
  },
  {
    id: 5,
    name: "Keyboard shortcuts",
    stage: "In progress",
    note: "Document common navigation shortcuts.",
    progress: 80,
    team: "Platform",
  },
  {
    id: 6,
    name: "Pattern library",
    stage: "Planned",
    note: "Collect reusable layouts.",
    progress: 0,
    team: "Design",
  },
  {
    id: 7,
    name: "Release notes",
    stage: "Completed",
    note: "Publish a concise summary of changes.",
    progress: 100,
    team: "Content",
  },
];
