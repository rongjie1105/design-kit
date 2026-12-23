import { Layers2 } from "lucide-react";
import { Button } from "@/components/ui/button";
export function EmptyState({
  title,
  hint,
  action,
  onAction,
}: {
  title: string;
  hint: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="empty">
      <Layers2 size={24} />
      <h2>{title}</h2>
      <p>{hint}</p>
      <Button variant="outline" onClick={onAction}>
        {action}
      </Button>
    </div>
  );
}
