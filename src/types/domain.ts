import { z } from 'zod';

// Base Address schema and type
export const AddressSchema = z.object({
  name: z.string().min(1),
  company: z.string().optional(),
  streetAddress1: z.string().min(1),
  streetAddress2: z.string().optional(),
  city: z.string().min(1),
  stateProvince: z.string().min(1),
  postalCode: z.string().min(1),
  country: z.string().length(2), // ISO 3166-1 alpha-2
  phone: z.string().optional(),
  email: z.string().email().optional()
});

export type Address = z.infer<typeof AddressSchema>;

// Package dimensions and weight
export const DimensionsSchema = z.object({
  length: z.number().positive(),
  width: z.number().positive(),
  height: z.number().positive(),
  unit: z.enum(['IN', 'CM'])
});

export const WeightSchema = z.object({
  value: z.number().positive(),
  unit: z.enum(['LB', 'KG'])
});

export const PackageSchema = z.object({
  dimensions: DimensionsSchema,
  weight: WeightSchema,
  packageType: z.string().optional(), // e.g., 'PACKAGE', 'ENVELOPE', 'TUBE'
  declaredValue: z.object({
    amount: z.number().nonnegative(),
    currency: z.string().length(3) // ISO 4217
  }).optional()
});

export type Dimensions = z.infer<typeof DimensionsSchema>;
export type Weight = z.infer<typeof WeightSchema>;
export type Package = z.infer<typeof PackageSchema>;

// Service level options
export const ServiceLevelSchema = z.object({
  code: z.string(),
  name: z.string(),
  deliveryType: z.enum(['STANDARD', 'EXPRESS', 'OVERNIGHT', 'GROUND'])
});

export type ServiceLevel = z.infer<typeof ServiceLevelSchema>;

// Money representation
export const MoneySchema = z.object({
  amount: z.number().nonnegative(),
  currency: z.string().length(3)
});

export type Money = z.infer<typeof MoneySchema>;