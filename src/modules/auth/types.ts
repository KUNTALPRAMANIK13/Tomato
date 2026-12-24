export const roles = ["customer", "restaurant", "rider", "admin"] as const;
export type Role = (typeof roles)[number];

export interface AuthUser {
  id: string;
  role: Role;
  evalActor?: boolean;
}
