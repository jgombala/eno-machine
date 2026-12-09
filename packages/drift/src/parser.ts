/**
 * Drift Pattern Engine - Mini-Notation Parser
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key reference from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/ParseBP.hs: Mini-notation parser
 * 
 * Inspired by TidalCycles' parser combinator approach.
 * The parser works character-by-character, not by splitting on spaces.
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern } from './types';
import * as P from './patterns/primitives';

/**
 * Parser state - tracks position in input string
 */
interface ParseState {
  input: string;
  pos: number;
}

/**
 * Parser result - either success with value and new state, or failure
 */
type ParseResult<T> = 
  | { success: true; value: T; state: ParseState }
  | { success: false; error: string };

interface WeightedPattern {
  pattern: Pattern<unknown>;
  weight: number;
  repeat: number;
}

const fastBy = P.patternify((n: number, pattern: Pattern<unknown>) => P.fast(n, pattern));
const slowBy = P.patternify((n: number, pattern: Pattern<unknown>) => P.slow(n, pattern));

/**
 * Mini-Notation Parser
 */
export class MiniNotationParser {
  parse(input: string): Pattern<unknown> {
    const state: ParseState = { input: input.trim(), pos: 0 };

    if (!state.input) {
      return () => [];
    }

    try {
      const result = this.parseStack(state);
      if (!result.success) {
        console.error(`Parse error: ${result.error}`);
        return () => [];
      }
      return result.value;
    } catch (e) {
      console.error(`Parse error in pattern: "${input}"`, e);
      return () => [];
    }
  }

  /**
   * Parse comma-separated stacks
   */
  private parseStack(state: ParseState): ParseResult<Pattern<unknown>> {
    const patterns: Pattern<unknown>[] = [];
    let currentState = state;

    const first = this.parseChoice(currentState);
    if (!first.success) {
      return first;
    }
    patterns.push(first.value);
    currentState = first.state;

    for (;;) {
      currentState = this.skipWhitespace(currentState);
      if (currentState.pos >= currentState.input.length) {
        break;
      }
      if (currentState.input[currentState.pos] === ',') {
        currentState = { ...currentState, pos: currentState.pos + 1 };
        const next = this.parseChoice(currentState);
        if (!next.success) {
          return next;
        }
        patterns.push(next.value);
        currentState = next.state;
      } else {
        break;
      }
    }

    if (patterns.length === 1) {
      return { success: true, value: patterns[0], state: currentState };
    }

    return { success: true, value: P.stack(...patterns), state: currentState };
  }

  /**
   * Parse pipe-separated random choices
   */
  private parseChoice(state: ParseState): ParseResult<Pattern<unknown>> {
    const patterns: Pattern<unknown>[] = [];
    let currentState = state;

    const first = this.parseSequence(currentState);
    if (!first.success) {
      return first;
    }
    patterns.push(first.value);
    currentState = first.state;

    for (;;) {
      currentState = this.skipWhitespace(currentState);
      if (currentState.pos >= currentState.input.length) {
        break;
      }
      if (currentState.input[currentState.pos] === '|') {
        currentState = { ...currentState, pos: currentState.pos + 1 };
        const next = this.parseSequence(currentState);
        if (!next.success) {
          return next;
        }
        patterns.push(next.value);
        currentState = next.state;
      } else {
        break;
      }
    }

    if (patterns.length === 1) {
      return { success: true, value: patterns[0], state: currentState };
    }

    return { success: true, value: P.randcat(...patterns), state: currentState };
  }

