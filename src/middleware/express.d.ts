import type { AuthUser } from "../modules/auth/types.js";

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
      user?: AuthUser;
    }
  }
}

export {};
