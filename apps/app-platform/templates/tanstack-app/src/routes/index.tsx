import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ResourceExplorer } from "../features/resource-explorer";

export const Route = createFileRoute("/")({ component: Infrastructure });

function Infrastructure() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <>
      <div className="page-heading">
        <p className="eyebrow">Ogentic Platform / Preview</p>
        <h1>Infrastructure</h1>
        <p>Select a resource to inspect it or open the local CloudFormation workbench.</p>
      </div>
      {ready ? <ResourceExplorer /> : <p role="status">Loading sample resources…</p>}
    </>
  );
}