  /**
   * Parse a sequence of space-separated elements
   */
  private parseSequence(state: ParseState): ParseResult<Pattern<unknown>> {
    const elementsResult = this.parseElements(state, [',', ']', '>', '}', '|', ')']);
    if (!elementsResult.success) {
      return elementsResult;
    }

    const { value: elements, state: currentState } = elementsResult;
    const expandedElements = this.expandRepeatElements(elements);

    if (expandedElements.length === 0) {
      return { success: true, value: () => [], state: currentState };
    }

    if (expandedElements.length === 1) {
      return { success: true, value: expandedElements[0].pattern, state: currentState };
    }

    const hasWeights = expandedElements.some((element) => element.weight !== 1);
    if (hasWeights) {
      return {
        success: true,
        value: P.timeCat(expandedElements.map((element) => [element.weight, element.pattern])),
        state: currentState,
      };
    }

    return { success: true, value: P.fastcat(...expandedElements.map((element) => element.pattern)), state: currentState };
  }

  private parseElements(state: ParseState, stopChars: string[]): ParseResult<WeightedPattern[]> {
    const patterns: WeightedPattern[] = [];
    let currentState = this.skipWhitespace(state);

    while (currentState.pos < currentState.input.length) {
      const char = currentState.input[currentState.pos];
      if (stopChars.includes(char)) {
        break;
      }

      const elementResult = this.parseElement(currentState);
      if (!elementResult.success) {
        return elementResult as ParseResult<WeightedPattern[]>;
      }

      patterns.push(elementResult.value);

      currentState = this.skipWhitespace(elementResult.state);
    }

    return { success: true, value: patterns, state: currentState };
  }

  /**
   * Parse a single element (atom, group, or rest) with modifiers
   */
  private parseElement(state: ParseState): ParseResult<WeightedPattern> {
    let currentState = this.skipWhitespace(state);

    if (currentState.pos >= currentState.input.length) {
      return { success: false, error: 'Unexpected end of input' };
    }

    const char = currentState.input[currentState.pos];
    let baseResult: ParseResult<Pattern<unknown>>;

    if (char === '~') {
      baseResult = {
        success: true,
        value: P.silence(),
        state: { ...currentState, pos: currentState.pos + 1 },
      };
    } else if (char === '-') {
      const nextChar = currentState.input[currentState.pos + 1];
      if (nextChar && /[0-9.]/.test(nextChar)) {
        baseResult = this.parseNumber(currentState);
      } else {
        baseResult = {
          success: true,
          value: P.silence(),
          state: { ...currentState, pos: currentState.pos + 1 },
        };
      }
    } else if (char === '[') {
      baseResult = this.parseFastGroup(currentState, '[', ']');
    } else if (char === '<') {
      baseResult = this.parseSlowGroup(currentState, '<', '>');
    } else if (char === '{') {
      baseResult = this.parseStackGroup(currentState, '{', '}');
    } else if (char === '.' || (char >= '0' && char <= '9')) {
      baseResult = this.parseNumber(currentState);
    } else {
      const wordResult = this.parseWordToken(currentState);
      if (!wordResult.success) {
        return wordResult;
      }

      let wordPattern = wordResult.value.pattern;
      currentState = wordResult.state;

      if (wordResult.value.token.endsWith(':')) {
        const nextChar = currentState.input[currentState.pos];
        if (nextChar && (nextChar === '[' || nextChar === '<' || nextChar === '.' || nextChar === '-' || /[0-9]/.test(nextChar))) {
          const indexResult = this.parseModifierFactor(currentState);
          if (indexResult.success) {
            const indexPattern = this.coerceNumberPattern(indexResult.value);
            const namePattern = P.sequence([wordResult.value.token.slice(0, -1)]);
            wordPattern = P.samples(namePattern, indexPattern);
            currentState = indexResult.state;
          }
        }
      }

      baseResult = { success: true, value: wordPattern, state: currentState };
    }

    if (!baseResult.success) {
      return baseResult;
    }

    return this.parseModifiers(baseResult.state, baseResult.value);
  }

