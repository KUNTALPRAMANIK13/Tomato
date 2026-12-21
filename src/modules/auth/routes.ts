import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../../db/pool.js";
import { authenticate } from "./middleware.js";
import { signToken } from "./jwt.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { AppError } from "../../utils/app-error.js";
import { validate } from "../../middleware/validate.js";
import type { Role } from "./types.js";

const credentialsSchema = z
  .object({
    email: z
      .string()
      .email()
      .max(320)
      .transform((email) => email.toLowerCase()),
    password: z.string().min(8).max(128),
  })
  .strict();

interface UserRow {
  id: string;
  role: Role;
  password_hash: string | null;
}

export const authRouter = Router();

authRouter.post(
  "/register",
  validate("body", credentialsSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = credentialsSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(password, 12);
    try {
      const result = await pool.query<UserRow>(
        "INSERT INTO users (role, email, password_hash) VALUES ($1, $2, $3) RETURNING id, role, password_hash",
        ["customer", email, passwordHash],
      );
      const user = result.rows[0];
      res
        .status(201)
        .json({
          id: user.id,
          role: user.role,
          token: signToken({ id: user.id, role: user.role }),
        });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      ) {
        throw new AppError(
          409,
          "EMAIL_IN_USE",
          "An account with this email already exists",
        );
      }
      throw error;
    }
  }),
);

authRouter.post(
  "/login",
  validate("body", credentialsSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = credentialsSchema.parse(req.body);
    const result = await pool.query<UserRow>(
      "SELECT id, role, password_hash FROM users WHERE email = $1",
      [email],
    );
    const user = result.rows[0];
    const validPassword = user?.password_hash
      ? await bcrypt.compare(password, user.password_hash)
      : false;
    if (!user || !validPassword) {
      throw new AppError(
        401,
        "INVALID_CREDENTIALS",
        "Email or password is incorrect",
      );
    }
    res.json({
      id: user.id,
      role: user.role,
      token: signToken({ id: user.id, role: user.role }),
    });
  }),
);

authRouter.get("/me", authenticate, (req, res) => {
  res.json({ id: req.user!.id, role: req.user!.role });
});
