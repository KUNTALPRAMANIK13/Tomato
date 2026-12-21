import type { Role } from "../modules/auth/types.js";

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
      user?: { id: string; role: Role };
    }
  }
}

export {};
