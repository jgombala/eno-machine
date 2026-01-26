/**
 * Tests for OSCClient
 * Verifies OSC message construction and transmission
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OSCClient } from './osc-client';
import pino from 'pino';

// Mock the osc library
vi.mock('node-osc', () => ({
  Client: vi.fn().mockImplementation(() => ({
    send: vi.fn((msg, callback) => callback?.(null)),
    close: vi.fn(),
  })),
}));

describe('OSCClient', () => {
  let client: OSCClient;
  let logger: pino.Logger;

  beforeEach(() => {
    logger = pino({ level: 'silent' });
    client = new OSCClient(
      { host: '127.0.0.1', port: 57120 },
      logger
    );
  });

  describe('play', () => {
    it('should send OSC message with parameters', () => {
      const params = {
        s: 'bd',
        n: 0,
        gain: 0.8,
        pan: 0.5,
      };

      client.play(params);

      const stats = client.getStats();
      expect(stats.messageCount).toBe(1);
    });

    it('should handle string parameters', () => {
      const params = {
        s: 'superpiano',
        n: 60,
      };

      expect(() => client.play(params)).not.toThrow();
    });

    it('should handle numeric parameters', () => {
      const params = {
        n: 42,
        gain: 0.7,
        pan: 0.3,
        speed: 1.5,
      };

      expect(() => client.play(params)).not.toThrow();
    });

    it('should handle array parameters', () => {
      const params = {
        s: 'test',
        n: [0, 2, 4, 7],
      };

      expect(() => client.play(params)).not.toThrow();
    });

    it('should increment message count', () => {
      client.play({ s: 'bd', n: 0 });
      client.play({ s: 'sn', n: 1 });
      client.play({ s: 'hh', n: 2 });

      const stats = client.getStats();
      expect(stats.messageCount).toBe(3);
    });
  });

  describe('sendControl', () => {
    it('should send control OSC message', () => {
      expect(() => client.sendControl('/dirt/load', ['/tmp/samples'])).not.toThrow();
      const stats = client.getStats();
      expect(stats.messageCount).toBe(1);
    });
  });

  describe('getStats', () => {
    it('should return message count', () => {
      const stats = client.getStats();
      expect(stats).toHaveProperty('messageCount');
      expect(stats.messageCount).toBe(0);
    });

    it('should track sent messages', () => {
      client.play({ s: 'test', n: 0 });
      client.play({ s: 'test', n: 1 });

      const stats = client.getStats();
      expect(stats.messageCount).toBe(2);
    });
  });

  describe('close', () => {
    it('should close the client', () => {
      expect(() => client.close()).not.toThrow();
    });
  });
});
