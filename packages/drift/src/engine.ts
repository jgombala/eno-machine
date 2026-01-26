/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import type { Logger } from 'pino';
import { Pattern, Time, Span, CompileContext, PatternTransform } from './types';
import * as P from './patterns/primitives';
import { MiniNotationParser } from './parser';
import { OSCClient } from './osc-client';
import type { Configuration, Layer, Stack } from './schema';
import { resolveChordToken } from './music/harmony';
import { parseNoteToken } from './music/notes';

interface ActivePattern {
  id: number;
  pattern: Pattern<unknown>;
  params: Record<string, unknown>;
  paramPatterns: Record<string, Pattern<unknown>>;
  instrument?: string;
  instrumentPattern?: Pattern<unknown>;
}

/**
 * Main Drift pattern engine
 * Compiles JSON configurations into executable patterns
 */
export class DriftEngine {
  private activePatterns: ActivePattern[] = [];
  private parser = new MiniNotationParser();
  private definitions: Map<string, any> = new Map();
  private synthDefs: Set<string> = new Set();
  private gmMap: Record<string, string> | null = null;
  private cps = 1;
  private nextPatternId = 1;
  private emittedEvents: Map<string, Time> = new Map();
  private lastTickCycle: Time | null = null;
  private scheduleAt: ((cycle: Time) => number) | null = null;

  constructor(
    private oscClient: OSCClient,
    private logger: Logger
  ) {}

  /**
   * Load a new configuration (hot-swap)
   * @param config - Drift JSON configuration
   */
  loadConfig(config: Configuration): void {
    this.logger.info({ title: config.meta.title, version: config.meta.version }, 'Compiling configuration');
    
    const startTime = Date.now();
    this.activePatterns = [];
    this.definitions.clear();
    this.emittedEvents.clear();
    this.nextPatternId = 1;
    this.lastTickCycle = null;
    this.cps = config.meta.cps ?? this.cps;
    this.gmMap = config.gmMap ?? null;

    // Store definitions
    if (config.definitions) {
      for (const [name, source] of Object.entries(config.definitions)) {
        this.definitions.set(name, source);
      }
    }

    // Compile the recursive tree
    this.compileNode(config.root, {
      speed: 1,
      globalParams: {},
      transforms: [],
    });

    const compileTime = Date.now() - startTime;
    this.logger.info(
      { patternCount: this.activePatterns.length, compileTime },
      'Configuration compiled'
    );
  }

  setScheduler(scheduler: ((cycle: Time) => number) | null): void {
    this.scheduleAt = scheduler;
  }

  setSynthDefs(synths: string[]): void {
    this.synthDefs = new Set(synths);
  }

  /**
   * Recursively compile a node (stack or layer)
   */
  private compileNode(
    node: Stack | Layer,
    ctx: CompileContext
  ): void {
    if (node.type === 'stack') {
      this.compileStack(node, ctx);
    } else if (node.type === 'layer') {
      this.compileLayer(node, ctx);
    }
  }

  /**
   * Compile a stack node (recursively processes children)
   */
  private compileStack(node: Stack, ctx: CompileContext): void {
    let currentSpeed = ctx.speed;
    const currentParams = { ...ctx.globalParams };
    const currentTransforms = [...ctx.transforms];

    // Apply transformations to context
    if (node.transformations) {
      node.transformations.forEach((t: { func: string; args: unknown[] }) => {
        if (t.func === 'slow') {
          currentSpeed *= t.args[0] as number;
          return;
        }
        if (t.func === 'fast') {
          currentSpeed /= t.args[0] as number;
          return;
        }
        if (t.func === 'bank') {
          if (typeof t.args[0] === 'string') {
            currentParams.bank = t.args[0];
          }
          return;
        }
        if (t.func === 'size') {
          if (typeof t.args[0] === 'number') {
            currentParams.size = t.args[0];
          }
          return;
        }

        const transform = this.buildPatternTransform(t);
        if (transform) {
          currentTransforms.push(transform);
        }
      });
    }

    // Recursively compile children
    node.children.forEach((child: Layer | Stack) => {
      this.compileNode(child, {
        speed: currentSpeed,
        globalParams: currentParams,
        transforms: currentTransforms,
      });
    });
  }