  private parseFastGroup(state: ParseState, openChar: string, closeChar: string): ParseResult<Pattern<unknown>> {
    if (state.input[state.pos] !== openChar) {
      return { success: false, error: `Expected ${openChar}` };
    }

    let currentState = { ...state, pos: state.pos + 1 };
    const contentResult = this.parseStack(currentState);
    if (!contentResult.success) {
      return contentResult;
    }

    currentState = this.skipWhitespace(contentResult.state);
    if (currentState.pos >= currentState.input.length || currentState.input[currentState.pos] !== closeChar) {
      return { success: false, error: `Expected ${closeChar}` };
    }

    currentState = { ...currentState, pos: currentState.pos + 1 };
    return { success: true, value: contentResult.value, state: currentState };
  }

  private parseSlowGroup(state: ParseState, openChar: string, closeChar: string): ParseResult<Pattern<unknown>> {
    if (state.input[state.pos] !== openChar) {
      return { success: false, error: `Expected ${openChar}` };
    }

    let currentState = { ...state, pos: state.pos + 1 };
    const elementsResult = this.parseElements(currentState, [closeChar]);
    if (!elementsResult.success) {
      return elementsResult;
    }

    currentState = this.skipWhitespace(elementsResult.state);
    if (currentState.pos >= currentState.input.length || currentState.input[currentState.pos] !== closeChar) {
      return { success: false, error: `Expected ${closeChar}` };
    }

    currentState = { ...currentState, pos: currentState.pos + 1 };
    const elements = this.expandRepeatElements(elementsResult.value);

    if (elements.length === 0) {
      return { success: true, value: () => [], state: currentState };
    }

    if (elements.length === 1) {
      return { success: true, value: elements[0].pattern, state: currentState };
    }

    const patterns = elements.map((element) =>
      element.weight === 1 ? element.pattern : P.slow(element.weight, element.pattern)
    );
    const totalWeight = elements.reduce((sum, element) => sum + element.weight, 0);
    const slowcatPattern = P.slowcat(...patterns) as Pattern<unknown> & { __slowcatLength?: number };
    slowcatPattern.__slowcatLength = totalWeight;
    return {
      success: true,
      value: totalWeight > 1 ? P.fast(totalWeight, slowcatPattern) : slowcatPattern,
      state: currentState,
    };
  }

  private parseStackGroup(state: ParseState, openChar: string, closeChar: string): ParseResult<Pattern<unknown>> {
    if (state.input[state.pos] !== openChar) {
      return { success: false, error: `Expected ${openChar}` };
    }

    let currentState = { ...state, pos: state.pos + 1 };
    const contentResult = this.parseStack(currentState);
    if (!contentResult.success) {
      return contentResult;
    }

    currentState = this.skipWhitespace(contentResult.state);
    if (currentState.pos >= currentState.input.length || currentState.input[currentState.pos] !== closeChar) {
      return { success: false, error: `Expected ${closeChar}` };
    }

    currentState = { ...currentState, pos: currentState.pos + 1 };
    return { success: true, value: contentResult.value, state: currentState };
  }

  /**
   * Parse a number
   */
  private parseNumber(state: ParseState): ParseResult<Pattern<unknown>> {
    let currentState = state;
    let numStr = '';

    if (currentState.input[currentState.pos] === '-') {
      numStr += '-';
      currentState = { ...currentState, pos: currentState.pos + 1 };
    }

    if (currentState.input[currentState.pos] === '.') {
      numStr += '.';
      currentState = { ...currentState, pos: currentState.pos + 1 };
    }

    while (currentState.pos < currentState.input.length) {
      const char = currentState.input[currentState.pos];
      if ((char >= '0' && char <= '9') || char === '.') {
        numStr += char;
        currentState = { ...currentState, pos: currentState.pos + 1 };
      } else {
        break;
      }
    }

    if (numStr === '' || numStr === '-' || numStr === '.') {
      return { success: false, error: 'Invalid number' };
    }

    const value = parseFloat(numStr);
    if (isNaN(value)) {
      return { success: false, error: `Invalid number: ${numStr}` };
    }

    return { success: true, value: P.sequence([value]), state: currentState };
  }

