import raw from './library.json';
import { DISCIPLINES, type Discipline, type DisciplineKey } from './disciplines';

export type LibraryState =
  | 'EXPORTED'
  | 'UNCURATED'
  | 'NEEDS_EXPORT'
  | 'WORKING'
  | 'ARTWORK'
  | 'AI_GENERATED'
  | 'THIRD_PARTY';

export interface LibraryRow {
  id: number;
  category: string;
  set: string;
  year: string;
  fileName: string;
  fileId: string;
  state: LibraryState;
  onSite: boolean;
  gallery?: string;
  sort?: number;
  title?: string;
  caption?: string;
  altText?: string;
}

interface LibraryFile {
  generatedAt: string | null;
  source: string;
  mode?: 'draft' | 'strict';
  rows: LibraryRow[];
}

const library = raw as LibraryFile;

// Content integrity (§4.4) is enforced upstream in scripts/build-library.mjs.
// By the time we read library.json, forbidden rows have already been dropped
// (draft mode) or the build has already failed (strict mode).

export const rows: LibraryRow[] = library.rows.filter((r) => r.onSite);

export interface DisciplineSummary {
  discipline: Discipline;
  frameCount: number;
  yearFrom?: number;
  yearTo?: number;
  sets: SetSummary[];
}

export interface SetSummary {
  slug: string;
  name: string;
  frameCount: number;
  year?: string;
  rows: LibraryRow[];
}

// Manual set order per discipline — sets not listed here keep falling back
// to the order they first appear in the CSV. This exists because "first
// appearance in the CSV" and "where it should actually sit in the gallery"
// aren't always the same thing (a newest-added set might belong at the very
// top, or several rows below where it happened to be typed in).
const SET_ORDER: Partial<Record<DisciplineKey, string[]>> = {
  landscape: ['High Himalaya Panoramas'],
};

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function summarize(): DisciplineSummary[] {
  return DISCIPLINES.map((discipline) => {
    const disciplineRows = rows.filter(
      (r) => r.category === discipline.dbCategory || r.gallery === discipline.key,
    );
    const years = disciplineRows
      .map((r) => parseInt(r.year, 10))
      .filter((y) => Number.isFinite(y));
    const bySet = new Map<string, LibraryRow[]>();
    for (const row of disciplineRows) {
      const key = row.set || 'Uncatalogued';
      if (!bySet.has(key)) bySet.set(key, []);
      bySet.get(key)!.push(row);
    }
    // Sets appear in the order they first show up in the CSV (a Map
    // preserves insertion order) rather than alphabetically, so a
    // newly-added set lands wherever it was actually inserted in the
    // narrative instead of wherever its name happens to sort.
    const order = SET_ORDER[discipline.key];
    const sets: SetSummary[] = [...bySet.entries()]
      .map(([name, rs]) => ({
        slug: slugify(name),
        name,
        frameCount: rs.length,
        year: rs[0]?.year,
        rows: rs.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
      }))
      .sort((a, b) => {
        if (!order) return 0;
        const ra = order.indexOf(a.name);
        const rb = order.indexOf(b.name);
        return (ra === -1 ? order.length : ra) - (rb === -1 ? order.length : rb);
      });

    return {
      discipline,
      frameCount: disciplineRows.length,
      yearFrom: years.length ? Math.min(...years) : undefined,
      yearTo: years.length ? Math.max(...years) : undefined,
      sets,
    };
  });
}

export function getDiscipline(key: DisciplineKey): DisciplineSummary | undefined {
  return summarize().find((d) => d.discipline.key === key);
}

export function getSet(key: DisciplineKey, slug: string): SetSummary | undefined {
  return getDiscipline(key)?.sets.find((s) => s.slug === slug);
}

export const totals = {
  frames: rows.length,
  disciplines: DISCIPLINES.length,
  generatedAt: library.generatedAt,
  source: library.source,
};