  /**
   * Compile a pattern source into a Pattern
   */
  private compileSource(source: any): Pattern<unknown> {
    if ('pattern' in source) {
      // Legacy or sequence source
      const basePattern = this.coerceChordTokens(this.parser.parse(source.pattern));
      return this.applySourceTransforms(basePattern, source.transformations);
    }
    
    switch (source.type) {
      case 'literal':
        return P.pure(source.value);
      
      case 'sequence':
        return this.applySourceTransforms(
          this.coerceChordTokens(this.parser.parse(source.pattern)),
          source.transformations
        );
      
      case 'signal':
        return this.applySourceTransforms(this.compileSignal(source), source.transformations);
      
      case 'ref':
        return this.compileRef(source);
      
      case 'add':
        return P.add(
          this.coerceNumericPattern(this.compileSource(source.left)),
          this.coerceNumericPattern(this.compileSource(source.right))
        );
      
      case 'subtract':
        return P.subtract(
          this.coerceNumericPattern(this.compileSource(source.left)),
          this.coerceNumericPattern(this.compileSource(source.right))
        );
      
      case 'multiply':
        return P.multiply(
          this.coerceNumericPattern(this.compileSource(source.left)),
          this.coerceNumericPattern(this.compileSource(source.right))
        );
      
      case 'divide':
        return P.divide(
          this.coerceNumericPattern(this.compileSource(source.left)),
          this.coerceNumericPattern(this.compileSource(source.right))
        );
      
      case 'mod':
        return P.mod(
          this.coerceNumericPattern(this.compileSource(source.left)),
          this.coerceNumericPattern(this.compileSource(source.right))
        );
      
      case 'pow':
        return P.pow(
          this.coerceNumericPattern(this.compileSource(source.left)),
          this.coerceNumericPattern(this.compileSource(source.right))
        );
      
      default:
        throw new Error(`Unknown source type: ${source.type}`);
    }
  }

  private applySourceTransforms(
    pattern: Pattern<unknown>,
    transformations: Array<{ func: string; args: unknown[] }> | undefined
  ): Pattern<unknown> {
    if (!transformations || transformations.length === 0) {
      return pattern;
    }

    let current = pattern;
    transformations.forEach((t) => {
      const transform = this.buildPatternTransform(t);
      if (transform) {
        current = transform(current);
      }
    });

    return current;
  }

  /**
   * Compile a signal generator source
   */
  private compileSignal(source: any): Pattern<number> {
    let pattern: Pattern<number>;
    
    switch (source.signal) {
      case 'sine':
        pattern = P.sine();
        break;
      case 'saw':
        pattern = P.saw();
        break;
      case 'square':
        pattern = P.square();
        break;
      case 'tri':
        pattern = P.tri();
        break;
      case 'rand':
        pattern = P.rand();
        break;
      case 'perlin':
        pattern = P.perlin();
        break;
      default:
        throw new Error(`Unknown signal type: ${source.signal}`);
    }

    // Apply range if specified
    if (source.range) {
      const [min, max] = source.range;
      pattern = P.range(min, max, pattern);
    }

    return pattern;
  }

  /**
   * Compile a reference to a definition
   */
  private compileRef(source: any): Pattern<unknown> {
    const def = this.definitions.get(source.name);
    if (!def) {
      throw new Error(`Definition not found: ${source.name}`);
    }
    return this.compileSource(def);
  }

  private isPatternSource(value: unknown): boolean {
    if (!value || typeof value !== 'object') {
      return false;
    }
    const typeValue = (value as { type?: string }).type;
    return typeof typeValue === 'string';
  }

  private compileParams(rawParams: Record<string, unknown>): {
    params: Record<string, unknown>;
    paramPatterns: Record<string, Pattern<unknown>>;
  } {
    const params: Record<string, unknown> = {};
    const paramPatterns: Record<string, Pattern<unknown>> = {};

    Object.entries(rawParams).forEach(([key, value]) => {
      if (this.isPatternSource(value)) {
        paramPatterns[key] = this.compileSource(value);
      } else {
        params[key] = value;
      }
    });

    return { params, paramPatterns };
  }

