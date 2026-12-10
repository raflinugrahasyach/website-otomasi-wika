export const AUTH_COOKIE = "wika_auth_session";
export const AUTH_TOKEN = "wika-ppb-pasuruan-2f-mvp-v1";

export const AUTH_USER = {
  initials: "AP",
  name: "Admin Plant 2F",
  unit: "PLANT 2F • PASURUAN",
  email: "admin@wikapasuruan.co.id",
} as const;

export function verifyCredentials(username: string, password: string): boolean {
  const u = username.trim().toLowerCase();
  const validUser = u === "admin@wikapasuruan.co.id" || u === "admin";
  return validUser && password === "!WikaPasuruan123";
}
