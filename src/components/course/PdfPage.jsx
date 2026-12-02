import { useEffect, useRef, useState } from 'react';
import { Localized } from '../topic-hub/Localized';
import { COURSE } from '../../lib/course';

// One pdf.js document per URL, kept while the reader is open (books are hundreds of MB;
// range requests mean only the pages being viewed are downloaded). A failed load is
// forgotten, so the next try (Retry, or another page) asks the server again.
const docs = new Map();

async function openDoc(url, headers) {
  if (!docs.has(url)) {
    const loading = (async () => {
      const pdfjs = await import('pdfjs-dist');
      const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs.getDocument({ url, httpHeaders: headers, withCredentials: true, disableAutoFetch: true, disableStream: true, rangeChunkSize: 1 << 20 }).promise;
    })();
    docs.set(url, loading);
    loading.catch(() => docs.delete(url));
  }
  return docs.get(url);
}

/**
 * Why the PDF did not open: the server's answer to a 1-byte request.
 * missing: the file is gone from the server (re-upload it); auth: signed out; offline: no network.
 */
async function diagnose(url, headers) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  try {
    const res = await fetch(url, { headers: { ...headers, Range: 'bytes=0-0' }, credentials: 'include' });
    if (res.status === 404 || res.status === 410) return 'missing';
    if (res.status === 401 || res.status === 403) return 'auth';
    if (res.ok) return 'render';
    return 'server';
  } catch {
    return 'offline';
  }
}

/** Warms the next page so turning to it is instant. */
export async function prefetchPage(url, headers, page) {
  try {
    const doc = await openDoc(url, headers);
    if (page >= 1 && page <= doc.numPages) await doc.getPage(page);
  } catch {
    /* only a speed-up */
  }
}

/**
 * Renders one page of a PDF, sharp on high-DPI screens.
 * fit 'page': the whole page fits inside maxWidth × maxHeight (no scrolling to read a page);
 * fit 'width': the page fills maxWidth. zoom multiplies either; rotate is 0/90/180/270.
 * missingAction: shown under Retry when the file itself is gone (e.g. a re-upload control).
 */
export default function PdfPage({ url, headers, page, fit = 'width', zoom = 1, maxHeight = 0, rotate = 0, night = false, onPages, label, missingAction = null }) {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const [state, setState] = useState('loading');
  const [reason, setReason] = useState(null);
  const [width, setWidth] = useState(0);
  const [attempt, setAttempt] = useState(0);

  // Re-render when the column changes width (sidebar hidden, window resized).
  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let task = null;
    setState('loading');
    setReason(null);
    (async () => {
      try {
        const doc = await openDoc(url, headers);
        if (cancelled) return;
        onPages?.(doc.numPages);
        const p = await doc.getPage(Math.min(Math.max(1, page), doc.numPages));
        const base = p.getViewport({ scale: 1, rotation: rotate });
        const avail = width || wrap.current?.clientWidth || 800;
        let scale = avail / base.width;
        if (fit === 'page' && maxHeight > 0) scale = Math.min(scale, maxHeight / base.height);
        scale *= zoom;
        const ratio = window.devicePixelRatio || 1;
        const vp = p.getViewport({ scale: scale * ratio, rotation: rotate });
        const c = canvas.current;
        if (!c || cancelled) return;
        c.width = Math.floor(vp.width);
        c.height = Math.floor(vp.height);
        c.style.width = `${Math.floor(vp.width / ratio)}px`;
        c.style.height = `${Math.floor(vp.height / ratio)}px`;
        task = p.render({ canvasContext: c.getContext('2d'), viewport: vp });
        await task.promise;
        if (!cancelled) setState('ready');
      } catch (e) {
        if (cancelled || e?.name === 'RenderingCancelledException') return;
        setState('error');
        const why = await diagnose(url, headers);
        if (!cancelled) setReason(why);
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [url, headers, page, onPages, fit, zoom, maxHeight, rotate, width, attempt]);

  return (
    <div ref={wrap} className="relative w-full overflow-x-auto">
      {label && <p className="mb-1 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>}
      {state === 'loading' && (
        <div className="absolute inset-x-0 top-10 flex justify-center" aria-live="polite">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-sm text-slate-600 shadow ring-1 ring-slate-200 dark:bg-slate-900/90 dark:text-slate-300 dark:ring-slate-700">
            <span className="size-3 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" aria-hidden="true" />
            <Localized value={COURSE.loadingPdf} />
          </span>
        </div>
      )}
      {state === 'error' && (
        <div role="alert" className="mx-auto my-6 max-w-md rounded-2xl bg-rose-50 p-5 text-center ring-1 ring-rose-200 dark:bg-rose-500/10 dark:ring-rose-500/30">
          <Localized value={COURSE.pageErrorTitle} as="p" className="font-bold text-rose-900 dark:text-rose-200" />
          {reason && <Localized value={COURSE.pageError[reason] ?? COURSE.pageError.render} as="p" className="mt-1 text-sm text-rose-800 dark:text-rose-300" />}
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500">
            <Localized value={COURSE.retry} />
          </button>
          {reason === 'missing' && missingAction && <div className="mt-2">{missingAction}</div>}
        </div>
      )}
      <canvas
        ref={canvas}
        className={`mx-auto block rounded-md bg-white shadow-lg shadow-slate-900/10 ring-1 ring-slate-200 transition-[filter] dark:ring-slate-700 ${state === 'error' ? 'hidden' : ''}`}
        style={night ? { filter: 'invert(0.9) hue-rotate(180deg)' } : undefined}
      />
    </div>
  );
}
