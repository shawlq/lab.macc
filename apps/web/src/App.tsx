import { useEffect } from "react";
import { Navigator } from "./components/Navigator";
import { Workbench } from "./components/Workbench";
import { Inspector } from "./components/Inspector";
import { useConsoleStore } from "./stores/consoleStore";

export default function App() {
  const refreshMacs = useConsoleStore((s) => s.refreshMacs);

  useEffect(() => {
    void refreshMacs();
  }, [refreshMacs]);

  return (
    <div className="grid h-screen grid-cols-1 grid-rows-[auto_1fr] md:grid-cols-[280px_1fr_300px] md:grid-rows-1">
      <header className="flex items-center justify-between border-b border-ink-700 px-4 py-2 md:hidden">
        <span className="font-display font-semibold">MACC</span>
      </header>
      <Navigator />
      <Workbench />
      <Inspector />
    </div>
  );
}
