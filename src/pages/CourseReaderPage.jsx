import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import PageShell from '../components/navigation/PageShell';
import { Localized } from '../components/topic-hub/Localized';
import { loginPath } from '../components/auth/AccountButton';
import { COURSE, courseApi, needsCheck } from '../lib/course';
import { ChapterBar, PageMarks, PageTools, ReadBar } from '../components/course/ReaderTools';

const READ_AFTER_MS = 8000; // a page counts as read after this long on screen

/** The file with one more page read (counts on the file and its section). */
function withRead(file, page) {
  if (file.readList?.includes(page)) return file;
  return {
    ...file,
    readList: [...(file.readList || []), page],
    readPages: (file.readPages || 0) + 1,
    sections: file.sections.map((s) => (page >= s.from && page <= s.to ? { ...s, readPages: (s.readPages || 0) + 1 } : s)),
  };
}

/** The file with this page's ⭐/note replaced (or dropped when both are empty). */
function withMark(file, m) {
  const rest = (file.marks || []).filter((x) => x.page !== m.page);
  const marks = m.bookmarked || m.note ? [...rest, { page: m.page, bookmarked: m.bookmarked, note: m.note }].sort((a, b) => a.page - b.page) : rest;
  return { ...file, marks };
}

const PdfPage = lazy(() => import('../components/course/PdfPage'));
const card = 'rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800';
const btn = 'inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold sm:min-h-10';

/** Edit or add one chapter part: chapter (or "Other" with a name) and its page range. */
function SectionForm({ file, choices, initial, onSave, onCancel }) {
  const [v, setV] = useState(initial);
  const topics = choices?.[v.subject || file.subject || 'quant']?.topics ?? [];
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form
      className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ subject: v.subject || file.subject, topic: v.topic || null, label: v.topic ? null : v.label || null, from: Number(v.from), to: Number(v.to) });
      }}
    >
      <label className="block">
        <Localized value={COURSE.chapterLabel} className="text-xs font-semibold text-slate-500" />
        <select value={v.topic || ''} onChange={set('topic')} className="mt-0.5 min-h-10 w-full rounded-lg border-0 bg-white px-2 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
          <option value="">{COURSE.otherLabel.en} / {COURSE.otherLabel.bn}</option>
          {topics.map((t) => <option key={t.topic} value={t.topic}>{t.name.bn} ({t.name.en})</option>)}
        </select>
      </label>
      {!v.topic && <input value={v.label || ''} onChange={set('label')} maxLength={120} placeholder="e.g. Geometry / জ্যামিতি" className="min-h-10 w-full rounded-lg border-0 bg-white px-2 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700" />}
      <div className="flex gap-2">
        <label className="flex-1"><Localized value={COURSE.from} className="text-xs font-semibold text-slate-500" /><input type="number" min={1} max={file.pages} value={v.from} onChange={set('from')} className="mt-0.5 min-h-10 w-full rounded-lg border-0 bg-white px-2 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700" /></label>
        <label className="flex-1"><Localized value={COURSE.to} className="text-xs font-semibold text-slate-500" /><input type="number" min={1} max={file.pages} value={v.to} onChange={set('to')} className="mt-0.5 min-h-10 w-full rounded-lg border-0 bg-white px-2 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700" /></label>
      </div>
      <div className="flex gap-2">
        <button type="submit" className={`${btn} bg-indigo-600 text-white hover:bg-indigo-500`}><Localized value={COURSE.save} /></button>
        <button type="button" onClick={onCancel} className={`${btn} ring-1 ring-slate-300 dark:ring-slate-600`}><Localized value={COURSE.cancel} /></button>
      </div>
    </form>
  );
}

