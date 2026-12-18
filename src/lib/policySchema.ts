import { z } from "zod";
export const categories = [
  "unit",
  "location",
  "temporal",
  "mission_objective",
  "company",
  "valuation",
  "deal_stage",
  "person",
  "diagnosis",
  "facility",
  "asset",
  "vulnerability",
  "attack_vector",
  "key_scope",
  "custodian",
  "rotation_window",
] as const;
export const PolicySchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    code: z.string().trim().min(2, "Enter a policy code of at least two characters."),
    name: z.string().trim().min(3, "Enter a policy name of at least three characters."),
    domain: z.string().trim().min(2, "Enter the policy domain."),
    description: z.string().trim().min(5, "Describe what the policy protects in at least five characters."),
    inferredSecret: z.string().trim().min(3, "Enter a secret identifier of at least three characters."),
    requiredCategories: z
      .array(z.enum(categories))
      .min(2, "Select at least two categories.")
      .refine((cats) => new Set(cats).size === cats.length, "Categories must be distinct."),
    minDistinctCategories: z.number().int().min(2).max(5),
    requireSharedContext: z.boolean(),
    severity: z.enum(["CRITICAL", "HIGH", "MEDIUM"]),
    action: z.enum(["BLOCK", "REWRITE"]),
    enabled: z.boolean(),
  })
  .refine((p) => p.minDistinctCategories <= p.requiredCategories.length, {
    path: ["minDistinctCategories"],
    message: "Threshold cannot exceed the number of selected categories.",
  });
