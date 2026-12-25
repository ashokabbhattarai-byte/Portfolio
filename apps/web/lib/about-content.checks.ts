import { describe, expect, test } from 'bun:test';
import {
  cityAndCountry,
  describeJob,
  recordByYear,
  roleInSentence,
} from './about-content';

describe('about page copy', () => {
  test('sets a CMS role inside a sentence', () => {
    expect(
      roleInSentence('Associate Software Engineer | Full-Stack Developer'),
    ).toBe('an associate software engineer');
    expect(roleInSentence('QA Engineer')).toBe('a QA engineer');
  });

  test('shortens an address to city and country', () => {
    expect(cityAndCountry('Imadole, Lalitpur, Nepal')).toBe('Lalitpur, Nepal');
    expect(cityAndCountry('Nepal')).toBe('Nepal');
  });

  test('lifts the workplace out of the job description', () => {
    expect(
      describeJob({
        role: 'Full Stack Intern',
        company: 'Rumsan',
        detail:
          'Full Stack Intern, Rumsan, Lalitpur, On-site. Built APIs in Node.js and v3.0 of BIDS. Tested them.',
      }),
    ).toEqual({
      place: 'Rumsan, Lalitpur, On-site',
      work: ['Built APIs in Node.js and v3.0 of BIDS.', 'Tested them.'],
    });
  });

  test('never drops text it does not recognise', () => {
    expect(
      describeJob({
        role: 'Engineer',
        company: 'Rumsan Associates Pvt. Ltd.',
        detail: 'Worked at Rumsan Associates Pvt. Ltd. Nepal.',
      }),
    ).toEqual({
      place: 'Rumsan Associates Pvt. Ltd.',
      work: ['Worked at Rumsan Associates Pvt. Ltd. Nepal.'],
    });
  });

  test('orders the record newest first with undated entries last', () => {
    const cert = (id: string, date: string) => ({
      id,
      title: id,
      issuer: 'x',
      date,
      url: null,
      position: 0,
    });
    const record = recordByYear(
      [
        {
          id: 'school',
          award: 'school',
          school: 'x',
          dates: '',
          notes: [],
          position: 1,
        },
        {
          id: 'degree',
          award: 'degree',
          school: 'x',
          dates: '2022 – 2026',
          notes: [],
          position: 0,
        },
      ],
      [
        cert('feb', 'Feb 2024'),
        cert('aug', 'Aug 2026'),
        cert('mar', 'Mar 2024'),
      ],
    );
    expect(record.map((g) => [g.year, g.items.map((i) => i.id)])).toEqual([
      [2026, ['aug', 'degree']],
      [2024, ['mar', 'feb']],
      [null, ['school']],
    ]);
    expect(record[0].items.map((i) => i.date)).toEqual(['Aug', '2022 – 2026']);
  });
});
