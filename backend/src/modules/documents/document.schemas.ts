import { z } from "zod";

export const documentCategories = [
  "prescription",
  "blood_report",
  "scan_report",
  "discharge_summary",
  "medical_bill",
  "other",
] as const;

export const documentMetadataSchema = z
  .object({
    title: z.string().trim().min(1),
    category: z.enum(documentCategories),
    documentDate: z.iso.date().optional(),
  })
  .strict();

export type DocumentMetadata = z.infer<typeof documentMetadataSchema>;
