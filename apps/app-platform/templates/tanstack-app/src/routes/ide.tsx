import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/ide")({ component: EditorPage });

function EditorPage() {
  return <div className="page-heading"><h1>CloudFormation IDE</h1><Link to="/ide-review">Open review layout</Link></div>;
}
