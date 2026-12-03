import { useEffect, useState } from "react";

const workbenchOrigin = "http://workbench.ogentic.localhost:4175";

export function Workbench() {
  const [status, setStatus] = useState<"connecting" | "ready" | "offline">("connecting");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setStatus("connecting");
    fetch(`${workbenchOrigin}/healthz`, {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4_000)]),
    }).then(
      (response) => { if (!controller.signal.aborted) setStatus(response.ok ? "ready" : "offline"); },
      () => { if (!controller.signal.aborted) setStatus("offline"); },
    );
    return () => controller.abort();
  }, [attempt]);

  return (
    <>
      <p role="status" className="workbench-status">{status === "ready" ? "Local workbench connected"
        : status === "offline" ? "Local workbench unavailable" : "Connecting to local workbench…"}</p>
      {status === "ready" && <iframe
        className="workbench"
        title="CloudFormation code editor"
        src={workbenchOrigin}
        sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
        allow="clipboard-read; clipboard-write"
        referrerPolicy="no-referrer"
      />}
      {status === "offline" && <div className="panel empty">
        <p>Start the Ogentic workbench and run <code>npm run ide:up</code> in the pilot workspace.</p>
        <button type="button" onClick={() => setAttempt((value) => value + 1)}>Retry connection</button>
      </div>}
    </>
  );
}
