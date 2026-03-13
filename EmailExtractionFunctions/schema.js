import { z } from "zod";

export const UpdateSchema = z.object({
  relevant: z.boolean(),
  title: z.string(),
  organisation: z.string(),
  policy_area: z.string(),
  summary: z.string(),
  key_changes: z.string(),
  url: z.string().url()
});