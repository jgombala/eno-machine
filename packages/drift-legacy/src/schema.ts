/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { z } from 'zod';

/**
 * Pattern source types - everything is a pattern!
 */
const LiteralSourceSchema = z.object({
  type: z.literal('literal'),
  value: z.unknown(),
});

const SequenceSourceSchema = z.object({
  type: z.literal('sequence'),
  pattern: z.string(),
  transformations: z.array(z.lazy(() => TransformationSchema)).optional(),
});

const SignalSourceSchema = z.object({
  type: z.literal('signal'),
  signal: z.enum(['sine', 'saw', 'square', 'tri', 'rand', 'perlin']),
  range: z.tuple([z.number(), z.number()]).optional(),
  transformations: z.array(z.lazy(() => TransformationSchema)).optional(),
});

const RefSourceSchema = z.object({
  type: z.literal('ref'),
  name: z.string(),
});

/**
 * Arithmetic operator sources
 * Allows combining patterns with +, -, *, /, etc.
 */
const ArithmeticSourceSchema: z.ZodType<{
  type: 'add' | 'subtract' | 'multiply' | 'divide' | 'mod' | 'pow';
  left: z.infer<typeof PatternSourceSchema>;
  right: z.infer<typeof PatternSourceSchema>;
}> = z.object({
  type: z.enum(['add', 'subtract', 'multiply', 'divide', 'mod', 'pow']),
  left: z.lazy(() => PatternSourceSchema),
  right: z.lazy(() => PatternSourceSchema),
});

// Union of all pattern sources
const PatternSourceSchema = z.union([
  LiteralSourceSchema,
  SequenceSourceSchema,
  SignalSourceSchema,
  RefSourceSchema,
  ArithmeticSourceSchema,
]);

/**
 * Transformation function schema
 * Args can be primitives or pattern sources
 */
const TransformationSchema: z.ZodType<{
  func: string;
  args: Array<unknown | z.infer<typeof PatternSourceSchema>>;
}> = z.object({
  func: z.string(), // Allow any function name for extensibility
  args: z.array(z.union([
    z.unknown(),
    z.lazy(() => PatternSourceSchema),
  ])),
});

/**
 * Legacy pattern source schema (backward compatibility)
 */
const LegacySourceSchema = z.object({
  type: z.literal('pattern'),
  pattern: z.string(),
});

/**
 * Layer schema (leaf node)
 * Instrument and params can be patterns
 */
const LayerSchema = z.object({
  type: z.literal('layer'),
  name: z.string().optional(),
  instrument: z.union([z.string(), PatternSourceSchema]).optional(),
  source: z.union([PatternSourceSchema, LegacySourceSchema]), // Support both new and legacy
  params: z.record(z.union([z.unknown(), PatternSourceSchema])).optional(),
  transformations: z.array(TransformationSchema).optional(),
});

/**
 * Stack schema (recursive node)
 */
const StackSchema: any = z.lazy(() =>
  z.object({
    type: z.literal('stack'),
    transformations: z.array(TransformationSchema).optional(),
    children: z.array(z.union([LayerSchema, StackSchema])),
  })
);

const GmPackSchema = z
  .object({
    repo: z.string().min(1).optional(),
    paths: z.array(z.string().min(1)).optional(),
    bankPrefix: z.string().min(1),
    ref: z.string().min(1).optional(),
    subdir: z.string().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    const hasRepo = typeof value.repo === 'string';
    const hasPaths = Array.isArray(value.paths) && value.paths.length > 0;
    if (!hasRepo && !hasPaths) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'gmPack requires either repo or paths',
      });
    }
    if (hasRepo && hasPaths) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'gmPack cannot specify both repo and paths',
      });
    }
  });

const FxDefaultsSchema = z
  .object({
    room: z.record(z.unknown()).optional(),
    phaser: z.record(z.unknown()).optional(),
  })
  .optional();

const GainProfileSchema = z
  .object({
    curve: z.enum(['linear', 'sqrt', 'pow2', 'pow4']).optional(),
    masterGain: z.number().positive().optional(),
  })
  .optional();

/**
 * Root configuration schema
 */
export const ConfigurationSchema = z.object({
  meta: z.object({
    version: z.string().min(1),
    title: z.string().optional(),
    cps: z.number().optional(),
    defaultInstrument: z.string().optional(),
    resetCycle: z.boolean().optional(),
    traceVoicing: z.boolean().optional(),
    traceEvents: z.boolean().optional(),
    traceTiming: z.boolean().optional(),
    traceFile: z.string().min(1).optional(),
    traceOscFile: z.string().min(1).optional(),
  }),
  gmMap: z.record(z.string().min(1)).optional(),
  gmPack: GmPackSchema.optional(),
  fxProfile: z.string().min(1).optional(),
  fxDefaults: FxDefaultsSchema,
  gainProfile: z.string().min(1).optional(),
  gainDefaults: GainProfileSchema,
  definitions: z.record(PatternSourceSchema).optional(),
  root: z.union([StackSchema, LayerSchema]),
});

export type Configuration = z.infer<typeof ConfigurationSchema>;
export type Layer = z.infer<typeof LayerSchema>;
export type Stack = z.infer<typeof StackSchema>;
export type Transformation = z.infer<typeof TransformationSchema>;
export type PatternSource = z.infer<typeof PatternSourceSchema>;
export type LiteralSource = z.infer<typeof LiteralSourceSchema>;
export type SequenceSource = z.infer<typeof SequenceSourceSchema>;
export type SignalSource = z.infer<typeof SignalSourceSchema>;
export type RefSource = z.infer<typeof RefSourceSchema>;
