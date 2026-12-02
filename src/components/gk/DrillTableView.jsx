import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DRILL } from '../../lib/gkCopy';
import { useLanguagePreference } from '../../hooks/useLanguagePreference';
import { Localized } from '../topic-hub/Localized';

const BLANK = /^\s*[—–-]?\s*$/;
const isBlank = (c) => !c || BLANK.test(c.en || '');
// Pill colours for a short "type" column, in order of first appearance.
const PILLS = [
  'bg-indigo-100 text-indigo-800 ring-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:ring-indigo-500/30',
  'bg-amber-100 text-amber-900 ring-amber-200 dark:bg-amber-500/20 dark:text-amber-100 dark:ring-amber-500/30',
  'bg-emerald-100 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:ring-emerald-500/30',
  'bg-rose-100 text-rose-800 ring-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:ring-rose-500/30',
];
const MAX_PILL_VALUES = 6;

/** "Maharashtra, Goa" → two groups; the Bengali cell must split into the same number of parts. */
function splitGroup(cell) {
  const en = cell.en.split(/\s*,\s*/);
  const bn = (cell.bn ?? cell.en).split(/\s*,\s*/);
  return en.length === bn.length ? en.map((e, i) => ({ en: e, bn: bn[i] })) : [cell];
}

/**
 * Turns the drill's pack tables into groups (one per value of the group column, e.g. per state).
 * Each item keeps its name (first column), an optional pill (a column with few distinct values,
 * e.g. Type) and its remaining columns as labelled lines (e.g. Famous artists).
 */
export function buildGroups({ groupBy, tables }) {
  const groups = new Map();
  const pillTone = new Map();
  for (const t of tables) {
    const g = t.columns.findIndex((c) => c.en === groupBy);
    if (g < 0) continue;
    const others = t.columns.map((c, i) => i).filter((i) => i !== 0 && i !== g);
    const pillCol = others.find((i) => new Set(t.rows.map((r) => r[i]?.en)).size <= MAX_PILL_VALUES);
    for (const row of t.rows) {
      if (isBlank(row[0]) || isBlank(row[g])) continue;
      const pill = pillCol !== undefined && !isBlank(row[pillCol]) ? row[pillCol] : null;
      if (pill && !pillTone.has(pill.en)) pillTone.set(pill.en, PILLS[pillTone.size % PILLS.length]);
      const item = {
        name: row[0],
        pill,
        lines: others.filter((i) => i !== pillCol && !isBlank(row[i])).map((i) => ({ label: t.columns[i], value: row[i] })),
        code: t.code,
      };
      for (const key of splitGroup(row[g])) {
        if (!groups.has(key.en)) groups.set(key.en, { key, items: [] });
        groups.get(key.en).items.push(item);
      }
    }
  }
  return { groups: [...groups.values()], pillTone };
}

const textOf = (c) => `${c?.en ?? ''} ${c?.bn ?? ''}`.toLowerCase();

