import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { useDataSource } from '../app/DataSourceContext';
import { loginPath } from '../components/auth/AccountButton';
import PageShell from '../components/navigation/PageShell';
import { Localized } from '../components/topic-hub/Localized';
import { MP } from '../lib/mockPapersCopy';
import { CardGridSkeleton, LoadError } from './funnel/FunnelLayout';

const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Exam, source, date, questions, time, marks and level of one paper (list and detail). */
export function PaperFacts({ paper }) {
  const exam = paper.exam && (MP.exams[paper.exam] ?? { en: paper.exam });
  const src = paper.source;
  return (
    <>
      {(exam || paper.difficulty) && (
        <p className="flex flex-wrap gap-1.5">
          {exam && <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-800 ring-1 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/30"><Localized value={exam} /></span>}
          {paper.difficulty && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"><Localized value={MP.difficulty[paper.difficulty]} /></span>}
          {src?.licence === 'official' && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-500/30"><Localized value={MP.officialPaper} /></span>}
        </p>
      )}
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        <Localized value={MP.sourceLabel(src?.name ?? paper.sourceLabel)} />
        {src?.publishedAt && <> · <Localized value={MP.publishedOn(fmtDate(src.publishedAt))} /></>}
      </p>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        <Localized value={MP.questionsCount(paper.questionCount)} /> · <Localized value={MP.timeCount(paper.timeLimitMin)} />
        {paper.marking && <> · <Localized value={MP.marksLine(paper.totalMarks, paper.marking.positive, paper.marking.negative)} /></>}
      </p>
      {paper.sections?.length > 0 && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{paper.sections.map((s) => `${s.name} ${s.count}`).join(' · ')}</p>
      )}
    </>
  );
}

const card = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800';

/** /mocks — published mock papers, signed-in only. */
export default function MockPapersPage() {
  const source = useDataSource();
  const location = useLocation();
  const { status: authStatus, user } = useAuth();
  const [state, setState] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (authStatus !== 'ready' || !user) return undefined;
    let alive = true;
    setState({ status: 'loading' });
    source.listMockPapers().then(
      (data) => alive && setState({ status: 'ready', data }),
      (error) => alive && setState({ status: 'error', error }),
    );
    return () => {
      alive = false;
    };
  }, [source, authStatus, user, attempt]);

  if (authStatus === 'ready' && !user) return <Navigate to={loginPath(location)} replace />;

  const papers = state.data?.papers ?? [];

  return (
    <PageShell className="max-w-4xl space-y-5 pb-16 pt-6 sm:pt-10">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          <span aria-hidden="true">📋 </span>
          <Localized value={MP.title} />
        </h1>
        <Localized value={MP.subtitle} as="p" className="mt-1 text-slate-600 dark:text-slate-300" />
      </header>

      {state.status === 'loading' && <CardGridSkeleton />}
      {state.status === 'error' && <LoadError error={state.error} onRetry={() => setAttempt((n) => n + 1)} />}

      {state.status === 'ready' && papers.length === 0 && (
        <section className={`${card} text-center`}>
          <Localized value={MP.emptyTitle} as="h2" className="text-lg font-extrabold text-slate-900 dark:text-white" />
          <Localized value={MP.emptyBody} as="p" className="mx-auto mt-2 max-w-lg text-slate-600 dark:text-slate-300" />
          <Link to="/model-papers" className="mt-4 inline-block font-semibold text-indigo-700 hover:underline dark:text-indigo-300">
            <Localized value={MP.emptyModelPapers} />
          </Link>
        </section>
      )}

      {state.status === 'ready' && papers.length > 0 && (
        <ul className="space-y-3">
          {papers.map((paper) => (
            <li key={paper.id}>
              <Link to={`/mocks/${paper.id}`} className={`${card} block hover:shadow-md`}>
                <h2 className="mb-1 text-lg font-bold text-slate-900 dark:text-white">{paper.title}</h2>
                <PaperFacts paper={paper} />
                {paper.myAttempts?.count > 0 && (
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    <Localized value={MP.attemptsLine(paper.myAttempts.count, paper.myAttempts.bestScore)} />
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
