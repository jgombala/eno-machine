/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Clock } from './clock';

describe('Clock', () => {
  let clock: Clock;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    if (clock) {
      clock.stop();
    }
    vi.restoreAllMocks();
  });

  it('should initialize with default CPS of 1.0', () => {
    clock = new Clock();
    const stats = clock.getStats();
    expect(stats.cps).toBe(1.0);
  });

  it('should call callback on each tick', () => {
    clock = new Clock(1.0);
    const callback = vi.fn();
    
    clock.start(callback);
    
    // Fast-forward 100ms (one tick)
    vi.advanceTimersByTime(100);
    
    expect(callback).toHaveBeenCalled();
  });

  it('should provide lookahead window to callback', () => {
    const lookahead = 0.1;
    clock = new Clock(1.0, lookahead);
    const callback = vi.fn();
    
    clock.start(callback);
    vi.advanceTimersByTime(100);
    
    const [now, lookaheadValue] = callback.mock.calls[0];
    expect(lookaheadValue).toBe(lookahead);
  });

  it('should stop when stop() is called', () => {
    clock = new Clock();
    const callback = vi.fn();
    
    clock.start(callback);
    vi.advanceTimersByTime(100);
    const callCountAfterStart = callback.mock.calls.length;
    expect(callCountAfterStart).toBeGreaterThanOrEqual(1);
    
    clock.stop();
    vi.advanceTimersByTime(200);
    
    // Should not be called again after stop
    expect(callback).toHaveBeenCalledTimes(callCountAfterStart);
  });

  it('should update CPS when setCps is called', () => {
    clock = new Clock(1.0);
    clock.setCps(2.0);
    
    const stats = clock.getStats();
    expect(stats.cps).toBe(2.0);
  });

  it('should track uptime', () => {
    clock = new Clock();
    const callback = vi.fn();
    
    clock.start(callback);
    vi.advanceTimersByTime(500);
    
    const stats = clock.getStats();
    expect(stats.uptime).toBeGreaterThan(0);
  });
});
