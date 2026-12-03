import { createFileRoute } from "@tanstack/react-router";
import { projectId, projectTodos } from "../../features/todos";

export const Route = createFileRoute("/api/todos")({
  server: { handlers: { GET: ({ request }) => {
    const project = projectId(new URL(request.url).searchParams.get("projectId"));
    return project ? Response.json(projectTodos(project)) : Response.json({ error: "Choose a project." }, { status: 400 });
  } } },
});
