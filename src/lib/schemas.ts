import { z } from "zod";

export const layoutSchema = z.object({
  cols: z.number().int().min(1).max(3),
  rows: z.number().int().min(1).max(6),
  aspect: z.number().min(0.5).max(2),
});

export const createSessionSchema = z.object({
  title: z.string().trim().min(1, "Give your booth a name").max(60, "Keep the title under 60 characters"),
  description: z.string().trim().max(200, "Keep the description under 200 characters").optional().default(""),
  themeId: z.string().min(1).max(40),
  layout: layoutSchema.refine((l) => l.cols * l.rows >= 2 && l.cols * l.rows <= 12, "Pick between 2 and 12 photos"),
  allowEdits: z.boolean(),
  expiresIn: z.enum(["never", "1h", "24h", "7d"]),
});

export const prefsSchema = z
  .object({
    defaultFilter: z.enum(["original", "vintage", "retro", "warm", "cool", "soft-pink", "lavender-dream", "film", "bw", "polaroid"]),
    defaultTimer: z.union([z.literal(0), z.literal(3), z.literal(5), z.literal(10)]),
    mirrorFront: z.boolean(),
    defaultCaption: z.string().max(40),
    showDate: z.boolean(),
    haptics: z.boolean(),
    exportType: z.enum(["png", "jpeg"]),
    showNameInGroups: z.boolean(),
    showAvatarInGroups: z.boolean(),
  })
  .partial();

export const creationMetaSchema = z.object({
  kind: z.enum(["solo", "group"]),
  title: z.string().trim().max(80).default(""),
  format: z.enum(["strip", "story", "square", "portrait"]),
  width: z.number().int().min(16).max(8000),
  height: z.number().int().min(16).max(12000),
  sessionToken: z.string().max(64).nullable().optional(),
});

export const sessionFormSchema = z.object({
  title: z.string().trim().min(1, "Give your booth a name").max(60, "Keep the title under 60 characters"),
  description: z.string().trim().max(200, "Keep the description under 200 characters"),
  allowEdits: z.boolean(),
  expiresIn: z.enum(["never", "1h", "24h", "7d"]),
});
export type SessionFormValues = z.infer<typeof sessionFormSchema>;
