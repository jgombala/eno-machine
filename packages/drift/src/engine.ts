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
import { renderVoicing } from './music/voicings';
import fs from 'fs';
import util from 'node:util';
import fxProfiles from './config/fx-profiles.json';
import gainProfiles from './config/gain-profiles.json';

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
  private defaultInstrument: string | null = null;
  private fxDefaults: { room?: Record<string, unknown>; phaser?: Record<string, unknown> } | null = null;
  private fxProfile: string | null = null;
  private fxProfileMap: Record<string, { room?: Record<string, unknown>; phaser?: Record<string, unknown> }> =
    fxProfiles;
  private gainProfile: string | null = null;
  private gainProfileMap: Record<string, { curve?: string; masterGain?: number }> = gainProfiles;
  private gainDefaults: { curve?: string; masterGain?: number } | null = null;
  private traceVoicing = false;
  private traceEvents = false;
  private traceTiming = false;
  private traceFile: string | null = null;
  private traceOscFile: string | null = null;
  private cps = 1;
  private nextPatternId = 1;
  private emittedEvents: Map<string, Time> = new Map();
  private lastTickCycle: Time | null = null;
  private scheduleAt: ((cycle: Time) => number) | null = null;
  private sampleNoteMap: Map<string, number[]> = new Map();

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
    this.defaultInstrument = config.meta.defaultInstrument ?? 'default';
    this.fxProfile = config.fxProfile ?? null;
    this.gainProfile = config.gainProfile ?? null;
    this.gainDefaults = config.gainDefaults ?? null;
    this.fxDefaults = config.fxDefaults ?? null;
    this.traceVoicing = config.meta.traceVoicing ?? false;
    this.traceEvents = config.meta.traceEvents ?? false;
    this.traceTiming = config.meta.traceTiming ?? false;
    this.traceFile = config.meta.traceFile ?? null;
    this.traceOscFile = config.meta.traceOscFile ?? null;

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

  setSampleNoteMap(map: Record<string, number[]>): void {
    const entries: [string, number[]][] = Object.entries(map).map(([name, notes]) => [
      name,
      [...notes].sort((a, b) => a - b),
    ]);
    this.sampleNoteMap = new Map<string, number[]>(entries);
  }

  resetCycleStart(): void {
    this.lastTickCycle = 0;
    this.emittedEvents.clear();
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
          this.coerceNumericPattern(this.coerceChordTokens(this.compileSource(source.left))),
          this.coerceNumericPattern(this.coerceChordTokens(this.compileSource(source.right)))
        );
      
      case 'subtract':
        return P.subtract(
          this.coerceNumericPattern(this.coerceChordTokens(this.compileSource(source.left))),
          this.coerceNumericPattern(this.coerceChordTokens(this.compileSource(source.right)))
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
        return (pattern) => P.chunk(P.sequence([count]), fn, pattern);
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
      case 'dict':
      case 'dictionary': {
        return (pattern) => this.applyDictTransform(pattern, args[0]);
      }
      case 'offset': {
        return (pattern) => this.applyOffsetTransform(pattern, args[0]);
      }
      case 'voicing': {
        return (pattern) => this.applyVoicingTransform(pattern);
      }
      case 'n': {
        const nPattern = this.coerceNumericPattern(this.compileArgPattern(args[0]));
        return (pattern) => this.applyChordNTransform(pattern, nPattern);
      }
      case 'clip': {
        const threshold = this.compileArgPattern(args[0]);
        return (pattern) => this.applyClipTransform(pattern, threshold);
      }
      case 'room':
      case 'shape':
      case 'delay':
      case 'delaytime':
      case 'delayfeedback': {
        const controlPattern = this.compileArgPattern(args[0]);
        return (pattern) => this.applyControlTransform(pattern, func, controlPattern);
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
    return this.mapPatternValues<unknown, number>(pattern, (value) => {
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
    return this.mapPatternValues<unknown, number | number[]>(pattern, (value) => {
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
    return this.mapPatternValues<unknown, boolean>(pattern, (value) => this.valueToBool(value));
  }

  private coerceNSpec(value: unknown): number | number[] | undefined {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((entry) => Number(entry));
    }
    return undefined;
  }

  private mapPatternValues<T, R>(pattern: Pattern<T>, mapper: (value: T) => R): Pattern<R> {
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
      let chordSymbol: string | undefined;
      let chordNotes: number[] | null = null;
      let chordMeta: Record<string, unknown> | null = null;

      if (typeof otherValue === 'string') {
        const chord = resolveChordToken(otherValue);
        if (chord) {
          chordSymbol = otherValue;
          chordNotes = chord.map((n) => Number(n));
        }
      }

      if (typeof otherValue === 'object' && otherValue !== null && 'chord' in otherValue) {
        chordMeta = otherValue as Record<string, unknown>;
        const chordValue = (otherValue as { chord?: unknown }).chord;
        if (typeof chordValue === 'string') {
          const chord = resolveChordToken(chordValue);
          if (chord) {
            chordSymbol = chordValue;
            chordNotes = chord.map((n) => Number(n));
          }
        } else if (Array.isArray(chordValue)) {
          chordNotes = chordValue.map((n) => Number(n));
        }
      }

      if (Array.isArray(otherValue)) {
        chordNotes = otherValue.map((n) => Number(n));
      }

      const offset = typeof value === 'number' ? value : 0;
      if (chordNotes) {
        const payload: Record<string, unknown> = {
          ...(chordMeta ?? {}),
          chord: chordNotes,
        };
        if (chordSymbol) {
          payload.chordSymbol = chordSymbol;
        }
        if (typeof value === 'number') {
          payload.n = offset;
        }
        return payload;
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
      throw new Error(`Invalid mode root anchor "${modeSpec}"`);
    }
    return this.mapPatternValues(pattern, (value) => {
      if (typeof value === 'object' && value !== null) {
        const obj = value as Record<string, unknown>;
        if (Array.isArray(obj.chord)) {
          return { ...obj, chord: obj.chord.map((n) => Number(n)), mode: 'root', anchor: rootMidi };
        }
        if (typeof obj.chord === 'string') {
          const chord = resolveChordToken(obj.chord);
          if (!chord) {
            throw new Error(`Unknown chord "${obj.chord}" for mode "${modeSpec}"`);
          }
          return {
            ...obj,
            chord: chord.map((n) => Number(n)),
            chordSymbol: obj.chord,
            mode: 'root',
            anchor: rootMidi,
          };
        }
      }
      if (Array.isArray(value)) {
        return { chord: value.map((n) => Number(n)), mode: 'root', anchor: rootMidi };
      }
      if (typeof value === 'string') {
        const chord = resolveChordToken(value);
        if (!chord) {
          throw new Error(`Unknown chord "${value}" for mode "${modeSpec}"`);
        }
        return { chord: chord.map((n) => Number(n)), chordSymbol: value, mode: 'root', anchor: rootMidi };
      }
      throw new Error(`mode("${modeSpec}") requires a chord context`);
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
      if (Array.isArray(value)) {
        return { chord: value.map((v) => Number(v)), anchor: anchorSpec };
      }
      if (typeof value === 'object' && value !== null) {
        return { ...(value as Record<string, unknown>), anchor: anchorSpec };
      }
      return value;
    });
  }

  private applyDictTransform(pattern: Pattern<unknown>, dictSpec: unknown): Pattern<unknown> {
    if (typeof dictSpec !== 'string') {
      return pattern;
    }
    return this.mapPatternValues(pattern, (value) => {
      if (Array.isArray(value)) {
        return { chord: value.map((v) => Number(v)), dict: dictSpec };
      }
      if (typeof value === 'string') {
        return { chord: value, chordSymbol: value, dict: dictSpec };
      }
      if (typeof value === 'object' && value !== null) {
        return { ...(value as Record<string, unknown>), dict: dictSpec };
      }
      return value;
    });
  }

  private applyOffsetTransform(pattern: Pattern<unknown>, offsetSpec: unknown): Pattern<unknown> {
    if (typeof offsetSpec === 'number' && Number.isFinite(offsetSpec)) {
      return this.mapPatternValues(pattern, (value) => {
        const offsetValue = Number(offsetSpec);
        if (typeof value === 'number') {
          return value + offsetValue;
        }
        if (Array.isArray(value)) {
          return value.map((n) => Number(n) + offsetValue);
        }
        if (typeof value === 'string') {
          const chord = resolveChordToken(value);
          if (chord) {
            return { chord: chord.map((n) => n + offsetValue), chordSymbol: value };
          }
          const numeric = Number(value);
          return Number.isFinite(numeric) ? numeric + offsetValue : value;
        }
        if (typeof value === 'object' && value !== null) {
          const obj = value as Record<string, unknown>;
          if (Array.isArray(obj.chord)) {
            return {
              ...obj,
              chord: obj.chord.map((n) => Number(n) + offsetValue),
            };
          }
          if (typeof obj.chord === 'string') {
            const chord = resolveChordToken(obj.chord);
            if (chord) {
              return {
                ...obj,
                chord: chord.map((n) => n + offsetValue),
                chordSymbol: obj.chord,
              };
            }
          }
        }
        return value;
      });
    }

    const offsetPattern = this.coerceNumberPattern(this.compileArgPattern(offsetSpec));
    return this.combinePatterns(pattern, offsetPattern, (value, offset) => {
      const offsetValue = Number(offset);
      if (!Number.isFinite(offsetValue)) {
        return value;
      }
      if (typeof value === 'number') {
        return value + offsetValue;
      }
      if (Array.isArray(value)) {
        return value.map((n) => Number(n) + offsetValue);
      }
      if (typeof value === 'string') {
        const chord = resolveChordToken(value);
        if (chord) {
          return { chord: chord.map((n) => n + offsetValue), chordSymbol: value };
        }
        const numeric = Number(value);
        return Number.isFinite(numeric) ? numeric + offsetValue : value;
      }
      if (typeof value === 'object' && value !== null) {
        const obj = value as Record<string, unknown>;
        if (Array.isArray(obj.chord)) {
          return {
            ...obj,
            chord: obj.chord.map((n) => Number(n) + offsetValue),
          };
        }
        if (typeof obj.chord === 'string') {
          const chord = resolveChordToken(obj.chord);
          if (chord) {
            return {
              ...obj,
              chord: chord.map((n) => n + offsetValue),
              chordSymbol: obj.chord,
            };
          }
        }
      }
      return value;
    });
  }

  private applyVoicingTransform(pattern: Pattern<unknown>): Pattern<unknown> {
    let lastVoicing: number[] | null = null;
    const defaultAnchor = 72;

    const toChordNotes = (value: unknown): { chord: number[] | null; meta: Record<string, unknown> } => {
      if (Array.isArray(value)) {
        return { chord: value.map((v) => Number(v)), meta: {} };
      }
      if (typeof value === 'string') {
        const chord = resolveChordToken(value);
        return { chord, meta: { chord: value } };
      }
      if (typeof value === 'object' && value !== null) {
        const obj = value as Record<string, unknown>;
        if (Array.isArray(obj.chord)) {
          return { chord: obj.chord.map((v) => Number(v)), meta: obj };
        }
        if (typeof obj.chord === 'string') {
          const chord = resolveChordToken(obj.chord);
          return { chord, meta: obj };
        }
      }
      return { chord: null, meta: {} };
    };

    const scaleStep = (notes: number[], step: number, octaves = 1): number => {
      const len = notes.length;
      if (len === 0) return 0;
      const octaveOffset = Math.floor(step / len) * 12 * octaves;
      const index = ((step % len) + len) % len;
      return notes[index] + octaveOffset;
    };

    const buildCandidates = (notes: number[]): number[][] => {
      const sorted = [...notes].sort((a, b) => a - b);
      const candidates: number[][] = [];
      for (let inv = 0; inv < sorted.length; inv += 1) {
        const inverted = [...sorted];
        for (let i = 0; i < inv; i += 1) {
          inverted[i] += 12;
        }
        inverted.sort((a, b) => a - b);
        for (let shift = -2; shift <= 2; shift += 1) {
          candidates.push(inverted.map((n) => n + shift * 12));
        }
      }
      return candidates;
    };

    const chordAnchor = (anchorSpec?: unknown): number => {
      if (typeof anchorSpec === 'number' && Number.isFinite(anchorSpec)) {
        return anchorSpec;
      }
      if (typeof anchorSpec === 'string') {
        const parsed = parseNoteToken(anchorSpec);
        if (parsed !== null) return parsed;
      }
      return defaultAnchor;
    };

    const candidateScore = (candidate: number[], target: number[]): number => {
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

    const alignToAnchor = (candidate: number[], anchor: number, mode: string): number[] => {
      const sorted = [...candidate].sort((a, b) => a - b);
      let best = sorted;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let shift = -4; shift <= 4; shift += 1) {
        const shifted = sorted.map((n) => n + shift * 12);
        const shiftedTop = Math.max(...shifted);
        const shiftedBottom = Math.min(...shifted);
        if (mode === 'above' && shiftedBottom < anchor) {
          continue;
        }
        if ((mode === 'below' || mode === 'duck') && shiftedTop > anchor) {
          continue;
        }
        const target = mode === 'above' ? shiftedBottom : shiftedTop;
        const distance = Math.abs(anchor - target);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = shifted;
        }
      }
      if (bestDistance === Number.POSITIVE_INFINITY) {
        return mode === 'above' ? sorted.map((n) => n + 12) : sorted.map((n) => n - 12);
      }
      return best;
    };

    return this.mapPatternValues(pattern, (value) => {
      const { chord, meta } = toChordNotes(value);
      if (!chord || chord.length === 0) {
        return value;
      }

      const anchor = chordAnchor(meta.anchor);
      const mode = typeof meta.mode === 'string' ? meta.mode : 'below';
      const offset = typeof meta.offset === 'number' ? meta.offset : 0;
      const octaves = typeof meta.octaves === 'number' ? meta.octaves : 1;
      const nSpec = this.coerceNSpec(meta.n);
      if (mode === 'root' && meta.anchor === undefined) {
        throw new Error('mode("root") requires an anchor note');
      }

      const dictName =
        typeof meta.dict === 'string'
          ? meta.dict
          : typeof meta.dictionary === 'string'
            ? meta.dictionary
            : undefined;
      const chordSymbol =
        typeof meta.chordSymbol === 'string'
          ? meta.chordSymbol
          : typeof meta.chord === 'string'
            ? meta.chord
            : undefined;
      if (dictName) {
        const rendered = renderVoicing({
          dictName,
          chordSymbol,
          chordNotes: chord,
          anchorMidi: anchor,
          mode,
          offset,
          n: nSpec,
          octaves,
        });
        if (!rendered) {
          throw new Error(`Unknown chord "${chordSymbol ?? chord.join(',')}" for dict "${dictName}"`);
        }
        const trace = {
          chordSymbol: chordSymbol ?? null,
          chordNotes: chord,
          dict: dictName,
          anchor,
          mode,
          offset,
          n: nSpec ?? null,
          octaves,
          rendered,
        };
        if (this.traceVoicing) {
          this.logger.info(trace, 'Voicing resolved');
        }
        lastVoicing = [...rendered].sort((a, b) => a - b);
        if (this.traceEvents) {
          return { value: rendered, _trace: trace };
        }
        return rendered;
      }

      const dictCandidates = null;
      const candidates = dictCandidates ?? buildCandidates(chord);
      const index = ((Math.floor(offset) % candidates.length) + candidates.length) % candidates.length;
      const ordered = candidates.slice(index).concat(candidates.slice(0, index));

      let selected = ordered[0];
      let bestDistance = Number.POSITIVE_INFINITY;
      let bestLeading = Number.POSITIVE_INFINITY;
      for (const candidate of ordered) {
        const aligned = alignToAnchor(candidate, anchor, mode);
        const sorted = [...aligned].sort((a, b) => a - b);
        const top = sorted[sorted.length - 1];
        const bottom = sorted[0];
        const target = mode === 'above' ? bottom : top;
        const distance = Math.abs(anchor - target);
        const leadingScore = lastVoicing ? candidateScore(aligned, lastVoicing) : 0;

        if (
          distance < bestDistance ||
          (distance === bestDistance && leadingScore < bestLeading)
        ) {
          bestDistance = distance;
          bestLeading = leadingScore;
          selected = aligned;
        }
      }

      if (mode === 'duck') {
        selected = selected.filter((note) => note !== anchor);
      }

      lastVoicing = [...selected].sort((a, b) => a - b);
      const voicingNotes = lastVoicing.length > 0 ? lastVoicing : selected;

      if (typeof nSpec === 'number') {
        return [scaleStep(voicingNotes, nSpec, octaves)];
      }
      if (Array.isArray(nSpec)) {
        return nSpec.map((entry) => scaleStep(voicingNotes, Number(entry), octaves));
      }

      return selected;
    });
  }

  private applyChordNTransform(pattern: Pattern<unknown>, nPattern: Pattern<number | number[]>): Pattern<unknown> {
    return this.combinePatterns(pattern, nPattern, (value, nValue) => {
      const nPayload = Array.isArray(nValue) ? nValue.map((v) => Number(v)) : Number(nValue);
      if (Array.isArray(value)) {
        return { chord: value.map((v) => Number(v)), n: nPayload };
      }
      if (typeof value === 'string') {
        const chord = resolveChordToken(value);
        if (chord) {
          return { chord, n: nPayload, chordSymbol: value };
        }
        return value;
      }
      if (typeof value === 'object' && value !== null) {
        const obj = value as Record<string, unknown>;
        if (Array.isArray(obj.chord)) {
          return { ...obj, chord: obj.chord.map((v) => Number(v)), n: nPayload };
        }
        if (typeof obj.chord === 'string') {
          const chord = resolveChordToken(obj.chord);
          if (chord) {
            return { ...obj, chord, n: nPayload, chordSymbol: obj.chord };
          }
        }
      }
      return value;
    });
  }

  private applyClipTransform(pattern: Pattern<unknown>, threshold: Pattern<unknown>): Pattern<unknown> {
    const numericThreshold = this.coerceNumberPattern(threshold);
    return (arc: Span) => {
      const events = pattern(arc);
      return events.map((event) => {
        const clipValue = this.valueAt(numericThreshold, event.whole.begin);
        if (clipValue === undefined) {
          return event;
        }
        const clipNumeric = Number(clipValue);
        if (!Number.isFinite(clipNumeric)) {
          return event;
        }
        const value = event.value;
        const existingControls =
          value && typeof value === 'object' && !Array.isArray(value)
            ? (value as Record<string, unknown>)._controls
            : null;
        const controls =
          existingControls && typeof existingControls === 'object' && !Array.isArray(existingControls)
            ? { ...(existingControls as Record<string, unknown>), clip: clipNumeric }
            : { clip: clipNumeric };
        const wrapped =
          value && typeof value === 'object' && !Array.isArray(value) && 'value' in value
            ? { ...(value as Record<string, unknown>), _controls: controls }
            : { value, _controls: controls };
        return { ...event, value: wrapped };
      });
    };
  }

  private applyControlTransform(
    pattern: Pattern<unknown>,
    controlName: string,
    controlPattern: Pattern<unknown>
  ): Pattern<unknown> {
    return (arc: Span) => {
      const events = pattern(arc);
      return events.map((event) => {
        const controlValue = this.valueAt(controlPattern, event.whole.begin);
        if (controlValue === undefined) {
          return event;
        }
        const value = event.value;
        const existingControls =
          value && typeof value === 'object' && !Array.isArray(value)
            ? (value as Record<string, unknown>)._controls
            : null;
        const controls =
          existingControls && typeof existingControls === 'object' && !Array.isArray(existingControls)
            ? { ...(existingControls as Record<string, unknown>), [controlName]: controlValue }
            : { [controlName]: controlValue };
        const wrapped =
          value && typeof value === 'object' && !Array.isArray(value) && 'value' in value
            ? { ...(value as Record<string, unknown>), _controls: controls }
            : { value, _controls: controls };
        return { ...event, value: wrapped };
      });
    };
  }

  private resolveParamsForEvent(layer: ActivePattern, time: number): Record<string, unknown> {
    const resolved = { ...layer.params } as Record<string, unknown>;

    Object.entries(layer.paramPatterns).forEach(([key, pattern]) => {
      const value = this.valueAt(pattern, time);
      if (value !== undefined) {
        resolved[key] = value;
      }
    });

    this.applyFxDefaults(resolved);

    return resolved;
  }

  private applyFxDefaults(params: Record<string, unknown>): void {
    const profileDefaults = this.getFxProfileDefaults();
    if (!profileDefaults && !this.fxDefaults) {
      return;
    }

    if (params.room !== undefined) {
      const roomDefaults = {
        ...(profileDefaults?.room ?? {}),
        ...(this.fxDefaults?.room ?? {}),
      };
      Object.entries(roomDefaults).forEach(([key, value]) => {
        if (params[key] === undefined) {
          params[key] = value;
        }
      });
    }

    const hasPhaserControl =
      params.phaser !== undefined ||
      params.phaserrate !== undefined ||
      params.phaserdepth !== undefined ||
      params.phasercenter !== undefined ||
      params.phasersweep !== undefined;

    if (hasPhaserControl) {
      const phaserDefaults = {
        ...(profileDefaults?.phaser ?? {}),
        ...(this.fxDefaults?.phaser ?? {}),
      };
      Object.entries(phaserDefaults).forEach(([key, value]) => {
        if (params[key] === undefined) {
          params[key] = value;
        }
      });
    }
  }

  private getFxProfileDefaults(): { room?: Record<string, unknown>; phaser?: Record<string, unknown> } | null {
    if (!this.fxProfile) {
      return null;
    }
    return this.fxProfileMap[this.fxProfile] ?? null;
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

    if (!resolved && this.defaultInstrument) {
      resolved = this.defaultInstrument;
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
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      if (Array.isArray(obj.chord)) {
        const chord = obj.chord.map((entry) => Number(entry));
        const anchor =
          typeof obj.anchor === 'number' && Number.isFinite(obj.anchor) ? obj.anchor : undefined;
        if (
          obj.mode === 'root' &&
          anchor !== undefined
        ) {
          const base = chord.length > 0 ? Math.min(...chord) : 0;
          const shifted = chord.map((note) => note + anchor - base);
          if (typeof obj.n === 'number' && Number.isFinite(obj.n)) {
            const index = ((Math.trunc(obj.n) % shifted.length) + shifted.length) % shifted.length;
            return shifted[index];
          }
          if (Array.isArray(obj.n)) {
            return obj.n.map((entry) => {
              const index = ((Math.trunc(Number(entry)) % shifted.length) + shifted.length) % shifted.length;
              return shifted[index];
            });
          }
          return shifted;
        }
        if (typeof obj.n === 'number' && Number.isFinite(obj.n)) {
          const index = ((Math.trunc(obj.n) % chord.length) + chord.length) % chord.length;
          return chord[index];
        }
        if (Array.isArray(obj.n)) {
          return obj.n.map((entry) => {
            const index = ((Math.trunc(Number(entry)) % chord.length) + chord.length) % chord.length;
            return chord[index];
          });
        }
        return chord;
      }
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

    this.normalizeFxParams(payload);

    if (sample) {
      payload.s = sample;
    }
    if (note !== undefined && payload.n === undefined) {
      payload.n = note;
    }

    this.traceOscEvent(payload);

    if (this.scheduleAt && typeof time === 'number') {
      this.oscClient.playAt(payload, this.scheduleAt(time));
    } else {
      this.oscClient.play(payload);
    }
    this.logger.debug({ sample, note, params: payload }, 'Triggered event');
  }

  private normalizeFxParams(params: Record<string, unknown>): void {
    this.applyGainProfile(params);

    // Normalize known aliases to a single emitted control family.
    if (params.fm === undefined && params.fmi !== undefined) {
      params.fm = params.fmi;
    }
    if (params.lpf === undefined && params.cutoff !== undefined) {
      params.lpf = params.cutoff;
    }
    if (params.lpq === undefined && params.resonance !== undefined) {
      params.lpq = params.resonance;
    }
    delete params.fmi;
    delete params.cutoff;
    delete params.resonance;

    if (typeof params.phaser === 'number' && params.phaserrate === undefined) {
      params.phaserrate = params.phaser;
    }
    delete params.phaser;

    if (params.roomsize !== undefined && params.size === undefined) {
      params.size = params.roomsize;
      delete params.roomsize;
    }
  }

  private hasSampleNoteMap(sample: string, bank?: string): boolean {
    if (bank && this.sampleNoteMap.has(`${bank}_${sample}`)) {
      return true;
    }
    return this.sampleNoteMap.has(sample);
  }

  private traceOscEvent(payload: Record<string, unknown>): void {
    if (!this.traceOscFile) {
      return;
    }

    const oscArray: unknown[] = [];
    const used = new Set<string>();

    const pushPair = (key: string, value: unknown, alias?: string) => {
      const outKey = alias ?? key;
      oscArray.push(outKey, value);
      used.add(key);
      if (alias && alias !== key) {
        used.add(alias);
      }
    };

    const preferred = ['cps', 'cycle', 'delta', 'note', 'n', 'clip', 'room', 'shape', 'delay', 's'];
    for (const key of preferred) {
      if (key === 'note' && payload.note !== undefined) {
        pushPair('note', payload.note);
        continue;
      }
      if (key === 'n' && payload.n !== undefined && !used.has('note')) {
        pushPair('n', payload.n, 'note');
        continue;
      }
      if (payload[key] !== undefined && !used.has(key)) {
        pushPair(key, payload[key]);
      }
    }

    for (const [key, value] of Object.entries(payload)) {
      if (value === undefined) {
        continue;
      }
      if (used.has(key)) {
        continue;
      }
      if (key === 'n' && used.has('note')) {
        continue;
      }
      pushPair(key, value);
    }

    const formatted = util.inspect(oscArray, { breakLength: Infinity, compact: true });
    const line = `received: /dirt/play ${formatted}`;
    fs.appendFileSync(this.traceOscFile, `${line}\n`, 'utf8');
    this.traceOscDiagnostics(payload);
  }

  private traceOscDiagnostics(payload: Record<string, unknown>): void {
    if (!this.traceOscFile) {
      return;
    }
    const fmt = (key: string): string => {
      const value = payload[key];
      if (value === undefined) {
        return `${key}=-`;
      }
      if (typeof value === 'number') {
        return `${key}=${Number(value.toFixed(6))}`;
      }
      return `${key}=${String(value)}`;
    };

    const line = [
      'fxdiag:',
      fmt('cycle'),
      fmt('delta'),
      fmt('orbit'),
      fmt('s'),
      fmt('note'),
      fmt('n'),
      `[room ${fmt('room')} ${fmt('size')} ${fmt('roomsize')} ${fmt('roomlp')} ${fmt('roomfade')} ${fmt('roomdim')}]`,
      `[delay ${fmt('delay')} ${fmt('delaytime')} ${fmt('delayfeedback')}]`,
      `[phaser ${fmt('phaser')} ${fmt('phaserrate')} ${fmt('phaserdepth')} ${fmt('phasercenter')} ${fmt('phasersweep')}]`,
      `[filter ${fmt('lpf')} ${fmt('lpq')} ${fmt('cutoff')} ${fmt('resonance')}]`,
      `[fm ${fmt('fm')} ${fmt('fmi')}]`,
    ].join(' ');

    fs.appendFileSync(this.traceOscFile, `${line}\n`, 'utf8');
  }

  private applyGainProfile(params: Record<string, unknown>): void {
    const profile = this.resolveGainProfile();
    if (!profile) {
      return;
    }
    const baseGain =
      typeof params.gain === 'number' && Number.isFinite(params.gain) ? params.gain : 1;
    let mapped = baseGain;
    switch (profile.curve) {
      case 'sqrt':
        mapped = Math.sqrt(Math.max(0, baseGain));
        break;
      case 'pow2':
        mapped = Math.pow(Math.max(0, baseGain), 2);
        break;
      case 'pow4':
        mapped = Math.pow(Math.max(0, baseGain), 4);
        break;
      case 'linear':
      default:
        mapped = baseGain;
        break;
    }
    if (typeof profile.masterGain === 'number' && Number.isFinite(profile.masterGain)) {
      mapped *= profile.masterGain;
    }
    params.gain = mapped;
  }

  private resolveGainProfile(): { curve?: string; masterGain?: number } | null {
    if (this.gainProfile && this.gainProfileMap[this.gainProfile]) {
      return this.gainProfileMap[this.gainProfile];
    }
    if (this.gainDefaults) {
      return this.gainDefaults;
    }
    return null;
  }

  private mapSampleNote(
    sample: string | undefined,
    bank: string | undefined,
    note: number
  ): { index: number; note: number } | null {
    if (!sample) {
      return null;
    }
    if (bank) {
      const bankKey = `${bank}_${sample}`;
      const bankNotes = this.sampleNoteMap.get(bankKey);
      if (bankNotes) {
        const bankIndex = bankNotes.indexOf(note);
        if (bankIndex === -1) {
          return null;
        }
        return { index: bankIndex, note };
      }
      return null;
    }
    const notes = this.sampleNoteMap.get(sample);
    if (!notes || notes.length === 0) {
      return null;
    }
    const index = notes.indexOf(note);
    if (index === -1) {
      return null;
    }
    return { index, note };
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

  private unpackValueParams(
    value: unknown,
    params: Record<string, unknown>
  ): { value: unknown; params: Record<string, unknown> } {
    if (value && typeof value === 'object' && !Array.isArray(value) && 'value' in value) {
      const { value: inner, _trace, _controls, ...rest } = value as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...params, ...rest };
      if (_controls !== undefined) {
        const baseControls = params._controls;
        if (
          baseControls &&
          typeof baseControls === 'object' &&
          !Array.isArray(baseControls) &&
          typeof _controls === 'object' &&
          !Array.isArray(_controls)
        ) {
          merged._controls = { ...(baseControls as Record<string, unknown>), ...(_controls as Record<string, unknown>) };
        } else {
          merged._controls = _controls;
        }
      }
      if (_trace !== undefined) {
        const baseTrace = params._trace;
        if (
          baseTrace &&
          typeof baseTrace === 'object' &&
          !Array.isArray(baseTrace) &&
          typeof _trace === 'object' &&
          !Array.isArray(_trace)
        ) {
          merged._trace = { ...(baseTrace as Record<string, unknown>), ...(_trace as Record<string, unknown>) };
        } else {
          merged._trace = _trace;
        }
      }
      return { value: inner, params: merged };
    }
    return { value, params };
  }

  private traceEvent(
    cycle: number,
    instrument: string | undefined,
    note: number | null,
    sampleIndex: number | null,
    traceMeta: Record<string, unknown> | null
  ): void {
    if (!this.traceEvents) {
      return;
    }
    const line = [
      `cycle=${cycle.toFixed(6)}`,
      `instr=${instrument ?? 'none'}`,
      note !== null ? `note=${note}` : null,
      sampleIndex !== null ? `n=${sampleIndex}` : null,
      traceMeta?.chordSymbol ? `chord=${traceMeta.chordSymbol}` : null,
      traceMeta?.anchor !== undefined ? `anchor=${traceMeta.anchor}` : null,
      traceMeta?.mode ? `mode=${traceMeta.mode}` : null,
      traceMeta?.n !== undefined ? `step=${traceMeta.n}` : null,
      traceMeta?.event && typeof traceMeta.event === 'object'
        ? `whole=${Number((traceMeta.event as { whole?: number[] }).whole?.[0] ?? 0).toFixed(6)}..${Number((traceMeta.event as { whole?: number[] }).whole?.[1] ?? 0).toFixed(6)}`
        : null,
      traceMeta?.event && typeof traceMeta.event === 'object'
        ? `part=${Number((traceMeta.event as { part?: number[] }).part?.[0] ?? 0).toFixed(6)}..${Number((traceMeta.event as { part?: number[] }).part?.[1] ?? 0).toFixed(6)}`
        : null,
      Array.isArray(traceMeta?.controls)
        ? `ctrl=${(traceMeta.controls as Array<{ name?: unknown; time?: unknown; value?: unknown }>)
            .map((entry) => {
              const name = entry.name ?? 'control';
              const time = typeof entry.time === 'number' ? entry.time.toFixed(6) : String(entry.time ?? '');
              const value = typeof entry.value === 'number' ? entry.value : String(entry.value ?? '');
              return `${name}@${time}=${value}`;
            })
            .join(',')}`
        : null,
      traceMeta?.valueKind ? `value=${traceMeta.valueKind}` : null,
      traceMeta?.rendered ? `rendered=[${(traceMeta.rendered as number[]).join(',')}]` : null,
    ]
      .filter(Boolean)
      .join(' ');

    if (this.traceFile) {
      fs.appendFileSync(this.traceFile, `${line}\n`, 'utf8');
    } else {
      this.logger.info({ line }, 'Event trace');
    }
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

    // Apply layer-specific transformations
    if (node.transformations) {
      node.transformations.forEach((t) => {
        const transform = this.buildPatternTransform(t);
        if (transform) {
          pattern = transform(pattern);
        }
      });
    }

    // Apply stack-level transforms after layer transforms
    ctx.transforms.forEach((transform) => {
      pattern = transform(pattern);
    });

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
          if (this.traceTiming) {
            const timing = {
              whole: [e.whole.begin, e.whole.end],
              part: [e.part.begin, e.part.end],
            };
            const existing =
              resolvedParams._trace && typeof resolvedParams._trace === 'object' && !Array.isArray(resolvedParams._trace)
                ? (resolvedParams._trace as Record<string, unknown>)
                : null;
            resolvedParams._trace = existing ? { ...existing, event: timing } : { event: timing };
          }
          try {
            this.trigger(e.value, layer, resolvedParams, e.whole.begin, e.whole.end);
          } catch (error) {
            const err = error as Error;
            this.logger.error(
              {
                error: err?.message ?? String(error),
                stack: err?.stack,
                layer: layer.id,
                value: e.value,
                params: resolvedParams,
              },
              'Trigger failed'
            );
          }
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
    let baseParams = { ...params } as Record<string, unknown>;
    const unpacked = this.unpackValueParams(value, baseParams);
    value = unpacked.value;
    baseParams = unpacked.params;
    this.resolveDeferredControls(baseParams, time);
    this.applyFxDefaults(baseParams);
    const traceMeta =
      typeof baseParams._trace === 'object' && baseParams._trace !== null
        ? (baseParams._trace as Record<string, unknown>)
        : null;
    if (traceMeta) {
      delete baseParams._trace;
    }
    const effectiveCps = typeof baseParams.cps === 'number' ? baseParams.cps : this.cps;
    if (baseParams.cps === undefined) {
      baseParams.cps = effectiveCps;
    }
    if (baseParams.cycle === undefined) {
      baseParams.cycle = time;
    }
    if (baseParams.delta === undefined) {
      const baseDuration = endTime - time;
      let duration = baseDuration;
      const dur = typeof baseParams.dur === 'number' ? baseParams.dur : undefined;
      const durationParam = typeof baseParams.duration === 'number' ? baseParams.duration : undefined;
      if (durationParam !== undefined) {
        duration = durationParam;
      } else if (dur !== undefined) {
        duration = dur;
      }
      if (typeof baseParams.clip === 'number') {
        duration *= baseParams.clip;
      } else if (typeof baseParams.legato === 'number') {
        duration *= baseParams.legato;
      }
      baseParams.delta = duration / effectiveCps;
    }
    if (baseParams.orbit === undefined) {
      baseParams.orbit = 0;
    }
    const resolvedInstrument = this.resolveInstrument(layer, value, baseParams, time);
    const normalized = this.normalizeTriggerValue(value);
    const isSynth = this.isSynth(resolvedInstrument);
    const bankParam = typeof baseParams.bank === 'string' ? baseParams.bank : undefined;
    const sampleMap =
      !isSynth && resolvedInstrument && this.hasSampleNoteMap(resolvedInstrument, bankParam)
        ? this.mapSampleNote.bind(this, resolvedInstrument, undefined)
        : null;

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
            const mapped = sampleMap ? sampleMap(Number(note)) : null;
            if (mapped) {
              noteParams.n = mapped.index;
              delete noteParams.note;
              delete noteParams.freq;
              this.traceEvent(time, resolvedInstrument, mapped.note, mapped.index, traceMeta);
            } else {
              noteParams.n = Number(note);
              delete noteParams.note;
              delete noteParams.freq;
              this.traceEvent(time, resolvedInstrument, Number(note), Number(note), traceMeta);
            }
          }
          this.emitEvent(resolvedInstrument, undefined, noteParams, time);
        });
        return;
      }

      if (
        (baseParams.note !== undefined && !Array.isArray(baseParams.note)) ||
        (baseParams.midinote !== undefined && !Array.isArray(baseParams.midinote))
      ) {
        const overrideParams = { ...baseParams };
        delete overrideParams.n;
        delete overrideParams.note;
        delete overrideParams.midinote;
        normalized.forEach((note) => {
          const noteParams = { ...overrideParams };
          if (isSynth) {
            noteParams.note = Number(note);
            if (noteParams.freq === undefined) {
              noteParams.freq = 440 * Math.pow(2, (Number(note) - 69) / 12);
            }
          } else {
            const mapped = sampleMap ? sampleMap(Number(note)) : null;
            if (mapped) {
              noteParams.n = mapped.index;
              delete noteParams.note;
              delete noteParams.freq;
              this.traceEvent(time, resolvedInstrument, mapped.note, mapped.index, traceMeta);
            } else {
              noteParams.n = Number(note);
              delete noteParams.note;
              delete noteParams.freq;
              this.traceEvent(time, resolvedInstrument, Number(note), Number(note), traceMeta);
            }
          }
          this.emitEvent(resolvedInstrument, undefined, noteParams, time);
        });
        return;
      }
      normalized.forEach((note) => {
        const noteParams = { ...baseParams } as Record<string, unknown>;
        if (isSynth) {
          noteParams.note = note;
          if (noteParams.freq === undefined) {
            noteParams.freq = 440 * Math.pow(2, (note - 69) / 12);
          }
          this.traceEvent(time, resolvedInstrument, note, null, traceMeta);
        } else {
          const mapped = sampleMap ? sampleMap(note) : null;
          if (mapped) {
            noteParams.n = mapped.index;
            delete noteParams.note;
            delete noteParams.freq;
            this.traceEvent(time, resolvedInstrument, mapped.note, mapped.index, traceMeta);
          } else {
            noteParams.n = note;
            delete noteParams.note;
            delete noteParams.freq;
            this.traceEvent(time, resolvedInstrument, note, note, traceMeta);
          }
        }
        this.emitEvent(resolvedInstrument, undefined, noteParams, time);
      });
      return;
    }

    if (typeof normalized === 'number' && isSynth) {
      if (baseParams.note === undefined && baseParams.midinote === undefined && baseParams.n === undefined) {
        const noteParams = { ...baseParams, note: normalized } as Record<string, unknown>;
        if (noteParams.freq === undefined) {
          noteParams.freq = 440 * Math.pow(2, (normalized - 69) / 12);
        }
        this.traceEvent(time, resolvedInstrument, normalized, null, traceMeta);
        this.emitEvent(resolvedInstrument, undefined, noteParams, time);
        return;
      }
    }

    if (!isSynth && typeof normalized === 'number') {
      const mapped = sampleMap ? sampleMap(normalized) : null;
      if (sampleMap) {
        if (!mapped) {
          throw new Error(`Sample ${resolvedInstrument ?? 'unknown'} missing note ${normalized}`);
        }
        const noteParams = { ...baseParams, n: mapped.index } as Record<string, unknown>;
        delete noteParams.note;
        delete noteParams.freq;
        this.traceEvent(time, resolvedInstrument, mapped.note, mapped.index, traceMeta);
        this.emitEvent(resolvedInstrument, undefined, noteParams, time);
        return;
      }
      const noteParams = { ...baseParams, n: normalized } as Record<string, unknown>;
      delete noteParams.note;
      delete noteParams.freq;
      this.traceEvent(time, resolvedInstrument, normalized, normalized, traceMeta);
      this.emitEvent(resolvedInstrument, undefined, noteParams, time);
      return;
    }

    const fallbackTrace =
      this.traceEvents && (typeof normalized !== 'number' && !Array.isArray(normalized))
        ? { ...(traceMeta ?? {}), valueKind: typeof normalized }
        : traceMeta;
    this.traceEvent(
      time,
      resolvedInstrument,
      typeof normalized === 'number' ? normalized : null,
      null,
      fallbackTrace
    );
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
      const sanitized = { ...(value as Record<string, unknown>) };
      delete sanitized._controls;
      delete sanitized._trace;
      return JSON.stringify(sanitized);
    }
    return String(value);
  }

  private resolveDeferredControls(params: Record<string, unknown>, time: number): void {
    const deferred = params._controls;
    if (!deferred || typeof deferred !== 'object' || Array.isArray(deferred)) {
      return;
    }

    const resolved: Record<string, unknown> = {};
    const traceControls: Array<{ name: string; time: number; value: unknown }> = [];

    for (const [name, control] of Object.entries(deferred as Record<string, unknown>)) {
      let value: unknown;
      if (typeof control === 'function') {
        value = this.valueAt(control as Pattern<unknown>, time);
      } else {
        value = control;
      }

      if (value === undefined) {
        continue;
      }

      if (name === 'clip') {
        const numeric = Number(value);
        if (!Number.isFinite(numeric)) {
          continue;
        }
        resolved.clip = numeric;
        value = numeric;
      } else {
        resolved[name] = value;
      }

      if (this.traceTiming) {
        traceControls.push({ name, time, value });
      }
    }

    delete params._controls;
    Object.assign(params, resolved);

    if (this.traceTiming && traceControls.length > 0) {
      const existing =
        params._trace && typeof params._trace === 'object' && !Array.isArray(params._trace)
          ? (params._trace as Record<string, unknown>)
          : null;
      const controls = Array.isArray(existing?.controls) ? ([...(existing?.controls as unknown[])] as unknown[]) : [];
      controls.push(...traceControls);
      params._trace = existing ? { ...existing, controls } : { controls };
    }
  }
}
