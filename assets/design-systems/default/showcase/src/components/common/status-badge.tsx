import { Badge } from "@/components/ui/badge";
import { CircleDashed, CircleCheck, CircleDot } from "lucide-react";
export const stages = ["Planned", "In progress", "Completed"] as const;
export type Stage = (typeof stages)[number];
export function StatusBadge({
  stage,
  label,
}: {
  stage: Stage;
  /** 本地化展示文案；不传时保持英文阶段名 */
  label?: string;
}) {
  const i = stages.indexOf(stage),
    Icon = [CircleDashed, CircleDot, CircleCheck][i];
  return (
    <Badge
      variant="outline"
      className={
        [
          "bg-muted text-muted-foreground",
          "bg-highlight text-highlight-foreground border-transparent",
          "bg-success-soft text-success border-transparent",
        ][i]
      }
    >
      <Icon />
      {label ?? stage}
    </Badge>
  );
}
