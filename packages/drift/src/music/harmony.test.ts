/**
 * Tests for chord parsing helpers
 */

import { describe, it, expect } from 'vitest';
import { resolveChordToken } from './harmony';

describe('resolveChordToken', () => {
  it('parses textbook chord tokens', () => {
    expect(resolveChordToken('Cmaj7')).toEqual([72, 76, 79, 83]);
    expect(resolveChordToken('Dm7')).toEqual([74, 77, 81, 84]);
  });

  it('parses Tidal-style chord tokens', () => {
    expect(resolveChordToken("c'maj7")).toEqual([72, 76, 79, 83]);
    expect(resolveChordToken("d'm7")).toEqual([74, 77, 81, 84]);
    expect(resolveChordToken("c3'maj7")).toEqual([48, 52, 55, 59]);
  });

  it('expands chord note counts', () => {
    expect(resolveChordToken("c'maj7'6")).toEqual([72, 76, 79, 83, 84, 88]);
  });

  it('applies inversions', () => {
    expect(resolveChordToken("c'maj7'i")).toEqual([76, 79, 83, 84]);
    expect(resolveChordToken("c'maj7'ii")).toEqual([79, 83, 84, 88]);
  });

  it('applies open voicing', () => {
    expect(resolveChordToken("c'maj7'o")).toEqual([64, 72, 79, 83]);
  });
});
