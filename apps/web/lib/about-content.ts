import type { Certification, Education, Experience } from '@portfolio/types';

const months = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

/* The CMS role is a title ("Associate Software Engineer | Full-Stack
   Developer"). Mid-sentence it needs one role, an article and lower case,
   leaving initialisms such as QA alone. */
export function roleInSentence(role: string) {
  const words = role
    .split('|')[0]
    .trim()
    .split(/\s+/)
    .map((word) => (word === word.toUpperCase() ? word : word.toLowerCase()))
    .join(' ');
  return `${/^[aeiou]/i.test(words) ? 'an' : 'a'} ${words}`;
}

/* "Imadole, Lalitpur, Nepal" reads as an address; city and country are enough. */
export const cityAndCountry = (location: string) =>
  location
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(-2)
    .join(', ');

/* Experience is one block of text in the CMS. Each sentence is its own piece of
   work, so they are set separately. When the first one only restates the role
   and the workplace, it becomes the line under the heading instead. */
export function describeJob({
  role,
  company,
  detail,
}: Pick<Experience, 'role' | 'company' | 'detail'>) {
  const sentences = detail
    .trim()
    .split(/(?<=[.!?])(?<!\b(?:Pvt|Ltd|Inc|Co|Dr|Mr|Ms)\.)\s+(?=[A-Z])/)
    .filter(Boolean);
  if (sentences.length > 1 && sentences[0].startsWith(`${role}, `)) {
    return {
      place: sentences[0].slice(role.length + 2).replace(/\.$/, ''),
      work: sentences.slice(1),
    };
  }
  return { place: company, work: sentences };
}

export type RecordEntry = {
  id: string;
  title: string;
  issuer: string;
  date: string;
  notes: string[];
  url: string | null;
};

/* Dates are free text in the CMS ("Nov 2026", "2022 – 2026", ""). The last year
   named is when the thing was finished; undated entries close the list. */
function finished(date: string) {
  const year = Number(date.match(/\d{4}(?!.*\d{4})/)?.[0] ?? 0);
  const month = date.toLowerCase().match(/[a-z]{3}(?=[a-z]*\.?\s+\d{4}$)/)?.[0];
  return { year, month: month ? months.indexOf(month) : -1 };
}

export function recordByYear(
  education: Education[],
  certifications: Certification[],
) {
  const entries: RecordEntry[] = [
    ...education.map((item) => ({
      id: item.id,
      title: item.award,
      issuer: item.school,
      date: item.dates,
      notes: item.notes,
      url: null,
    })),
    ...certifications.map((item) => ({
      id: item.id,
      title: item.title,
      issuer: item.issuer,
      date: item.date,
      notes: [],
      url: item.url ?? null,
    })),
  ];
  const years = new Map<number, RecordEntry[]>();
  entries
    .map((entry) => ({ entry, ...finished(entry.date) }))
    .sort((a, b) => b.year - a.year || b.month - a.month)
    .forEach(({ entry, year }) => {
      years.set(year, [...(years.get(year) ?? []), entry]);
    });
  return [...years].map(([year, items]) => ({
    year: year || null,
    /* The year is already the heading, so "Nov 2026" only needs its month. */
    items: items.map((item) => ({
      ...item,
      date: item.date.replace(/^([A-Za-z]+)\s+\d{4}$/, '$1'),
    })),
  }));
}