  private compileInstrument(
    instrument: unknown
  ): { instrument?: string; instrumentPattern?: Pattern<unknown> } {
    if (typeof instrument === 'string') {
      return { instrument };
    }
    if (this.isPatternSource(instrument)) {
      return { instrumentPattern: this.compileSource(instrument) };
    }
    return {};
  }

  private buildPatternTransform(transform: { func: string; args: unknown[] }): PatternTransform | null {
    const { func, args } = transform;

    switch (func) {
      case 'slow': {
        const arg = args[0];
        if (!this.isPatternSource(arg)) {
          return (pattern) => P.slow(Number(arg), pattern);
        }
        const amountPattern = this.coerceNumberPattern(this.compileArgPattern(arg));
        const slowBy = P.patternify((amount: number, pat: Pattern<unknown>) => P.slow(amount, pat));
        return (pattern) => slowBy(amountPattern, pattern);
      }
      case 'fast': {
        const arg = args[0];
        if (!this.isPatternSource(arg)) {
          return (pattern) => P.fast(Number(arg), pattern);
        }
        const amountPattern = this.coerceNumberPattern(this.compileArgPattern(arg));
        const fastBy = P.patternify((amount: number, pat: Pattern<unknown>) => P.fast(amount, pat));
        return (pattern) => fastBy(amountPattern, pattern);
      }
      case 'late': {
        const arg = args[0];
        if (!this.isPatternSource(arg)) {
          return (pattern) => P.late(Number(arg), pattern);
        }
        const amountPattern = this.coerceNumberPattern(this.compileArgPattern(arg));
        return (pattern) => this.shiftPatternByPattern(pattern, amountPattern, 1);
      }
      case 'early': {
        const arg = args[0];
        if (!this.isPatternSource(arg)) {
          return (pattern) => P.early(Number(arg), pattern);
        }
        const amountPattern = this.coerceNumberPattern(this.compileArgPattern(arg));
        return (pattern) => this.shiftPatternByPattern(pattern, amountPattern, -1);
      }
      case 'rev': {
        return (pattern) => P.rev(pattern);
      }
      case 'mask': {
        const maskPattern = this.coerceBoolPattern(this.compileArgPattern(args[0]));
        return (pattern) => P.mask(maskPattern, pattern);
      }
      case 'struct': {
        const structPattern = this.coerceBoolPattern(this.compileArgPattern(args[0]));
        return (pattern) => P.struct(structPattern, pattern);
      }
      case 'degrade': {
        return (pattern) => P.degrade(pattern);
      }
      case 'degradeBy': {
        const amount = Number(args[0]);
        return (pattern) => P.degradeBy(amount, pattern);
      }
      case 'rarely': {
        const fn = this.buildPatternFunction(args[0]) ?? ((p) => p);
        return (pattern) => P.rarely(fn, pattern);
      }
      case 'sometimes': {
        const fn = this.buildPatternFunction(args[0]) ?? ((p) => p);
        return (pattern) => P.sometimes(fn, pattern);
      }
      case 'often': {
        const fn = this.buildPatternFunction(args[0]) ?? ((p) => p);
        return (pattern) => P.often(fn, pattern);
      }
      case 'chunk': {
        const count = Number(args[0]);
        const fn = this.buildPatternFunction(args[1]) ?? ((p) => p);
        return (pattern) => P.chunk(count, fn, pattern);
      }
      case 'segment': {
        const count = Number(args[0]);
        return (pattern) => P.segment(count, pattern);
      }
      case 'ply': {
        const count = Number(args[0]);
        return (pattern) => P.ply(count, pattern);
      }
      case 'jux': {
        const fn = this.buildPatternFunction(args[0]) ?? ((p) => p);
        return (pattern) => P.jux(fn, pattern);
      }
      case 'juxBy': {
        const amount = Number(args[0]);
        const fn = this.buildPatternFunction(args[1]) ?? ((p) => p);
        return (pattern) => P.juxBy(amount, fn, pattern);
      }
      case 'set': {
        const other = this.compileArgPattern(args[0]);
        return (pattern) => this.applySetTransform(pattern, other);
      }
      case 'mode': {
        return (pattern) => this.applyModeTransform(pattern, args[0]);
      }
      case 'anchor': {
        return (pattern) => this.applyAnchorTransform(pattern, args[0]);
      }
      case 'voicing': {
        return (pattern) => this.applyVoicingTransform(pattern);
      }
      case 'clip': {
        const threshold = this.compileArgPattern(args[0]);
        return (pattern) => this.applyClipTransform(pattern, threshold);
      }
      default:
        return null;
    }
  }

