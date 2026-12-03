import { designRevision, parseDesignSystemDocument, records } from "./document";
import type { DesignSystemRevision, DesignSystemSave } from "./document";

export type DesignSystemScope = { tenant: string; project: string };
export type DesignSystemRead = { current: DesignSystemRevision | null; revisions: number[] };

function endpoint(scope: DesignSystemScope, revision?: number) {
  const query = new URLSearchParams({ tenant: scope.tenant, project: scope.project });
  if (revision !== undefined) query.set("revision", String(revision));
  return `/api/design-system?${query}`;
}

export class DesignSystemRequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function responseData(response: Response): Promise<unknown> {
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new DesignSystemRequestError(response.status, records(payload) && typeof payload.error === "string"
      ? payload.error : "Design System could not be loaded.");
  }
  return payload;
}

function parseRevision(value: unknown): DesignSystemRevision {
  const document = records(value) && parseDesignSystemDocument(value.document);
  if (!records(value) || !designRevision(value.revision) || !document) throw new Error("Invalid Design System revision.");
  return { revision: value.revision, document };
}

export async function readDesignSystem(scope: DesignSystemScope, revision?: number, signal?: AbortSignal): Promise<DesignSystemRead> {
  const payload = await responseData(await fetch(endpoint(scope, revision), { signal }));
  if (!records(payload) || !Array.isArray(payload.revisions) || !payload.revisions.every(designRevision)) {
    throw new Error("Invalid Design System revision list.");
  }
  return { current: payload.current === null ? null : parseRevision(payload.current), revisions: payload.revisions };
}

export async function saveDesignSystem(scope: DesignSystemScope, request: DesignSystemSave): Promise<DesignSystemRevision> {
  return parseRevision(await responseData(await fetch(endpoint(scope), {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
  })));
}
