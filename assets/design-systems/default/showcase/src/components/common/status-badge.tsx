import { Badge } from "@/components/ui/badge";
import { CircleDashed, CircleCheck, CircleDot } from "lucide-react";
export const stages = ["Planned", "In progress", "Completed"] as const;
export type Stage = (typeof stages)[number];
export function StatusBadge({ stage }: { stage: Stage }) {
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
      {stage}
    </Badge>
  );
}