  /**
   * Parse a word token
   */
  private parseWordToken(state: ParseState): ParseResult<{ token: string; pattern: Pattern<unknown> }> {
    let currentState = state;
    let token = '';

    const isTokenChar = (char: string) => /[A-Za-z0-9_:#']/.test(char);

    while (currentState.pos < currentState.input.length) {
      const char = currentState.input[currentState.pos];
      if (isTokenChar(char)) {
        token += char;
        currentState = { ...currentState, pos: currentState.pos + 1 };
      } else {
        break;
      }
    }

    if (!token) {
      console.warn(`Invalid character: ${currentState.input[currentState.pos]}, treating as rest`);
      let pos = currentState.pos;
      while (
        pos < currentState.input.length &&
        !/\s/.test(currentState.input[pos]) &&
        !',[]<>{}|*/!@?()'.includes(currentState.input[pos])
      ) {
        pos++;
      }
      return {
        success: true,
        value: { token: '', pattern: P.silence() },
        state: { ...currentState, pos },
      };
    }

    return { success: true, value: { token, pattern: P.sequence([token]) }, state: currentState };
  }

  /**
   * Parse modifiers (*n, /n, !n, @n, ?n, (p,s,r))
   */
  private parseModifiers(state: ParseState, pattern: Pattern<unknown>): ParseResult<WeightedPattern> {
    let currentState = state;
    let currentPattern = pattern;
    let weight = 1;
    let repeat = 1;

    while (currentState.pos < currentState.input.length) {
      const char = currentState.input[currentState.pos];

      if (char === '*') {
        currentState = { ...currentState, pos: currentState.pos + 1 };
        const factorResult = this.parseModifierFactor(currentState);
        if (!factorResult.success) {
          return factorResult;
        }
        currentPattern = fastBy(factorResult.value, currentPattern);
        currentState = factorResult.state;
      } else if (char === '/') {
        currentState = { ...currentState, pos: currentState.pos + 1 };
        const factorResult = this.parseModifierFactor(currentState);
        if (!factorResult.success) {
          return factorResult;
        }
        currentPattern = slowBy(factorResult.value, currentPattern);
        currentState = factorResult.state;
      } else if (char === '!') {
        currentState = { ...currentState, pos: currentState.pos + 1 };
        const countResult = this.parseModifierNumber(currentState);
        const count = countResult.success ? Math.floor(countResult.value) : 2;
        if (count > 1) {
          repeat *= count;
        }
        currentState = countResult.success ? countResult.state : currentState;
      } else if (char === '@') {
        currentState = { ...currentState, pos: currentState.pos + 1 };
        const factorResult = this.parseModifierNumber(currentState);
        const factor = factorResult.success ? factorResult.value : 2;
        weight *= factor;
        currentState = factorResult.success ? factorResult.state : currentState;
      } else if (char === '?') {
        currentState = { ...currentState, pos: currentState.pos + 1 };
        const probResult = this.parseModifierNumber(currentState);
        const prob = probResult.success ? probResult.value : 0.5;
        currentPattern = P.degradeBy(prob, currentPattern);
        currentState = probResult.success ? probResult.state : currentState;
      } else if (char === '(') {
        const euclidResult = this.parseEuclid(currentState, currentPattern);
        if (!euclidResult.success) {
          return euclidResult;
        }
        currentPattern = euclidResult.value;
        currentState = euclidResult.state;
      } else {
        break;
      }
    }

    return { success: true, value: { pattern: currentPattern, weight, repeat }, state: currentState };
  }

  private expandRepeatElements(elements: WeightedPattern[]): WeightedPattern[] {
    const expanded: WeightedPattern[] = [];
    for (const element of elements) {
      const repeat = Math.max(1, Math.floor(element.repeat || 1));
      for (let i = 0; i < repeat; i += 1) {
        expanded.push({ pattern: element.pattern, weight: element.weight, repeat: 1 });
      }
    }
    return expanded;
  }

  private parseEuclid(state: ParseState, pattern: Pattern<unknown>): ParseResult<Pattern<unknown>> {
    let currentState = { ...state, pos: state.pos + 1 };

    const pulseResult = this.parseModifierFactor(currentState);
    if (!pulseResult.success) {
      return pulseResult;
    }
    currentState = this.skipWhitespace(pulseResult.state);
    if (currentState.input[currentState.pos] !== ',') {
      return { success: false, error: 'Expected , in euclid' };
    }
    currentState = { ...currentState, pos: currentState.pos + 1 };

    const stepResult = this.parseModifierNumber(this.skipWhitespace(currentState));
    if (!stepResult.success) {
      return stepResult;
    }
    currentState = this.skipWhitespace(stepResult.state);

    let rotation: number | null = null;
    if (currentState.input[currentState.pos] === ',') {
      currentState = { ...currentState, pos: currentState.pos + 1 };
      const rotResult = this.parseModifierNumber(this.skipWhitespace(currentState));
      if (!rotResult.success) {
        return rotResult;
      }
      rotation = rotResult.value;
      currentState = this.skipWhitespace(rotResult.state);
    }

    if (currentState.input[currentState.pos] !== ')') {
      return { success: false, error: 'Expected ) in euclid' };
    }
    currentState = { ...currentState, pos: currentState.pos + 1 };

    const pulse = pulseResult.value;
    const steps = stepResult.value;
    const numericPattern = this.coerceNumberPattern(pattern);

    const euclidFn = (pulseValue: number): Pattern<number> =>
      rotation !== null
        ? P.euclidOff(pulseValue, steps, rotation, numericPattern)
        : P.euclid(pulseValue, steps, numericPattern);

    const patternified = P.patternify(euclidFn);
    return { success: true, value: patternified(pulse, numericPattern), state: currentState };
  }

  private parseModifierFactor(state: ParseState): ParseResult<number | Pattern<number>> {
    const currentState = this.skipWhitespace(state);
    const char = currentState.input[currentState.pos];

    if (char === '[') {
      const group = this.parseFastGroup(currentState, '[', ']');
      if (!group.success) {
        return group;
      }
      return { success: true, value: this.coerceNumberPattern(group.value), state: group.state };
    }
    if (char === '<') {
      const group = this.parseSlowGroup(currentState, '<', '>');
      if (!group.success) {
        return group;
      }
      return { success: true, value: this.coerceNumberPattern(group.value), state: group.state };
    }

    const numberResult = this.parseModifierNumber(currentState);
    if (!numberResult.success) {
      return numberResult;
    }
    return { success: true, value: numberResult.value, state: numberResult.state };
  }

  /**
   * Parse a number for modifiers (optional)
   */
  private parseModifierNumber(state: ParseState): ParseResult<number> {
    let currentState = state;
    let numStr = '';

    while (currentState.pos < currentState.input.length) {
      const char = currentState.input[currentState.pos];
      if ((char >= '0' && char <= '9') || char === '.') {
        numStr += char;
        currentState = { ...currentState, pos: currentState.pos + 1 };
      } else {
        break;
      }
    }

    if (numStr === '') {
      return { success: false, error: 'No number found' };
    }

    const value = parseFloat(numStr);
    if (isNaN(value)) {
      return { success: false, error: `Invalid number: ${numStr}` };
    }

    return { success: true, value, state: currentState };
  }

  private coerceNumberPattern(pattern: Pattern<unknown> | number): Pattern<number> {
    if (typeof pattern === 'number') {
      return P.sequence([pattern]);
    }
    return (arc) =>
      pattern(arc).map((event) => ({
        ...event,
        value: typeof event.value === 'number' ? event.value : Number(event.value),
      }));
  }

  /**
   * Skip whitespace
   */
  private skipWhitespace(state: ParseState): ParseState {
    let pos = state.pos;
    while (pos < state.input.length && /\s/.test(state.input[pos])) {
      pos++;
    }
    return { ...state, pos };
  }
}
