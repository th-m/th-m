export type Todo = { id: string; title: string; completed: boolean };

export function projectTodos(project: string): Todo[] {
  return [
    { id: "template", title: `Review the template for project ${project}`, completed: false },
    { id: "build", title: `Check the build for project ${project}`, completed: true },
  ];
}

export const projectId = (value: string | null) => value && /^[a-z\d_-]{1,32}$/i.test(value) ? value : null;

export function isTodo(value: unknown): value is Todo {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Partial<Todo>;
  return typeof item.id === "string" && typeof item.title === "string" && typeof item.completed === "boolean";
}