function Sections({ file, page, onGo, onChange }) {
  const [editing, setEditing] = useState(null); // section id | 'new'
  const [choices, setChoices] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    courseApi.chapters().then((d) => setChoices(d.subjects)).catch(() => {});
  }, []);
  async function save(fn) {
    setError('');
    try {
      onChange(await fn());
      setEditing(null);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <section className={card} aria-labelledby="course-chapters">
      <h2 id="course-chapters" className="text-base font-bold text-slate-900 dark:text-white"><Localized value={COURSE.chapters} /></h2>
      {error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}
      {file.sections.some(needsCheck) && (
        <div className="mt-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30" data-testid="check-list">
          <Localized value={COURSE.checkTitle(file.sections.filter(needsCheck).length)} as="p" className="text-sm font-bold text-amber-900 dark:text-amber-200" />
          <Localized value={COURSE.checkSub} as="p" className="mt-0.5 text-xs text-amber-800 dark:text-amber-300" />
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {file.sections.filter(needsCheck).map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => { onGo(s.from); setEditing(s.id); }} className="inline-flex min-h-9 items-center rounded-lg bg-white px-2 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100 dark:bg-slate-900 dark:text-amber-200">
                  <Localized value={s.name} />&nbsp;·&nbsp;<Localized value={COURSE.pagesRange(s.from, s.to)} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="mt-2 space-y-1">
        {file.sections.map((s) => {
          const here = page >= s.from && page <= s.to;
          return (
            <li key={s.id}>
              <div className={`flex items-center gap-2 rounded-lg px-2 py-1 ${here ? 'bg-indigo-50 ring-1 ring-indigo-200 dark:bg-indigo-500/10 dark:ring-indigo-500/30' : ''}`}>
                <button type="button" onClick={() => onGo(s.from)} className="min-h-10 flex-1 text-left text-sm">
                  <Localized value={s.name} className="font-semibold text-slate-900 dark:text-white" />
                  <span className="block text-xs text-slate-500">
                    <Localized value={COURSE.pagesRange(s.from, s.to)} />
                    {s.readPages > 0 && <> · {s.readPages >= s.pages ? '✓' : <Localized value={COURSE.readOf(s.readPages, s.pages)} />}</>}
                    {s.source === 'filename' && <> · <Localized value={COURSE.fromName} /></>}
                    {s.source === 'toc' && <> · <Localized value={COURSE.fromToc} /></>}
                    {needsCheck(s) && <> · ⚠️ <Localized value={COURSE.unsure} /></>}
                  </span>
                  <ReadBar read={s.readPages || 0} total={s.pages} className="mt-1" />
                </button>
                <button type="button" onClick={() => setEditing(editing === s.id ? null : s.id)} className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"><Localized value={COURSE.edit} /></button>
              </div>
              {editing === s.id && (
                <>
                  <SectionForm file={file} choices={choices} initial={{ subject: s.subject, topic: s.topic || '', label: s.label || '', from: s.from, to: s.to }} onCancel={() => setEditing(null)} onSave={(body) => save(() => courseApi.updateSection(s.id, body))} />
                  <button type="button" onClick={() => window.confirm(`${COURSE.confirmRemoveSection.en}\n${COURSE.confirmRemoveSection.bn}`) && save(() => courseApi.deleteSection(s.id))} className="mt-1 text-xs font-semibold text-rose-700 hover:underline"><Localized value={COURSE.remove} /></button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {editing === 'new' ? (
        <SectionForm file={file} choices={choices} initial={{ subject: file.subject, topic: '', label: '', from: page, to: Math.min(file.pages, page + 9) }} onCancel={() => setEditing(null)} onSave={(body) => save(() => courseApi.addSection(file.id, body))} />
      ) : (
        <button type="button" onClick={() => setEditing('new')} className="mt-2 text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-300"><Localized value={COURSE.addPart} /></button>
      )}
    </section>
  );
}


// ---------------------------------------------------------------- reader view

const PREFS_KEY = 'course-reader-prefs';
const DEFAULT_PREFS = { view: 'single', fit: 'page', zoom: 1, night: false, focus: false, rotate: 0 };
const ZOOMS = [0.6, 0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];
// "Fit page" never shrinks a page below this: on a laptop a page may run a little past the screen
// rather than get too small to read (owner, 2 Dec 2026: text looked small at 560).
const MIN_PAGE_HEIGHT = 820;

function readPrefs() {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    return DEFAULT_PREFS;
  }
}
function savePrefs(p) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* private window: preferences last for this visit only */
  }
}
function readPin(id) {
  try {
    return Number(localStorage.getItem(`course-pin-${id}`)) || null;
  } catch {
    return null;
  }
}
function savePin(id, page) {
  try {
    localStorage.setItem(`course-pin-${id}`, String(page));
  } catch {
    /* ignore */
  }
}

function useWide() {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : true));
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return wide;
}

const ICONS = {
  left: 'M15 18l-6-6 6-6',
  right: 'M9 18l6-6-6-6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fitPage: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  fitWidth: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4',
  rotate: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  panel: 'M4 4h16v16H4zM9 4v16',
};
function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

const tool = 'inline-flex size-10 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white';
const toolOn = 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/30';

/** Page number box: type a page and press Enter. */
function PageBox({ page, pages, onGo, label }) {
  const [draft, setDraft] = useState(String(page));
  useEffect(() => setDraft(String(page)), [page]);
  return (
    <form onSubmit={(e) => { e.preventDefault(); const n = Number(draft); if (n) onGo(n); }} className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
      <input
        type="number"
        min={1}
        max={pages}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => setDraft(String(page))}
        aria-label={label.en}
        className="h-10 w-16 rounded-xl border-0 bg-slate-100 px-2 text-center font-semibold tabular-nums text-slate-900 ring-1 ring-transparent focus:bg-white focus:ring-indigo-400 dark:bg-slate-800 dark:text-white"
      />
      <span className="tabular-nums"><Localized value={COURSE.pageOf(pages)} /></span>
    </form>
  );
}

/**
 * /my-course/:id?page=N: read one course PDF (the original page, not converted text), jump by
 * chapter, fix the chapter split. Pages fit the screen; two pages can sit side by side, or an
 * answer page can stay pinned beside the questions. The last page read is remembered.
 */
export default function CourseReaderPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { user, status: authStatus } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [docKey, setDocKey] = useState(0); // remount the reader after a re-upload restores the bytes
  const [replacing, setReplacing] = useState(0); // 0: idle, 1..100: re-upload progress
  const [prefs, setPrefsState] = useState(readPrefs);
  const [pin, setPinState] = useState(() => readPin(id));
  const [maxHeight, setMaxHeight] = useState(MIN_PAGE_HEIGHT);
  const wide = useWide();
  const page = Math.max(1, Number(params.get('page')) || file?.lastPage || 1);
  const headers = useMemo(() => courseApi.pdfHeaders(), []);
  const saveTimer = useRef(null);
  const toolbar = useRef(null);
  const viewer = useRef(null);

  const view = wide ? prefs.view : 'single';
  const fit = wide ? prefs.fit : 'width';
  const focus = wide && prefs.focus;
  const step = view === 'spread' ? 2 : 1;
  const pages = file?.pages || 1;
  const pinned = Math.min(Math.max(1, pin || page + 1), pages);
  const pdfUrl = file ? courseApi.pdfUrl(file.id) : null;

  const setPrefs = useCallback((patch) => setPrefsState((p) => {
    const next = { ...p, ...patch };
    savePrefs(next);
    return next;
  }), []);
  const setPin = useCallback((p) => {
    const n = Math.min(Math.max(1, p), pages);
    setPinState(n);
    savePin(id, n);
  }, [id, pages]);

  useEffect(() => {
    if (user) courseApi.get(id).then(setFile).catch((e) => setError(e.message));
  }, [user, id]);

  // How tall a page may be: the screen below the site header and this toolbar.
  useEffect(() => {
    const measure = () => {
      const header = document.querySelector('header')?.offsetHeight ?? 64;
      const bar = toolbar.current?.offsetHeight ?? 64;
      setMaxHeight(Math.max(MIN_PAGE_HEIGHT, window.innerHeight - header - bar - 20));
    };
    measure();
    window.addEventListener('resize', measure);
    const ro = typeof ResizeObserver !== 'undefined' && toolbar.current ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(toolbar.current);
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [file]);

  // Remember where the student is, a moment after they stop turning pages.
  useEffect(() => {
    if (!file) return undefined;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => courseApi.lastPage(id, page).catch(() => {}), 1500);
    return () => clearTimeout(saveTimer.current);
  }, [file, id, page]);

  const go = useCallback((p) => {
    if (!file) return;
    setParams({ page: String(Math.min(Math.max(1, p), file.pages || 1)) }, { replace: true });
    // Bring the page top back under the toolbar (not the top of the whole site).
    const top = viewer.current?.getBoundingClientRect?.().top;
    if (top !== undefined && top < 0) window.scrollBy?.({ top: top - (toolbar.current?.offsetHeight ?? 0) - 80 });
  }, [file, setParams]);

  // A page counts as read after a few seconds on screen (not on a quick flip past it).
  useEffect(() => {
    if (!file) return undefined;
    const showing = view === 'spread' ? [page, page + 1] : [page];
    const unread = showing.filter((p) => p <= file.pages && !file.readList?.includes(p));
    if (!unread.length) return undefined;
    const t = setTimeout(() => {
      for (const p of unread) courseApi.markPage(id, p, { read: true }).then(() => setFile((f) => (f ? withRead(f, p) : f))).catch(() => {});
    }, READ_AFTER_MS);
    return () => clearTimeout(t);
  }, [file, id, page, view]);

  // Warm the next page(s) so Next is instant.
  useEffect(() => {
    if (!pdfUrl) return;
    import('../components/course/PdfPage').then((m) => m.prefetchPage?.(pdfUrl, headers, page + step)).catch(() => {});
  }, [pdfUrl, headers, page, step]);

  const zoomBy = useCallback((dir) => {
    const i = ZOOMS.findIndex((z) => z >= prefs.zoom - 0.001);
    const next = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, (i < 0 ? 3 : i) + dir))];
    setPrefs({ zoom: next });
  }, [prefs.zoom, setPrefs]);

  // Keys: arrows turn pages, + − zoom, F focus, 1 2 3 view.
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') go(page + step);
      else if (e.key === 'ArrowLeft') go(page - step);
      else if (e.key === '+' || e.key === '=') zoomBy(1);
      else if (e.key === '-') zoomBy(-1);
      else if (e.key === 'f' || e.key === 'F') setPrefs({ focus: !prefs.focus });
      else if (e.key === '1') setPrefs({ view: 'single' });
      else if (e.key === '2') setPrefs({ view: 'spread' });
      else if (e.key === '3') setPrefs({ view: 'compare' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, page, step, zoomBy, setPrefs, prefs.focus]);

  if (authStatus === 'ready' && !user) return <Navigate to={loginPath(location)} replace />;
  const current = file?.sections.find((s) => page >= s.from && page <= s.to);
  // The file's bytes are gone (uploads from before permanent storage): the same PDF
  // uploaded again restores them, keeping the record, chapters, notes and marks.
  const onDeleteFile = async () => {
    if (!file) return;
    if (!window.confirm(`${COURSE.confirmDelete.en}\n${COURSE.confirmDelete.bn}`)) return;
    try {
      await courseApi.remove(file.id);
      navigate('/my-course');
    } catch (e) {
      setError(e.message);
    }
  };
  const onReplaceFile = async (picked) => {
    if (!picked || !file) return;
    setReplacing(1);
    setError('');
    try {
      const updated = await courseApi.replace(id, picked, (p) => setReplacing(Math.round(p * 100)));
      setFile(updated);
      setDocKey((k) => k + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setReplacing(0);
    }
  };
  const missingAction = file && (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <label className="inline-flex min-h-10 cursor-pointer items-center rounded-xl bg-white px-4 text-sm font-semibold text-rose-700 ring-1 ring-rose-300 hover:bg-rose-100">
        {replacing > 0 ? <Localized value={COURSE.reuploading(replacing)} /> : <Localized value={COURSE.reupload} />}
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          disabled={replacing > 0}
          onChange={(e) => {
            onReplaceFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>
      <button type="button" onClick={onDeleteFile} className="inline-flex min-h-10 items-center rounded-xl bg-white px-4 text-sm font-semibold text-rose-700 ring-1 ring-rose-300 hover:bg-rose-100">
        <Localized value={COURSE.deleteFile} />
      </button>
    </div>
  );
  const pdfProps = { key: docKey, url: pdfUrl, headers, fit, zoom: prefs.zoom, rotate: prefs.rotate, night: prefs.night, missingAction };
  const twoUp = view !== 'single';

  return (
    <PageShell className={`${focus || twoUp ? 'max-w-[110rem]' : 'max-w-7xl'} pb-16 pt-4 sm:pt-5`}>
      <Link to="/my-course" className="inline-flex min-h-10 items-center text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-300">← <Localized value={COURSE.back} className="ml-1" /></Link>
      {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {file && (
        <div className={`mt-2 grid gap-5 ${focus ? '' : 'lg:grid-cols-[17rem_minmax(0,1fr)]'}`}>
          {!focus && (
            <aside className="order-2 min-w-0 space-y-3 lg:order-1 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:pb-2">
              <ChapterBar file={file} section={current} onChange={setFile} />
              <Sections file={file} page={page} onGo={go} onChange={setFile} />
              <PageMarks file={file} onGo={go} />
              <div className="space-y-1.5 px-1">
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`${COURSE.resplitConfirm.en}\n${COURSE.resplitConfirm.bn}`)) return;
                    await courseApi.reprocess(file.id, false).catch((e) => setError(e.message));
                    navigate('/my-course');
                  }}
                  className="block text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                >
                  <Localized value={COURSE.resplit} />
                </button>
                <button
                  type="button"
                  onClick={onDeleteFile}
                  className="block text-xs font-semibold text-rose-700 hover:underline"
                >
                  <Localized value={COURSE.deleteFile} />
                </button>
              </div>
            </aside>
          )}

          <section className="order-1 min-w-0 lg:order-2" aria-label={file.title}>
            {/* Toolbar: stays under the site header while reading. */}
            <div ref={toolbar} className="sticky top-[env(safe-area-inset-top)] z-20 -mx-1 rounded-2xl bg-white/90 p-2 shadow-sm ring-1 ring-slate-200 backdrop-blur-md sm:top-16 dark:bg-slate-900/90 dark:ring-slate-800">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1 basis-48 px-1">
                  <h1 className="truncate text-base font-bold text-slate-900 dark:text-white">{file.title}</h1>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{current ? <Localized value={current.name} /> : <Localized value={COURSE.page(page)} />}</p>
                </div>

                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => go(page - step)} disabled={page <= 1} aria-label={COURSE.prevPage.en} title={COURSE.prevPage.bn} className={tool}><Icon name="left" /></button>
                  <PageBox page={page} pages={pages} onGo={go} label={COURSE.goTo} />
                  <button type="button" onClick={() => go(page + step)} disabled={page + (view === 'spread' ? 1 : 0) >= pages} aria-label={COURSE.nextPage.en} title={COURSE.nextPage.bn} className={`${tool} bg-indigo-600 text-white hover:bg-indigo-500 hover:text-white dark:text-white`}><Icon name="right" /></button>
                </div>

                {wide && (
                  <div role="radiogroup" aria-label={COURSE.viewMode.en} className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                    {['single', 'spread', 'compare'].map((v) => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={prefs.view === v}
                        title={COURSE.viewsHint[v].bn}
                        onClick={() => { setPrefs({ view: v }); if (v === 'compare' && !pin) setPin(page + 1); }}
                        className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold transition ${prefs.view === v ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-950 dark:text-indigo-200' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'}`}
                      >
                        <Localized value={COURSE.views[v]} />
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-0.5">
                  <button type="button" onClick={() => zoomBy(-1)} aria-label={COURSE.zoomOut.en} title={COURSE.zoomOut.bn} className={tool}><Icon name="minus" /></button>
                  <button type="button" onClick={() => setPrefs({ zoom: 1 })} title="100%" className="min-h-10 w-12 rounded-xl text-xs font-semibold tabular-nums text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">{Math.round(prefs.zoom * 100)}%</button>
                  <button type="button" onClick={() => zoomBy(1)} aria-label={COURSE.zoomIn.en} title={COURSE.zoomIn.bn} className={tool}><Icon name="plus" /></button>
                  {wide && (
                    <button type="button" onClick={() => setPrefs({ fit: prefs.fit === 'page' ? 'width' : 'page' })} aria-label={(prefs.fit === 'page' ? COURSE.fitWidth : COURSE.fitPage).en} title={(prefs.fit === 'page' ? COURSE.fitWidth : COURSE.fitPage).bn} className={tool}>
                      <Icon name={prefs.fit === 'page' ? 'fitWidth' : 'fitPage'} />
                    </button>
                  )}
                  <button type="button" onClick={() => setPrefs({ rotate: (prefs.rotate + 90) % 360 })} aria-label={COURSE.rotate.en} title={COURSE.rotate.bn} className={tool}><Icon name="rotate" /></button>
                  <button type="button" onClick={() => setPrefs({ night: !prefs.night })} aria-pressed={prefs.night} aria-label={COURSE.night.en} title={COURSE.night.bn} className={`${tool} ${prefs.night ? toolOn : ''}`}><Icon name="moon" /></button>
                  {wide && (
                    <button type="button" onClick={() => setPrefs({ focus: !prefs.focus })} aria-pressed={prefs.focus} aria-label={(prefs.focus ? COURSE.showPanel : COURSE.focus).en} title={(prefs.focus ? COURSE.showPanel : COURSE.focus).bn} className={`${tool} ${prefs.focus ? toolOn : ''}`}><Icon name="panel" /></button>
                  )}
                </div>
                <PageTools file={file} page={page} onMark={(m) => setFile((f) => withMark(f, m))} />
              </div>
            </div>

            <label className="mt-3 block lg:hidden">
              <Localized value={COURSE.chapterLabel} as="span" className="mb-1 block text-xs font-semibold text-slate-500" />
              <select
                aria-label={COURSE.chapterLabel.en}
                value={current?.id ?? ''}
                onChange={(e) => {
                  const selected = file.sections.find((s) => s.id === e.target.value);
                  if (selected) go(selected.from);
                }}
                className="min-h-11 w-full rounded-lg border-0 bg-white px-3 text-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700"
              >
                {!current && <option value="">{COURSE.chapterLabel.en}</option>}
                {file.sections.map((s) => (
                  <option key={s.id} value={s.id}>{s.name.bn} ({s.name.en})</option>
                ))}
              </select>
            </label>

            <div ref={viewer} className="mt-2 rounded-2xl bg-slate-200/60 p-1 sm:p-2 dark:bg-slate-900/60">
              <Suspense fallback={<Localized value={COURSE.loadingPdf} as="p" className="p-6 text-center text-sm text-slate-500" />}>
                {view === 'single' && <PdfPage {...pdfProps} page={page} maxHeight={maxHeight} />}
                {view === 'spread' && (
                  <div className="grid grid-cols-2 gap-2">
                    <PdfPage {...pdfProps} page={page} maxHeight={maxHeight} label={COURSE.page(page).bn} />
                    {page + 1 <= pages ? <PdfPage {...pdfProps} page={page + 1} maxHeight={maxHeight} label={COURSE.page(page + 1).bn} /> : <div />}
                  </div>
                )}
                {view === 'compare' && (
                  <div className="grid grid-cols-2 gap-3">
                    <PdfPage {...pdfProps} page={page} maxHeight={maxHeight - 36} label={COURSE.page(page).bn} />
                    <div className="min-w-0">
                      <div className="mb-1 flex items-center justify-center gap-1 rounded-xl bg-amber-50 px-2 py-1 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30">
                        <Localized value={COURSE.pinned} className="mr-1 text-xs font-bold text-amber-900 dark:text-amber-200" />
                        <button type="button" onClick={() => setPin(pinned - 1)} disabled={pinned <= 1} aria-label={COURSE.pinnedPrev.en} className={`${tool} size-8`}><Icon name="left" /></button>
                        <PageBox page={pinned} pages={pages} onGo={setPin} label={COURSE.pinnedPage} />
                        <button type="button" onClick={() => setPin(pinned + 1)} disabled={pinned >= pages} aria-label={COURSE.pinnedNext.en} className={`${tool} size-8`}><Icon name="right" /></button>
                      </div>
                      <PdfPage {...pdfProps} page={pinned} maxHeight={maxHeight - 36} />
                    </div>
                  </div>
                )}
              </Suspense>
            </div>

            {/* Scrub through the whole PDF; chapters are marked under the track. */}
            <div className="mt-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => go(page - step)} disabled={page <= 1} aria-label={COURSE.prev.en} className={tool}><Icon name="left" /></button>
                <div className="relative flex-1">
                  <input type="range" min={1} max={pages} value={page} onChange={(e) => go(Number(e.target.value))} aria-label={COURSE.slider.en} className="w-full accent-indigo-600" />
                  <div className="pointer-events-none relative mt-0.5 h-1.5" aria-hidden="true">
                    {file.sections.map((s) => (
                      <span key={s.id} className={`absolute h-full rounded-full ${current?.id === s.id ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-700'}`} style={{ left: `${((s.from - 1) / pages) * 100}%`, width: `max(2px, ${((s.to - s.from + 1) / pages) * 100 - 0.4}%)` }} />
                    ))}
                  </div>
                </div>
                <button type="button" onClick={() => go(page + step)} disabled={page >= pages} aria-label={COURSE.next.en} className={tool}><Icon name="right" /></button>
              </div>
              {wide && <Localized value={COURSE.shortcuts} as="p" className="mt-1 text-center text-[11px] text-slate-400" />}
            </div>
          </section>
        </div>
      )}
    </PageShell>
  );
}