  private buildPatternFunction(spec: unknown): PatternTransform | null {
    if (!spec || typeof spec !== 'object') {
      return null;
    }
    const func = (spec as { func?: string }).func;
    if (typeof func !== 'string') {
      return null;
    }
    const args = Array.isArray((spec as { args?: unknown[] }).args) ? (spec as { args: unknown[] }).args : [];
    return this.buildPatternTransform({ func, args });
  }

  private compileArgPattern(arg: unknown): Pattern<unknown> {
    if (this.isPatternSource(arg)) {
      return this.compileSource(arg);
    }
    if (typeof arg === 'number' || typeof arg === 'string' || typeof arg === 'boolean') {
      return P.sequence([arg]);
    }
    return P.sequence([arg as unknown]);
  }

  private coerceChordTokens(pattern: Pattern<unknown>): Pattern<unknown> {
    return this.mapPatternValues(pattern, (value) => {
      if (typeof value === 'string') {
        const chord = resolveChordToken(value);
        if (chord) {
          return chord;
        }
      }
      return value;
    });
  }

  private coerceNumberPattern(pattern: Pattern<unknown>): Pattern<number> {
    return this.mapPatternValues(pattern, (value) => {
      if (Array.isArray(value)) {
        return Number(value[0] ?? 0);
      }
      if (typeof value === 'number') {
        return value;
      }
      return Number(value);
    });
  }

  private coerceNumericPattern(pattern: Pattern<unknown>): Pattern<number | number[]> {
    return this.mapPatternValues(pattern, (value) => {
      if (Array.isArray(value)) {
        return value.map((item) => Number(item));
      }
      if (typeof value === 'number') {
        return value;
      }
      return Number(value);
    });
  }

  private coerceBoolPattern(pattern: Pattern<unknown>): Pattern<boolean> {
    return this.mapPatternValues(pattern, (value) => this.valueToBool(value));
  }

  private mapPatternValues<T>(pattern: Pattern<T>, mapper: (value: T) => unknown): Pattern<unknown> {
    return (arc) =>
      pattern(arc).map((event) => ({
        ...event,
        value: mapper(event.value),
      }));
  }

