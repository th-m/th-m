import { createRoute, createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { GeneratedPage, generatedRoutes } from "./features/generated-layout";

const configuredPaths = new Set(generatedRoutes.map(({ path }) => path));
const baseRoutes = Object.values(routeTree.children ?? {}).filter((route) => !configuredPaths.has(route.options.path ?? ""));
const configuredRoutes = generatedRoutes.map((route) => createRoute({
  getParentRoute: () => routeTree,
  path: route.path,
  component: () => <GeneratedPage route={route} />,
}));
routeTree.addChildren([...baseRoutes, ...configuredRoutes]);

export function getRouter() {
  return createRouter({ routeTree, scrollRestoration: true });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
