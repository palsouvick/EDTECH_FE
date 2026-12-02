import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDataSource } from '../app/DataSourceContext';
import { useOptionalAuth } from '../app/AuthContext';
import { useResource, clearResourceCache } from '../hooks/useResource';
import { useLanguagePreference } from '../hooks/useLanguagePreference';
import { HAS_DEV_USER } from '../lib/api';
import { MOCK } from '../lib/i18n';
import { MP } from '../lib/modelPaperCopy';
import { examStore } from '../lib/examStore';
import { createExamState } from '../features/mock/mockExamReducer';
import { loginPath } from '../components/auth/AccountButton';
import PageShell from '../components/navigation/PageShell';
import { Localized } from '../components/topic-hub/Localized';
import { CardGridSkeleton, LoadError } from './funnel/FunnelLayout';

const SECTION_TONE = { english: 'bg-sky-500', gs: 'bg-emerald-500', quant: 'bg-amber-500' };
const pick = (v, l) => v?.[l] || v?.en || '';
const LEVEL_TONE = {
  easy: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-500/30',
  standard: 'bg-indigo-50 text-indigo-800 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/30',
  hard: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:ring-rose-500/30',
};

/** The paper's 100 questions as one bar: English · GS · Arithmetic in proportion. */
function SectionBar({ sections }) {
  const total = sections.reduce((a, s) => a + s.count, 0) || 1;
  return (
    <div className="flex h-2 overflow-hidden rounded-full" aria-hidden="true">
      {sections.map((s) => <div key={s.subject} className={SECTION_TONE[s.subject] ?? 'bg-slate-400'} style={{ width: `${(s.count / total) * 100}%` }} />)}
    </div>
  );
}

