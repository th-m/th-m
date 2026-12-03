export class ErdRequestError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export async function erdRequest<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await fetch(endpoint, options);
  if (!response.ok) {
    const body: { error?: string } = await response.json().catch(() => ({}));
    throw new ErdRequestError(response.status, body.error ?? "The request could not finish. Try again.");
  }
  return response.json();
}

export const erdPut = (data: unknown): RequestInit => ({
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export const erdError = (error: unknown) =>
  error instanceof ErdRequestError ? error.message : "Could not reach the local explorer. Try again.";
