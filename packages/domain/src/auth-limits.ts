/** Shared by the API schemas and form inputs without loading Zod in the app. */
export const authLimits = {
  nameMax: 200,
  emailMax: 254,
  passwordMin: 12,
  passwordMax: 128,
  inviteMin: 20,
  inviteMax: 100,
} as const;