function PaperCard({ paper, onStart, busy, needsLogin, location }) {
  const btn = 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600';
  return (
    <li className="flex flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-indigo-600 text-lg font-extrabold text-white">{paper.number}</span>
          {paper.levelName && (
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${LEVEL_TONE[paper.level] ?? LEVEL_TONE.standard}`}>
              <Localized value={paper.levelName} />
            </span>
          )}
        </div>
        {paper.best && (
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-500/30">
            <Localized value={MP.best(paper.best.score, paper.best.maxScore)} />
          </span>
        )}
      </div>
      <Localized value={paper.title} as="h2" className="mt-3 text-base font-bold text-slate-900 dark:text-white" />
      <div className="mt-3"><SectionBar sections={paper.sections} /></div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
        {paper.sections.map((s) => (
          <li key={s.subject} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2 rounded-full ${SECTION_TONE[s.subject] ?? 'bg-slate-400'}`} />
            <Localized value={s.name} /> <span className="tabular-nums">{s.count}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-4">
        {paper.attempts > 0 && (
          <p className="mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <Localized value={MP.attempts(paper.attempts)} />
            {paper.best && <Link to={`/mock/${paper.best.sessionId}`} className="font-semibold text-indigo-700 hover:underline dark:text-indigo-300"><Localized value={MP.report} /> →</Link>}
          </p>
        )}
        {!paper.available ? (
          <p className={`${btn} bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400`}><Localized value={MP.unavailable} /></p>
        ) : needsLogin ? (
          <Link to={loginPath(location)} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-500`}><Localized value={MP.signIn} /></Link>
        ) : (
          <button type="button" disabled={busy} onClick={() => onStart(paper)} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-60`}>
            <Localized value={busy ? MP.starting : paper.attempts ? MP.again : MP.start} />
            {!busy && <span aria-hidden="true">→</span>}
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * /model-papers: fifteen fixed WBPSC Clerkship Part-I papers in the official pattern, at three
 * levels (easy, exam level, hard) with a level filter. Starting
 * one opens the usual timed test page (/mock/:sessionId) in printed order.
 */
export default function ModelPapersPage() {
  const source = useDataSource();
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useOptionalAuth();
  const { lang, setLang } = useLanguagePreference();
  const list = useResource(`model-papers:${auth?.user?.id ?? 'guest'}`, () => source.listModelPapers());
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(false);
  const [paperLang, setPaperLang] = useState(lang === 'bn' ? 'bn' : 'en');
  const [level, setLevel] = useState('all');
  const needsLogin = source.kind === 'http' && !HAS_DEV_USER && auth?.status === 'ready' && !auth.user;

  const start = async (paper) => {
    setBusy(paper.code);
    setError(false);
    try {
      const session = await source.startModelPaper(paper.code, { language: paperLang });
      const exam = createExamState(session, {
        examName: Object.fromEntries(['en', 'bn', 'hi'].map((l) => [l, `${pick(paper.title, l)} · ${MOCK.mockTest[l] ?? MOCK.mockTest.en}`])),
        category: 'WBPSC',
        subject: session.config.subject,
        topic: null,
        topicPath: '/model-papers',
        topicNames: session.topicNames,
      });
      await examStore.put(exam);
      setLang(paperLang);
      clearResourceCache();
      navigate(`/mock/${session.sessionId}`, { state: { fresh: true } });
    } catch {
      setError(true);
      setBusy(null);
    }
  };

  const data = list.data;
  const p = data?.pattern;
  const shown = (data?.papers ?? []).filter((x) => level === 'all' || x.level === level);
  return (
    <PageShell className="max-w-5xl pb-16 pt-6 sm:pt-8">
      <header className="rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-5 text-white shadow-lg shadow-indigo-500/20 sm:p-8">
        <Localized value={MP.title} as="h1" className="text-2xl font-extrabold tracking-tight sm:text-4xl" />
        <Localized value={MP.intro} as="p" className="mt-2 max-w-3xl text-sm leading-relaxed text-indigo-50 sm:text-base" />
        {p && (
          <div className="mt-4 rounded-2xl bg-white/10 p-4 ring-1 ring-white/20">
            <Localized value={MP.pattern} as="p" className="text-xs font-bold uppercase tracking-wide text-indigo-100" />
            <Localized value={MP.patternLine(p.sections.reduce((a, s) => a + s.count, 0), p.minutes, p.marking.negative)} as="p" className="mt-1 text-sm font-semibold" />
            <ul className="mt-2 flex flex-wrap gap-2">
              {p.sections.map((s) => (
                <li key={s.subject} className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25">
                  <Localized value={s.name} /> · <Localized value={MP.sectionCount(s.count)} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </header>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Localized value={MP.realExam} as="p" className="flex-1 text-sm text-slate-600 dark:text-slate-300" />
        <div role="radiogroup" aria-label={MP.language[lang] ?? MP.language.en} className="inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800/80">
          {[['en', 'English'], ['bn', 'বাংলা']].map(([code, label]) => (
            <button
              key={code}
              type="button"
              role="radio"
              aria-checked={paperLang === code}
              onClick={() => setPaperLang(code)}
              className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${paperLang === code ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-200' : 'text-slate-600 dark:text-slate-300'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200">
          <Localized value={MP.failed} />
        </p>
      )}
      {list.status === 'loading' && <div className="mt-6"><CardGridSkeleton count={5} /></div>}
      {list.status === 'error' && <div className="mt-6"><LoadError error={list.error} onRetry={list.retry} /></div>}
      {data && !data.papers.length && <Localized value={MP.empty} as="p" className="mt-6 text-slate-600 dark:text-slate-300" />}
      {data?.levels?.length > 1 && data.papers.length > 0 && (
        <div role="radiogroup" aria-label={MP.levelFilter[lang] ?? MP.levelFilter.en} className="mt-5 flex flex-wrap gap-2">
          {[{ code: 'all', name: MP.allLevels }, ...data.levels].map((l) => (
            <button
              key={l.code}
              type="button"
              role="radio"
              aria-checked={level === l.code}
              onClick={() => setLevel(l.code)}
              className={`min-h-9 rounded-full px-4 text-sm font-semibold ring-1 transition ${level === l.code ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700'}`}
            >
              <Localized value={l.name} />
              {l.code !== 'all' && <span className="ml-1.5 tabular-nums opacity-70">{data.papers.filter((x) => x.level === l.code).length}</span>}
            </button>
          ))}
        </div>
      )}
      {data?.papers.length > 0 && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((paper) => (
            <PaperCard key={paper.code} paper={paper} onStart={start} busy={busy === paper.code} needsLogin={needsLogin} location={location} />
          ))}
        </ul>
      )}
    </PageShell>
  );
}