  private valueToBool(value: unknown): boolean {
    if (value === null || value === undefined) {
      return false;
    }
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'number') {
      return value !== 0;
    }
    if (Array.isArray(value)) {
      return value.length > 0;
    }
    if (typeof value === 'string') {
      if (value === '0' || value === 'false' || value === '~' || value === '-') {
        return false;
      }
      return true;
    }
    return Boolean(value);
  }

  private combinePatterns(
    patternA: Pattern<unknown>,
    patternB: Pattern<unknown>,
    combine: (a: unknown, b: unknown) => unknown
  ): Pattern<unknown> {
    return (arc: Span) => {
      const eventsA = patternA(arc);
      const eventsB = patternB(arc);
      const result: typeof eventsA = [];

      for (const a of eventsA) {
        for (const b of eventsB) {
          const overlapStart = Math.max(a.part.begin, b.part.begin);
          const overlapEnd = Math.min(a.part.end, b.part.end);

          if (overlapStart < overlapEnd) {
            result.push({
              whole: {
                begin: Math.max(a.whole.begin, b.whole.begin),
                end: Math.min(a.whole.end, b.whole.end),
              },
              part: {
                begin: overlapStart,
                end: overlapEnd,
              },
              value: combine(a.value, b.value),
            });
          }
        }
      }

      return result;
    };
  }

  private applySetTransform(pattern: Pattern<unknown>, other: Pattern<unknown>): Pattern<unknown> {
    return this.combinePatterns(pattern, other, (value, otherValue) => {
      const offset = typeof value === 'number' ? value : 0;
      if (Array.isArray(otherValue)) {
        if (typeof value === 'number') {
          const length = otherValue.length;
          if (length === 0) {
            return otherValue;
          }
          const index = Math.floor(offset);
          const wrapped = ((index % length) + length) % length;
          const root = Number(otherValue[0]);
          const note = Number(otherValue[wrapped]);
          return { note, root };
        }
        return otherValue.map((n) => Number(n));
      }
      if (typeof otherValue === 'number') {
        return otherValue + offset;
      }
      return otherValue;
    });
  }

  private applyModeTransform(pattern: Pattern<unknown>, modeSpec: unknown): Pattern<unknown> {
    if (typeof modeSpec !== 'string' || !modeSpec.startsWith('root:')) {
      return pattern;
    }
    const rootName = modeSpec.replace('root:', '').trim();
    const rootMidi = parseNoteToken(rootName);
    if (rootMidi === null) {
      return pattern;
    }
    return this.mapPatternValues(pattern, (value) => {
      if (
        typeof value === 'object' &&
        value !== null &&
        'note' in value &&
        'root' in value &&
        typeof (value as { note: unknown }).note === 'number' &&
        typeof (value as { root: unknown }).root === 'number'
      ) {
        const payload = value as { note: number; root: number };
        return rootMidi + (payload.note - payload.root);
      }
      if (Array.isArray(value)) {
        if (value.length === 0) {
          return value;
        }
        const root = Number(value[0]);
        return value.map((n) => rootMidi + (Number(n) - root));
      }
      if (typeof value === 'number') {
        return rootMidi + value;
      }
      return value;
    });
  }

  private applyAnchorTransform(pattern: Pattern<unknown>, anchorSpec: unknown): Pattern<unknown> {
    if (typeof anchorSpec !== 'string') {
      return pattern;
    }
    const anchorMidi = parseNoteToken(anchorSpec);
    if (anchorMidi === null) {
      return pattern;
    }
    return this.mapPatternValues(pattern, (value) => {
      if (Array.isArray(value) && value.length > 0) {
        const numeric = value.map((v) => Number(v));
        const max = Math.max(...numeric);
        const shift = Math.floor((anchorMidi - max) / 12) * 12;
        return numeric.map((v) => v + shift);
      }
      if (typeof value === 'number') {
        if (value <= anchorMidi) {
          return value;
        }
        const shift = Math.floor((anchorMidi - value) / 12) * 12;
        return value + shift;
      }
      return value;
    });
  }

  private applyVoicingTransform(pattern: Pattern<unknown>): Pattern<unknown> {
    let lastVoicing: number[] | null = null;
    const anchor = 72;
    const score = (candidate: number[], target: number[]): number => {
      const a = [...candidate].sort((x, y) => x - y);
      const b = [...target].sort((x, y) => x - y);
      const len = Math.min(a.length, b.length);
      let total = 0;
      for (let i = 0; i < len; i += 1) {
        total += Math.abs(a[i] - b[i]);
      }
      total += Math.abs(a.length - b.length) * 12;
      return total;
    };
    const candidatesFor = (notes: number[]): number[][] => {
      const sorted = [...notes].sort((a, b) => a - b);
      const results: number[][] = [];
      for (let inv = 0; inv < sorted.length; inv += 1) {
        const inverted = [...sorted];
        for (let i = 0; i < inv; i += 1) {
          inverted[i] += 12;
        }
        inverted.sort((a, b) => a - b);
        for (let shift = -2; shift <= 2; shift += 1) {
          results.push(inverted.map((n) => n + 12 * shift));
        }
      }
      return results;
    };

    return this.mapPatternValues(pattern, (value) => {
      if (!Array.isArray(value)) {
        return value;
      }
      const numeric = value.map((v) => Number(v)).filter((v) => Number.isFinite(v));
      if (numeric.length === 0) {
        return value;
      }
      const candidates = candidatesFor(numeric);
      let selected = candidates[0];

      if (lastVoicing) {
        let bestScore = Number.POSITIVE_INFINITY;
        for (const candidate of candidates) {
          const candidateScore = score(candidate, lastVoicing);
          if (candidateScore < bestScore) {
            bestScore = candidateScore;
            selected = candidate;
          }
        }
      } else {
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const candidate of candidates) {
          const top = Math.max(...candidate);
          const distance = Math.abs(top - anchor);
          if (distance < bestDistance) {
            bestDistance = distance;
            selected = candidate;
          }
        }
      }

      lastVoicing = [...selected].sort((a, b) => a - b);
      return selected;
    });
  }

  private applyClipTransform(pattern: Pattern<unknown>, threshold: Pattern<unknown>): Pattern<unknown> {
    const numericThreshold = this.coerceNumberPattern(threshold);
    return this.combinePatterns(pattern, numericThreshold, (value, limit) => {
      const clamp = (v: number) => Math.min(v, Number(limit));
      if (Array.isArray(value)) {
        return value.map((v) => clamp(Number(v)));
      }
      if (typeof value === 'number') {
        return clamp(value);
      }
      return value;
    });
  }

  private resolveParamsForEvent(layer: ActivePattern, time: number): Record<string, unknown> {
    const resolved = { ...layer.params } as Record<string, unknown>;

    Object.entries(layer.paramPatterns).forEach(([key, pattern]) => {
      const value = this.valueAt(pattern, time);
      if (value !== undefined) {
        resolved[key] = value;
      }
    });

    return resolved;
  }

  private shiftPatternByPattern(
    pattern: Pattern<unknown>,
    offsetPattern: Pattern<number>,
    direction: 1 | -1
  ): Pattern<unknown> {
    return (arc: Span) => {
      const events = pattern(arc);
      const shifted: typeof events = [];

      events.forEach((event) => {
        const offset = this.valueAt(offsetPattern, event.whole.begin);
        const delta = typeof offset === 'number' ? offset * direction : 0;
        const whole = {
          begin: event.whole.begin + delta,
          end: event.whole.end + delta,
        };
        const part = {
          begin: event.part.begin + delta,
          end: event.part.end + delta,
        };

        if (part.end > arc.begin && part.begin < arc.end) {
          shifted.push({
            ...event,
            whole,
            part: {
              begin: Math.max(part.begin, arc.begin),
              end: Math.min(part.end, arc.end),
            },
          });
        }
      });

      return shifted;
    };
  }

  private valueAt(pattern: Pattern<unknown>, time: number): unknown {
    const arc: Span = { begin: time, end: time + 1e-6 };
    const events = pattern(arc);
    if (events.length === 0) {
      return undefined;
    }
    const match = events.find((event) => event.whole.begin <= time && event.whole.end > time);
    return match ? match.value : events[0].value;
  }

  private resolveInstrument(
    layer: ActivePattern,
    value: unknown,
    params: Record<string, unknown>,
    time: number
  ): string | undefined {
    let resolved: string | undefined;

    if (typeof params.s === 'string') {
      resolved = params.s;
    } else if (typeof params.sound === 'string') {
      resolved = params.sound;
    }

    if (!resolved && layer.instrumentPattern) {
      const instrumentValue = this.valueAt(layer.instrumentPattern, time);
      if (typeof instrumentValue === 'string') {
        resolved = instrumentValue;
      }
    }

    if (!resolved && layer.instrument) {
      resolved = layer.instrument;
    }

    if (this.isPannedValue(value)) {
      params.pan = value.pan;
      value = value.value;
    }

    if (typeof value === 'string') {
      if (value.toLowerCase() === 'x') {
        const mapped = resolved ? this.mapInstrumentName(resolved) : resolved;
        return mapped ? this.splitSampleName(mapped, params) : mapped;
      }
      const mappedValue = this.mapInstrumentName(value);
      return this.splitSampleName(mappedValue, params);
    }

    if (!resolved) {
      return resolved;
    }
    const mapped = this.mapInstrumentName(resolved);
    return mapped ? this.splitSampleName(mapped, params) : mapped;
  }

  private mapInstrumentName(name: string): string {
    if (!this.gmMap) {
      return name;
    }
    const [base, ...rest] = name.split(':');
    const mapped = this.gmMap[base] ?? base;
    if (rest.length === 0) {
      return mapped;
    }
    return `${mapped}:${rest.join(':')}`;
  }

  private isSynth(name: string | undefined): boolean {
    if (!name) {
      return false;
    }
    return this.synthDefs.has(name);
  }

  private splitSampleName(sample: string, params: Record<string, unknown>): string {
    const parts = sample.split(':');
    if (parts.length < 2) {
      return sample;
    }

    const indexToken = parts[parts.length - 1];
    const indexValue = Number(indexToken);
    if (!Number.isNaN(indexValue) && params.n === undefined) {
      params.n = indexValue;
      return parts.slice(0, -1).join(':');
    }

    return sample;
  }

  private normalizeTriggerValue(value: unknown): number | number[] | undefined {
    if (this.isPannedValue(value)) {
      value = value.value;
    }
    if (Array.isArray(value)) {
      return value.map((v) => Number(v));
    }
    if (typeof value === 'number') {
      return value;
    }
    return undefined;
  }

  private emitEvent(
    sample: string | undefined,
    note: number | undefined,
    params: Record<string, unknown>,
    time?: number
  ): void {
    const payload: Record<string, unknown> = { ...params };

    if (sample) {
      payload.s = sample;
    }
    if (note !== undefined && payload.n === undefined) {
      payload.n = note;
    }

    if (this.scheduleAt && typeof time === 'number') {
      this.oscClient.playAt(payload, this.scheduleAt(time));
    } else {
      this.oscClient.play(payload);
    }
    this.logger.debug({ sample, note, params: payload }, 'Triggered event');
  }

  private isPannedValue(value: unknown): value is { value: unknown; pan: number } {
    return (
      typeof value === 'object' &&
      value !== null &&
      'value' in value &&
      'pan' in value &&
      typeof (value as { pan: unknown }).pan === 'number'
    );
  }

  /**
   * Compile a layer node (creates an active pattern)
   */
  private compileLayer(node: Layer, ctx: CompileContext): void {
    // Compile the source pattern
    let pattern: Pattern<unknown> = this.compileSource(node.source);

    // Apply accumulated speed
    if (ctx.speed !== 1) {
      pattern = P.slow(ctx.speed, pattern);
    }

    // Apply stack-level transforms first
    ctx.transforms.forEach((transform) => {
      pattern = transform(pattern);
    });

    // Apply layer-specific transformations
    if (node.transformations) {
      node.transformations.forEach((t) => {
        const transform = this.buildPatternTransform(t);
        if (transform) {
          pattern = transform(pattern);
        }
      });
    }

    const { params, paramPatterns } = this.compileParams({
      ...ctx.globalParams,
      ...node.params,
    });

    const instrumentInfo = this.compileInstrument(node.instrument);

    // Register the pattern
    this.activePatterns.push({
      id: this.nextPatternId++,
      pattern,
      params,
      paramPatterns,
      instrument: instrumentInfo.instrument,
      instrumentPattern: instrumentInfo.instrumentPattern,
    });
  }

  /**
   * Tick function called by the clock
   * Queries all patterns and sends OSC messages
   */
  tick(now: Time, lookahead: Time): void {
    if (this.lastTickCycle === null) {
      this.lastTickCycle = now;
    }
    const arc: Span = { begin: this.lastTickCycle, end: now + lookahead };
    this.pruneEmittedEvents(arc.begin);

    for (const layer of this.activePatterns) {
      const events = layer.pattern(arc);
      for (const e of events) {
        // Only trigger events that start within this window
        if (e.whole.begin >= arc.begin && e.whole.begin < arc.end) {
          const eventKey = this.buildEventKey(layer.id, e);
          if (this.emittedEvents.has(eventKey)) {
            continue;
          }
          this.emittedEvents.set(eventKey, e.whole.end);
          const resolvedParams = this.resolveParamsForEvent(layer, e.whole.begin);
          this.trigger(e.value, layer, resolvedParams, e.whole.begin, e.whole.end);
        }
      }
    }
    this.lastTickCycle = now;
  }

  /**
   * Send an OSC message to SuperDirt
   */
  private trigger(
    value: unknown,
    layer: ActivePattern,
    params: Record<string, unknown>,
    time: number,
    endTime: number
  ): void {
    const baseParams = { ...params } as Record<string, unknown>;
    if (baseParams.cps === undefined) {
      baseParams.cps = this.cps;
    }
    if (baseParams.cycle === undefined) {
      baseParams.cycle = time;
    }
    if (baseParams.delta === undefined) {
      baseParams.delta = endTime - time;
    }
    if (baseParams.orbit === undefined) {
      baseParams.orbit = 0;
    }
    const resolvedInstrument = this.resolveInstrument(layer, value, baseParams, time);
    const normalized = this.normalizeTriggerValue(value);
    const isSynth = this.isSynth(resolvedInstrument);

    if (Array.isArray(normalized)) {
      const noteOverride =
        (Array.isArray(baseParams.note) && baseParams.note) ||
        (Array.isArray(baseParams.midinote) && baseParams.midinote) ||
        (Array.isArray(baseParams.n) && baseParams.n);

      if (noteOverride) {
        const overrideParams = { ...baseParams };
        delete overrideParams.n;
        delete overrideParams.note;
        delete overrideParams.midinote;
        noteOverride.forEach((note) => {
          const noteParams = { ...overrideParams };
          if (isSynth) {
            noteParams.note = Number(note);
            if (noteParams.freq === undefined) {
              noteParams.freq = 440 * Math.pow(2, (Number(note) - 69) / 12);
            }
          } else {
            noteParams.n = Number(note);
          }
          this.emitEvent(resolvedInstrument, undefined, noteParams, time);
        });
        return;
      }

      if (baseParams.n !== undefined || baseParams.note !== undefined || baseParams.midinote !== undefined) {
        this.emitEvent(resolvedInstrument, undefined, baseParams, time);
        return;
      }
      normalized.forEach((note) => {
        const noteParams = { ...baseParams };
        if (isSynth) {
          noteParams.note = note;
          if (noteParams.freq === undefined) {
            noteParams.freq = 440 * Math.pow(2, (note - 69) / 12);
          }
        } else {
          noteParams.n = note;
        }
        this.emitEvent(resolvedInstrument, undefined, noteParams, time);
      });
      return;
    }

    if (typeof normalized === 'number' && isSynth) {
      if (baseParams.note === undefined && baseParams.midinote === undefined && baseParams.n === undefined) {
        const noteParams = { ...baseParams, note: normalized };
        if (noteParams.freq === undefined) {
          noteParams.freq = 440 * Math.pow(2, (normalized - 69) / 12);
        }
        this.emitEvent(resolvedInstrument, undefined, noteParams, time);
        return;
      }
    }

    this.emitEvent(resolvedInstrument, normalized, baseParams, time);
  }

  /**
   * Get engine statistics
   */
  getStats(): { activePatterns: number } {
    return {
      activePatterns: this.activePatterns.length,
    };
  }

  private pruneEmittedEvents(now: Time): void {
    for (const [key, end] of this.emittedEvents) {
      if (end <= now) {
        this.emittedEvents.delete(key);
      }
    }
  }

  private buildEventKey(layerId: number, event: { whole: Span; value: unknown }): string {
    const valueKey = this.valueToKey(event.value);
    return `${layerId}|${event.whole.begin}|${event.whole.end}|${valueKey}`;
  }

  private valueToKey(value: unknown): string {
    if (value === null || value === undefined) {
      return String(value);
    }
    if (Array.isArray(value)) {
      return `[${value.map((entry) => this.valueToKey(entry)).join(',')}]`;
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  }
}
