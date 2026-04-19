import { describe, it, expect } from 'vitest';
import {
  shortAddr, formatBnb, formatPct, formatRelativeTime, scoreColor, clampPct,
} from '@/lib/format';

describe('shortAddr', () => {
  it('shortens a full address', () => {
    expect(shortAddr('0x1234567890abcdef1234567890abcdef12345678'))
      .toBe('0x1234…5678');
  });
  it('returns input unchanged when too short', () => {
    expect(shortAddr('0xabc')).toBe('0xabc');
  });
  it('handles empty string', () => {
    expect(shortAddr('')).toBe('');
  });
});

describe('formatBnb', () => {
  it('formats with default 4 decimals', () => {
    expect(formatBnb(0.12345)).toBe('0.1235 BNB');
  });
  it('honors custom decimals', () => {
    expect(formatBnb(1, 2)).toBe('1.00 BNB');
  });
  it('returns em-dash for non-finite', () => {
    expect(formatBnb(NaN)).toBe('—');
    expect(formatBnb(Infinity)).toBe('—');
  });
});

describe('formatPct', () => {
  it('multiplies by 100', () => {
    expect(formatPct(0.25)).toBe('25.0%');
  });
  it('handles negatives', () => {
    expect(formatPct(-0.3)).toBe('-30.0%');
  });
  it('returns em-dash for non-finite', () => {
    expect(formatPct(NaN)).toBe('—');
  });
});

describe('formatRelativeTime', () => {
  const now = 1_700_000_000_000;
  it('seconds', () => expect(formatRelativeTime(now - 30_000, now)).toBe('30s ago'));
  it('minutes', () => expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5m ago'));
  it('hours',   () => expect(formatRelativeTime(now - 3 * 3_600_000, now)).toBe('3h ago'));
  it('days',    () => expect(formatRelativeTime(now - 2 * 86_400_000, now)).toBe('2d ago'));
  it('future clamped to 0s', () => expect(formatRelativeTime(now + 5000, now)).toBe('0s ago'));
});

describe('scoreColor', () => {
  it('<50 → red',     () => expect(scoreColor(49)).toBe('red'));
  it('50..74 → yellow', () => {
    expect(scoreColor(50)).toBe('yellow');
    expect(scoreColor(74)).toBe('yellow');
  });
  it('>=75 → green',  () => expect(scoreColor(75)).toBe('green'));
});

describe('clampPct', () => {
  it('clamps above 1', () => expect(clampPct(1.5)).toBe(1));
  it('clamps below 0', () => expect(clampPct(-0.5)).toBe(0));
  it('passes through in-range', () => expect(clampPct(0.3)).toBe(0.3));
  it('handles non-finite', () => expect(clampPct(NaN)).toBe(0));
});
