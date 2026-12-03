import { createRootRoute, HeadContent, Link, Outlet, Scripts, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { GeneratedFeatures, generatedRoutes, GeneratedNav } from "../features/generated-layout";
import { Workbench } from "../features/workbench";
import stylesheet from "../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "App Platform | Ogentic" },
    ],
    links: [{ rel: "stylesheet", href: stylesheet }],
  }),
  component: Root,
  shellComponent: RootDocument,
});

function Root() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const match = useRouterState({ select: (state) => state.matches.at(-1) });
  const route = generatedRoutes.find(({ path }) => path === match?.routeId);
  const editor = !route && pathname === "/ide";
  const review = !route && pathname === "/ide-review";
  const visible = editor || review;
  const [opened, setOpened] = useState(visible);
  useEffect(() => { if (visible) setOpened(true); }, [visible]);
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">App Platform</Link>
        <nav aria-label="Workspace">
          <Link to="/" activeOptions={{ exact: true }}>Infrastructure</Link>
          <Link to="/ide">CloudFormation IDE</Link>
          <GeneratedNav params={match?.params ?? {}} />
        </nav>
        <span className="local">Local pilot</span>
      </header>
      <main className={review ? "review-layout" : undefined}>
        <div className="page-body"><Outlet /></div>
        <GeneratedFeatures route={route} params={match?.params ?? {}} />
        {(opened || visible) && <section className="workbench-host" hidden={!visible} aria-label="CloudFormation workbench">
          <Workbench />
        </section>}
      </main>
    </>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><HeadContent /></head>
      <body>{children}<Scripts /></body>
    </html>
  );
}
