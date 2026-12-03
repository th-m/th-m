import { createFileRoute } from "@tanstack/react-router";
import { sampleResources } from "../../features/sample-resources.server";

export const Route = createFileRoute("/api/resources")({
  server: {
    handlers: {
      GET: () => Response.json(sampleResources),
    },
  },
});
