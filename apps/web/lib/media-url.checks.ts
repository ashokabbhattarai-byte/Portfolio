import { describe, expect, test } from 'bun:test';
import { canOptimize, optimizedMediaUrl } from './media-url';

describe('media optimization', () => {
  test('sends uploads through the optimizer', () => {
    expect(optimizedMediaUrl('/files/media/a.webp', 1200)).toBe(
      '/_next/image?url=%2Ffiles%2Fmedia%2Fa.webp&w=1200&q=75',
    );
    expect(canOptimize('/files/blogs/some-post/cover.JPG')).toBe(true);
  });

  test('leaves alone what the optimizer would refuse', () => {
    for (const url of [
      'https://example.com/a.png',
      '//example.com/a.png',
      '/files/media/a.svg',
      '/files/profile/resume/cv.pdf',
      '/_next/image?url=%2Fa.webp',
    ]) {
      expect(canOptimize(url)).toBe(false);
      expect(optimizedMediaUrl(url, 1200)).toBe(url);
    }
  });
});
