import jwt, { type JwtPayload } from "jsonwebtoken";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/app-error.js";
import { roles, type AuthUser, type Role } from "./types.js";

const issuer = "tomato-live";

export function signToken(user: AuthUser): string {
  return jwt.sign(
    {
      role: user.role,
      ...(user.evalActor ? { eval_actor: true } : {}),
    },
    env.JWT_SECRET,
    {
    subject: user.id,
    issuer,
    expiresIn: "24h",
    },
  );
}

export function verifyToken(token: string): AuthUser {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { issuer });
    if (typeof payload === "string") {
      throw new Error("Invalid JWT payload");
    }
    const claims = payload as JwtPayload & {
      role?: unknown;
      eval_actor?: unknown;
    };
    if (
      typeof claims.sub !== "string" ||
      !roles.includes(claims.role as Role)
    ) {
      throw new Error("Invalid JWT claims");
    }
    return {
      id: claims.sub,
      role: claims.role as Role,
      ...(claims.eval_actor === true ? { evalActor: true } : {}),
    };
  } catch {
    throw new AppError(401, "UNAUTHORIZED", "A valid bearer token is required");
  }
}
