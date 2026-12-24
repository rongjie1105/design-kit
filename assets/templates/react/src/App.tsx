import { useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";

export default function App() {
  const [dark, setDark] = useState(false);
  return (
    <main className="mx-auto max-w-3xl p-6">
      <PageHeader
        title="工作台"
        action={
          <Button
            variant="outline"
            aria-pressed={dark}
            onClick={() => {
              document.documentElement.classList.toggle("dark", !dark);
              setDark(!dark);
            }}
          >
            深色模式
          </Button>
        }
      />
    </main>
  );
}
