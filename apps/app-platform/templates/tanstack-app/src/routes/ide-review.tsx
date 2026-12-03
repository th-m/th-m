import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/ide-review")({ component: ReviewPage });

function ReviewPage() {
  return <div className="page-heading"><h1>CloudFormation review</h1><Link to="/ide">Back to editor layout</Link></div>;
}
