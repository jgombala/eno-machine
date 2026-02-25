/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Time } from './types';

/**
 * Self-correcting high-resolution clock
 * Compensates for JavaScript timer drift using process.hrtime
 */
export class Clock {
  private startTime: bigint;
  private currentCycle: Time = 0;
  private tickInterval: number; // milliseconds
  private lookaheadSeconds: number;
  private latencySeconds: number;
  private nextTickTime: bigint;
  private timerId: NodeJS.Timeout | null = null;
  private startEpochSeconds: number;

  /**
   * @param cps - Cycles per second (default: 1.0)
   * @param lookaheadSeconds - How far ahead to schedule events in seconds (default: 0.1)
   */
  constructor(
    private cps: number = 1.0,
    lookaheadSeconds: number = 0.1
  ) {
    this.startTime = process.hrtime.bigint();
    this.startEpochSeconds = Date.now() / 1000;
    this.tickInterval = 100; // 100ms tick rate to match Strudel-style scheduling
    this.lookaheadSeconds = lookaheadSeconds;
    this.latencySeconds = 0.1;
    this.nextTickTime = this.startTime;
  }

  /**
   * Start the clock
   * @param callback - Function called on each tick with (now, lookahead)
   */
  start(callback: (now: Time, lookahead: Time) => void): void {
    this.tick(callback);
  }

  /**
   * Stop the clock
   */
  stop(): void {
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  /**
   * Reset the clock to cycle 0
   */
  reset(): void {
    this.startTime = process.hrtime.bigint();
    this.startEpochSeconds = Date.now() / 1000;
    this.currentCycle = 0;
    this.nextTickTime = this.startTime;
  }

  /**
   * Get current time in cycles
   */
  now(): Time {
    const elapsed = process.hrtime.bigint() - this.startTime;
    const elapsedSeconds = Number(elapsed) / 1e9;
    return elapsedSeconds * this.cps;
  }

  /**
   * Convert a cycle time to epoch seconds
   */
  epochSecondsForCycle(cycle: Time): number {
    return this.startEpochSeconds + cycle / this.cps + this.latencySeconds;
  }

  /**
   * Update cycles per second
   */
  setCps(cps: number): void {
    this.cps = cps;
  }

  /**
   * Internal tick function with drift correction
   */
  private tick(callback: (now: Time, lookahead: Time) => void): void {
    const actualTime = process.hrtime.bigint();
    
    // Calculate drift: difference between expected and actual wake time
    const drift = actualTime - this.nextTickTime;
    const driftMs = Number(drift) / 1e6;

    // Update current cycle based on actual time
    this.currentCycle = this.now();

    // Call the callback with current time and lookahead window (in cycles)
    const lookaheadCycles = this.lookaheadSeconds * this.cps;
    callback(this.currentCycle, lookaheadCycles);

    // Calculate next tick time with drift compensation
    this.nextTickTime = actualTime + BigInt(this.tickInterval * 1e6) - drift;
    
    // Ensure we don't go negative
    const delay = Math.max(0, Number(this.nextTickTime - actualTime) / 1e6);

    // Schedule next tick
    this.timerId = setTimeout(() => this.tick(callback), delay);
  }

  /**
   * Get timing statistics for monitoring
   */
  getStats(): { currentCycle: Time; cps: number; uptime: number } {
    const elapsed = process.hrtime.bigint() - this.startTime;
    const uptimeSeconds = Number(elapsed) / 1e9;
    
    return {
      currentCycle: this.currentCycle,
      cps: this.cps,
      uptime: uptimeSeconds,
    };
  }
}
