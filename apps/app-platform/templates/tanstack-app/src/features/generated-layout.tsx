import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { createStore, useSelector } from "@tanstack/react-store";
import { useEffect, useState } from "react";
import layout from "../generated/app-graph.json";
import { Workbench } from "./workbench";
import { isTodo } from "./todos";
import type { Todo } from "./todos";

type Placement = { page: string; instance: string; column: number; row: number; width: number };
type RouteLayout = { id: string; path: string; label: string; placements: Placement[];
  bindings: { param: string; instance: string; input: string }[] };
type Inputs = Readonly<Record<string, string>>;
type Connection = { endpoint: string; parameter?: string };
type Instance = { id: string; label: string; revision: number; components: {
  id: string; label: string; renderer: string; network?: Connection; socket?: Connection;
}[] };
const design: { routes: RouteLayout[]; instances: Instance[] } = layout;
export const generatedRoutes = design.routes;
const emptyInputs: Inputs = {};

function linkPath(path: string, params: Inputs) {
  return path.replace(/\$([\w]+)/g, (_part, key: string) => encodeURIComponent(params[key] ?? "42")) as "/";
}

export function GeneratedNav({ params }: { params: Inputs }) {
  return <>{generatedRoutes.map((route) => <Link key={route.id}
    to={linkPath(route.path, params)}>{route.label}</Link>)}</>;
}

export function GeneratedPage({ route }: { route: RouteLayout }) {
  const params = useRouterState({ select: (state) => state.matches.at(-1)?.params }) as Inputs | undefined;
  const nextProject = params?.projectId === "42" ? "84" : "42";
  return <div className="page-heading"><h1>{route.label}</h1>{params?.projectId && <Link
    to={linkPath(route.path, { ...params, projectId: nextProject })}>Open project {nextProject}</Link>}</div>;
}

export function GeneratedFeatures({ route, params }: { route?: RouteLayout; params: Inputs }) {
  return <div className="generated-grid" hidden={!route}>
    {design.instances.map((instance) => {
      const placement = route?.placements.find((item) => item.instance === instance.id);
      const inputs = placement && route ? Object.fromEntries(route.bindings
        .filter((item) => item.instance === instance.id && Object.hasOwn(params, item.param))
        .map((item) => [item.input, params[item.param]])) : undefined;
      return <InstanceHost key={instance.id} instance={instance} placement={placement} inputs={inputs} />;
    })}
  </div>;
}

function InstanceHost({ instance, placement, inputs }: { instance: Instance; placement?: Placement; inputs?: Inputs }) {
  const [retained, setRetained] = useState<Inputs>();
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  // Retain the last inputs when this Page has no placement for the instance.
  const signature = JSON.stringify(inputs);
  useEffect(() => { if (signature) setRetained(JSON.parse(signature)); }, [signature]);
  if (!placement && !retained) return null;
  return <section className="generated-feature panel" data-feature-instance={instance.id}
    hidden={!placement} aria-label={instance.label} style={placement ? {
      gridColumn: `${placement.column} / span ${placement.width}`, gridRow: placement.row,
    } : undefined}>
    <div className="panel-heading"><h2>{instance.label}</h2></div>
    <QueryClientProvider client={queryClient}>
      {instance.components.map((component) => {
        if (component.renderer === "CloudFormation IDE") return <Workbench key={component.id} />;
        if (component.renderer === "Todo list" && component.network) return <TodoList key={component.id}
          network={component.network} socket={component.socket} inputs={inputs ?? retained ?? emptyInputs} />;
        return <p className="empty" key={component.id}>{component.label}</p>;
      })}
    </QueryClientProvider>
  </section>;
}

function dataUrl(connection: Connection, inputs: Inputs, socket = false) {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const origin = socket ? protocol + "//" + location.host : location.origin;
  const url = new URL(connection.endpoint, origin);
  const parameter = connection.parameter && inputs[connection.parameter];
  if (parameter) url.searchParams.set("projectId", parameter);
  return url.href;
}

function TodoList({ network, socket, inputs }: { network: Connection; socket?: Connection; inputs: Inputs }) {
  const [filter] = useState(() => createStore({ hideCompleted: false }));
  const hideCompleted = useSelector(filter, (state) => state.hideCompleted);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const networkUrl = mounted ? dataUrl(network, inputs) : null;
  const socketUrl = mounted && socket ? dataUrl(socket, inputs, true) : null;
  const [updates, setUpdates] = useState<{ url: string; items: Todo[] }>();
  const [socketState, setSocketState] = useState<{ url: string; connected: boolean }>();
  const data = useQuery({
    queryKey: ["todos", networkUrl],
    enabled: !!networkUrl,
    queryFn: async ({ signal }) => {
      const response = await fetch(networkUrl!, { signal });
      if (!response.ok) throw new Error("Could not load todos.");
      const items: unknown = await response.json();
      if (!Array.isArray(items) || !items.every(isTodo)) throw new Error("The Todo response does not match the data type.");
      return items;
    },
  });
  useEffect(() => {
    if (!socketUrl) return;
    const connection = new WebSocket(socketUrl);
    connection.onopen = () => setSocketState({ url: socketUrl, connected: true });
    connection.onclose = () => setSocketState({ url: socketUrl, connected: false });
    connection.onmessage = ({ data }) => {
      if (typeof data !== "string") return;
      try {
        const item: unknown = JSON.parse(data);
        if (isTodo(item)) setUpdates((previous) => ({
          url: socketUrl, items: [...(previous?.url === socketUrl ? previous.items.filter(({ id }) => id !== item.id) : []), item],
        }));
      } catch { /* Ignore messages outside the declared Todo payload. */ }
    };
    return () => {
      connection.onclose = connection.onopen = connection.onmessage = null;
      connection.close();
    };
  }, [socketUrl]);
  const todos = new Map((data.data ?? []).map((item) => [item.id, item]));
  if (updates && updates.url === socketUrl) for (const item of updates.items) todos.set(item.id, item);
  const visible = [...todos.values()].filter((item) => !hideCompleted || !item.completed);
  return <div className="detail-body">
    <label><input type="checkbox" checked={hideCompleted}
      onChange={(event) => { const checked = event.target.checked; filter.setState(() => ({ hideCompleted: checked })); }} /> Hide completed</label>
    {socketUrl && <p role="status">{socketState?.url === socketUrl && socketState.connected ? "Live updates connected" : "Connecting to live updates…"}</p>}
    {data.isError ? <p role="alert">Could not load todos.</p> : data.isPending ? <p role="status">Loading todos…</p>
      : visible.length ? <ul>{visible.map((item) => <li key={item.id}>{item.title}{item.completed ? " · Done" : ""}</li>)}</ul>
        : <p>No todos to show.</p>}
  </div>;
}
