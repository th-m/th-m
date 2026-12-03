export type Resource = {
  id: string;
  name: string;
  kind: string;
  status: "Planned" | "Ready";
  description: string;
};
