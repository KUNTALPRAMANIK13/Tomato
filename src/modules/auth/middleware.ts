import type { RequestHandler } from "express";
import { AppError } from "../../utils/app-error.js";
import type { Role } from "./types.js";
import { verifyToken } from "./jwt.js";

export const authenticate: RequestHandler = (req, _res, next) => {
  const authorization = req.header("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    next(new AppError(401, "UNAUTHORIZED", "A valid bearer token is required"));
    return;
  }
  try {
    req.user = verifyToken(match[1]);
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(...allowedRoles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication is required"));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to perform this action",
        ),
      );
      return;
    }
    next();
  };
}
