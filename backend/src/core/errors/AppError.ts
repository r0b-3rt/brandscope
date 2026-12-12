import type { ErrorCode } from "./errorCodes.js";

/** Eroare cu mesaj în română, sigură de trimis clientului. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}
