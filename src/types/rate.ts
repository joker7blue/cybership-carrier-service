import { z } from 'zod';
import { AddressSchema, PackageSchema, ServiceLevelSchema, MoneySchema } from './domain';

// Rate request schema
export const RateRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(PackageSchema).min(1),
  serviceLevel: ServiceLevelSchema.optional(),
  options: z.object({
    includeAllServices: z.boolean().default(true),
    saturdayDelivery: z.boolean().default(false),
    signatureRequired: z.boolean().default(false)
  }).optional()
});

export type RateRequest = z.infer<typeof RateRequestSchema>;

// Individual rate quote
export const RateQuoteSchema = z.object({
  carrierId: z.string(),
  carrierName: z.string(),
  serviceLevel: ServiceLevelSchema,
  totalCost: MoneySchema,
  baseRate: MoneySchema,
  surcharges: z.array(z.object({
    name: z.string(),
    amount: MoneySchema,
    description: z.string().optional()
  })).default([]),
  estimatedDeliveryDate: z.string().optional(), // ISO 8601
  transitTime: z.object({
    days: z.number().int().nonnegative(),
    description: z.string()
  }).optional(),
  guaranteedDelivery: z.boolean().default(false),
  metadata: z.record(z.unknown()).optional()
});

export type RateQuote = z.infer<typeof RateQuoteSchema>;

// Rate response with multiple quotes
export const RateResponseSchema = z.object({
  requestId: z.string(),
  quotes: z.array(RateQuoteSchema),
  timestamp: z.string(), // ISO 8601
  metadata: z.object({
    currency: z.string(),
    requestedServiceLevel: ServiceLevelSchema.optional(),
    packageCount: z.number().int().positive()
  })
});

export type RateResponse = z.infer<typeof RateResponseSchema>;