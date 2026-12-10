/**
 * Tests for Zod Schemas
 * Verifies JSON configuration validation
 */

import { describe, it, expect } from 'vitest';
import { ConfigurationSchema } from './schema';

describe('Configuration Schema', () => {
  describe('valid configurations', () => {
    it('should validate simple layer configuration', () => {
      const config = {
        meta: { version: '1.0', title: 'Test', cps: 1.0 },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0 1 2' },
          instrument: 'bd',
          params: {},
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(true);
    });

    it('should validate stack with multiple layers', () => {
      const config = {
        meta: { version: '1.0', title: 'Stack Test' },
        root: {
          type: 'stack',
          children: [
            {
              type: 'layer',
              source: { type: 'pattern', pattern: '0 1' },
              instrument: 'bd',
              params: {},
            },
            {
              type: 'layer',
              source: { type: 'pattern', pattern: '2 3' },
              instrument: 'sn',
              params: {},
            },
          ],
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(true);
    });

    it('should validate layer with transformations', () => {
      const config = {
        meta: { version: '1.0', title: 'Transform Test' },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0 1 2 3' },
          instrument: 'test',
          params: {},
          transformations: [
            { func: 'slow', args: [2] },
            { func: 'fast', args: [0.5] },
          ],
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(true);
    });

    it('should validate nested stacks', () => {
      const config = {
        meta: { version: '1.0', title: 'Nested Stack Test' },
        root: {
          type: 'stack',
          children: [
            {
              type: 'stack',
              children: [
                {
                  type: 'layer',
                  source: { type: 'pattern', pattern: '0' },
                  instrument: 'a',
                  params: {},
                },
              ],
            },
            {
              type: 'layer',
              source: { type: 'pattern', pattern: '1' },
              instrument: 'b',
              params: {},
            },
          ],
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(true);
    });

    it('should validate sequence source', () => {
      const config = {
        meta: { version: '1.0', title: 'Sequence Test' },
        root: {
          type: 'layer',
          source: {
            type: 'sequence',
            pattern: '0 1 2 3',
          },
          instrument: 'test',
          params: {},
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(true);
    });

    it('should validate signal source', () => {
      const config = {
        meta: { version: '1.0', title: 'Signal Test' },
        root: {
          type: 'layer',
          source: {
            type: 'signal',
            signal: 'sine',
            range: [0, 1],
          },
          instrument: 'test',
          params: {},
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(true);
    });

    it('should validate literal source', () => {
      const config = {
        meta: { version: '1.0', title: 'Literal Test' },
        root: {
          type: 'layer',
          source: {
            type: 'literal',
            value: 42,
          },
          instrument: 'test',
          params: {},
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(true);
    });

    it('should validate ref source', () => {
      const config = {
        meta: { version: '1.0', title: 'Ref Test' },
        definitions: {
          myPattern: { type: 'sequence', pattern: '0 1 2' },
        },
        root: {
          type: 'layer',
          source: {
            type: 'ref',
            name: 'myPattern',
          },
          instrument: 'test',
          params: {},
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      if (!result.success) {
        console.error('Ref source validation errors:', JSON.stringify(result.error.errors, null, 2));
      }
      expect(result.success).toBe(true);
    });

    it('should validate gmMap and gmPack', () => {
      const config = {
        meta: { version: '1.0', title: 'GM Config' },
        gmMap: {
          gm_acoustic_bass: 'superbass',
          gm_epiano1: 'superpiano',
        },
        gmPack: {
          repo: 'https://github.com/example/gm-pack',
          bankPrefix: 'gm_',
          subdir: 'banks',
        },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0' },
          instrument: 'test',
          params: {},
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(true);
    });
  });

  describe('invalid configurations', () => {
    it('should reject missing root', () => {
      const config = {
        meta: { version: '1.0', title: 'Test' },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(false);
    });

    it('should reject invalid layer type', () => {
      const config = {
        meta: { version: '1.0', title: 'Invalid Layer' },
        root: {
          type: 'invalid',
          source: { type: 'pattern', pattern: '0' },
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(false);
    });

    it('should reject stack without children', () => {
      const config = {
        meta: { version: '1.0', title: 'Missing Children' },
        root: {
          type: 'stack',
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(false);
    });

    it('should reject layer without source', () => {
      const config = {
        meta: { version: '1.0', title: 'Missing Source' },
        root: {
          type: 'layer',
          instrument: 'test',
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(false);
    });

    it('should reject invalid signal type', () => {
      const config = {
        meta: { version: '1.0', title: 'Invalid Signal' },
        root: {
          type: 'layer',
          source: {
            type: 'signal',
            signal: 'invalid',
          },
          instrument: 'test',
          params: {},
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(false);
    });

    it('should reject gmPack without repo or paths', () => {
      const config = {
        meta: { version: '1.0', title: 'Missing GM Pack' },
        gmPack: {
          bankPrefix: 'gm_',
        },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0' },
          instrument: 'test',
          params: {},
        },
      };

      const result = ConfigurationSchema.safeParse(config);
      expect(result.success).toBe(false);
    });
  });
});
