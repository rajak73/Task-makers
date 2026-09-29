export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export function jsonError(status: number, message: string, code?: string, headers?: Record<string, string>) {
  return Response.json({ error: { message, code } }, { status, headers });
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) return jsonError(err.status, err.message, err.code, err.headers);
  console.error(err);
  return jsonError(500, "Something went wrong on our side. Please try again.", "internal_error");
}
