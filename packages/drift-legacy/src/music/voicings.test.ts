/**
 * Tests for voicing dictionaries
 */

import { describe, it, expect } from 'vitest';
import { getVoicingTemplates } from './voicings';

describe('getVoicingTemplates', () => {
  it('provides ireal templates for minor ninth chords', () => {
    const templates = getVoicingTemplates('ireal', 'Bbm9');
    expect(templates).not.toBeNull();
    expect(templates?.templates.length).toBeGreaterThan(0);
  });

  it('returns templates for common symbols', () => {
    const templates = getVoicingTemplates('ireal', 'Fm9');
    expect(templates).not.toBeNull();
    expect(templates?.templates.length).toBeGreaterThan(0);
  });

  it('infers ireal templates from chord notes', () => {
    const templates = getVoicingTemplates('ireal', undefined, [57, 60, 64, 67, 71]);
    expect(templates).not.toBeNull();
    expect(templates?.templates.length).toBeGreaterThan(0);
  });
});