function GroupCard({ group, pillTone, from }) {
  return (
    <li className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
      <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
        <Localized value={group.key} as="h3" className="text-base font-extrabold text-slate-900 dark:text-white" />
        <Localized value={DRILL.itemCount(group.items.length)} className="shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400" />
      </div>
      <ul className="mt-2 space-y-2.5">
        {group.items.map((it, i) => (
          <li key={i}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Link to={`/learn/gk/topic/${it.code}`} state={{ from }} className="font-bold text-slate-900 hover:text-indigo-700 hover:underline dark:text-slate-100 dark:hover:text-indigo-300">
                <Localized value={it.name} />
              </Link>
              {it.pill && <Localized value={it.pill} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${pillTone.get(it.pill.en)}`} />}
            </div>
            {it.lines.map((ln, j) => (
              <p key={j} className="mt-0.5 text-sm leading-snug text-slate-600 dark:text-slate-300">
                <Localized value={ln.label} className="font-semibold text-slate-500 dark:text-slate-400" />
                <span aria-hidden="true">: </span>
                <Localized value={ln.value} />
              </p>
            ))}
          </li>
        ))}
      </ul>
    </li>
  );
}

export function FullTable({ table, from }) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <Localized value={table.caption ?? table.title} as="h3" className="text-sm font-bold text-slate-900 dark:text-white" />
        <Link to={`/learn/gk/topic/${table.code}`} state={{ from }} className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300">
          <Localized value={DRILL.openTopic} /> →
        </Link>
      </div>
      <div className="study-table-wrap">
        <table className="study-table text-sm">
          <thead className="text-xs">
            <tr>{table.columns.map((c, i) => <th key={i} scope="col"><Localized value={c} /></th>)}</tr>
          </thead>
          <tbody>
            {table.rows.map((row, i) => (
              <tr key={i}>{row.map((cell, j) => <td key={j}><Localized value={cell} /></td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * A drill's "at a glance" view: its pack tables merged and grouped by one column (dances by
 * state), with a search box, or the plain tables. Shown above the drill's start button.
 */
export default function DrillTableView({ view, from, embedded = false }) {
  const { lang } = useLanguagePreference();
  const [mode, setMode] = useState('groups');
  const [query, setQuery] = useState('');
  const { groups, pillTone } = useMemo(() => buildGroups(view), [view]);

  const q = query.trim().toLowerCase();
  const shown = useMemo(() => {
    const sorted = [...groups].sort((a, b) => (a.key[lang] ?? a.key.en).localeCompare(b.key[lang] ?? b.key.en, lang));
    if (!q) return sorted;
    return sorted
      .map((g) => (textOf(g.key).includes(q) ? g : { ...g, items: g.items.filter((it) => [it.name, it.pill, ...it.lines.map((l) => l.value)].some((c) => textOf(c).includes(q))) }))
      .filter((g) => g.items.length);
  }, [groups, q, lang]);

  const tab = (id, label) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === id}
      onClick={() => setMode(id)}
      className={`min-h-10 rounded-lg px-3 text-sm font-semibold transition ${mode === id ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-200' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}
    >
      <Localized value={label} />
    </button>
  );

  return (
    <section className={embedded ? '' : 'rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200 sm:p-6 dark:bg-slate-900/60 dark:ring-slate-800'}>
      <div className={`flex flex-wrap items-end gap-3 ${embedded ? 'justify-end' : 'justify-between'}`}>
        {!embedded && (
          <div>
            <Localized value={DRILL.glance(view.groupBy)} as="h2" className="text-lg font-bold text-slate-900 dark:text-white" />
            <Localized value={DRILL.glanceSub(groups.length)} as="p" className="mt-0.5 text-sm text-slate-600 dark:text-slate-300" />
          </div>
        )}
        <div role="tablist" aria-label={DRILL.viewLabel[lang] ?? DRILL.viewLabel.en} className="inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800/80">
          {tab('groups', DRILL.byGroup(view.groupBy))}
          {tab('tables', DRILL.fullTables)}
        </div>
      </div>

      {mode === 'groups' ? (
        <>
          <label className="mt-4 block">
            <span className="sr-only">{DRILL.search[lang] ?? DRILL.search.en}</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={DRILL.search[lang] ?? DRILL.search.en}
              className="min-h-11 w-full rounded-xl border-0 bg-white px-4 text-sm text-slate-900 shadow-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 dark:bg-slate-900 dark:text-white dark:ring-slate-700"
            />
          </label>
          {shown.length ? (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {shown.map((g) => <GroupCard key={g.key.en} group={g} pillTone={pillTone} from={from} />)}
            </ul>
          ) : (
            <Localized value={DRILL.noMatch} as="p" className="mt-4 text-sm text-slate-600 dark:text-slate-300" />
          )}
        </>
      ) : (
        <div className="mt-4 space-y-6">
          {view.tables.map((t) => <FullTable key={t.code} table={t} from={from} />)}
        </div>
      )}
    </section>
  );
}
