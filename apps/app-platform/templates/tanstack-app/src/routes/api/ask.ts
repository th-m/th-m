import { chat, chatParamsFromRequest, toServerSentEventsResponse } from "@tanstack/ai";
import { fakeText } from "@tanstack/ai/testing";
import { createFileRoute } from "@tanstack/react-router";
import { sampleResources } from "../../features/sample-resources.server";

export const Route = createFileRoute("/api/ask")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const resourceId = new URL(request.url).searchParams.get("resource");
        const resource = sampleResources.find(({ id }) => id === resourceId);
        if (!resource) return Response.json({ error: "Select a sample resource." }, { status: 404 });

        let params: Awaited<ReturnType<typeof chatParamsFromRequest>>;
        try {
          params = await chatParamsFromRequest(request);
        } catch {
          return Response.json({ error: "Invalid chat request." }, { status: 400 });
        }

        const adapter = fakeText({ model: "local-fixture", tokensPerSecond: 14 });
        adapter.setResponses([{ text: `${resource.name} is a ${resource.kind.toLowerCase()}. ${resource.description}` }]);
        const abortController = new AbortController();
        if (request.signal.aborted) abortController.abort();
        else request.signal.addEventListener("abort", () => abortController.abort(), { once: true });
        return toServerSentEventsResponse(chat({
          adapter,
          messages: params.messages,
          threadId: params.threadId,
          runId: params.runId,
          abortController,
        }), { abortController });
      },
    },
  },
});
