import { describe, expect, test } from 'bun:test';
import { nepalTime } from './nepal-time';

const noonUtc = Date.UTC(2026, 11, 25, 12, 0);

describe('nepal time', () => {
  test('shows the time in Nepal', () => {
    expect(nepalTime(noonUtc, 0).time).toBe('5:45 pm');
  });

  test('says how far away the visitor is', () => {
    expect(nepalTime(noonUtc, 0).gap).toBe('5 hours 45 minutes ahead of you');
    expect(nepalTime(noonUtc, 300).gap).toBe(
      '10 hours 45 minutes ahead of you',
    );
    expect(nepalTime(noonUtc, -330).gap).toBe('15 minutes ahead of you');
    expect(nepalTime(noonUtc, -405).gap).toBe('1 hour behind you');
  });

  test('says nothing to a visitor in Nepal', () => {
    expect(nepalTime(noonUtc, -345).gap).toBe('');
  });
});
