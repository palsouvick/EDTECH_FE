import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { NAV } from '../../lib/homeCopy';
import { PLAN } from '../../lib/planCopy';
import { REV } from '../../lib/revisionHubCopy';
import { MP } from '../../lib/modelPaperCopy';
import { Localized } from '../topic-hub/Localized';
import { useOptionalAuth } from '../../app/AuthContext';

/**
 * Five top tabs (2026-11-29): Home · Learn · Practice · Revision · Progress. The old nine
 * tabs wrapped onto two rows on a laptop. Learn, Practice and Progress open a small menu
 * with their pages; `match` lists the paths that make a tab show as current.
 * `icon` is used by the phone menu (MobileMenu.jsx); `sub` is the one-line description.
 */
export const ITEMS = [
  { key: 'home', to: '/', end: true, label: NAV.home, icon: '🏠' },
  {
    key: 'learn',
    label: NAV.learnGroup,
    icon: '📘',
    match: ['/learn', '/vocabulary', '/tips', '/math', '/my-course'],
    children: [
      { key: 'learnBasics', to: '/learn', label: NAV.learn, sub: NAV.learnSub, icon: '📘' },
      { key: 'vocabulary', to: '/vocabulary', label: NAV.vocabulary, sub: NAV.vocabularySub, icon: '🔤' },
      { key: 'tips', to: '/tips', label: NAV.tips, sub: NAV.tipsSub, icon: '💡' },
    ],
  },
  {
    key: 'practice',
    label: NAV.practiceGroup,
    icon: '📝',
    match: ['/pyq', '/model-papers', '/exams', '/mocks', '/mock', '/practice', '/challenge', '/choose-exam', '/syllabus-map', '/leaderboard'],
    children: [
      { key: 'pyq', to: '/pyq', label: NAV.pyqMenu, sub: NAV.pyqSub, icon: '📜' },
      { key: 'modelPapers', to: '/model-papers', label: MP.menu, sub: MP.menuSub, icon: '📄' },
      { key: 'exams', to: '/exams', label: NAV.examsMenu, sub: NAV.examsSub, icon: '⏱️' },
      { key: 'challenge', to: '/challenge', label: NAV.challenge, sub: NAV.challengeSub, icon: '⚡' },
    ],
  },
  { key: 'revision', to: '/revision', label: REV.title, icon: '🔁', match: ['/revision', '/revise', '/mistakes', '/learn/gk/revision'] },
  {
    key: 'progress',
    label: NAV.progressGroup,
    icon: '📈',
    match: ['/me', '/plan', '/ido', '/analysis', '/mastery', '/my-syllabus', '/starting-level'],
    children: [
      { key: 'myProgress', to: '/me', label: NAV.progress, sub: NAV.progressSub, icon: '📈' },
      { key: 'plan', to: '/plan', label: PLAN.nav, sub: NAV.planSub, icon: '🗓️' },
      { key: 'analysis', to: '/analysis', label: NAV.analysis, sub: NAV.analysisSub, icon: '🧭' },
    ],
  },
];

const under = (pathname, p) => pathname === p || pathname.startsWith(`${p}/`);

/**
 * The tab that owns a path: the longest matching prefix wins, so /learn/gk/revision is
 * Revision, not Learn. Home owns only "/".
 */
export function activeTabKey(pathname, items = ITEMS) {
  if (pathname === '/') return 'home';
  let best = null;
  let len = 0;
  for (const i of items) {
    for (const p of i.match ?? (i.to && i.to !== '/' ? [i.to] : [])) {
      if (under(pathname, p) && p.length > len) {
        best = i.key;
        len = p.length;
      }
    }
  }
  return best;
}

/**
 * The plan link opens the plan of the student's target exam: the IDO dashboard for IDO,
 * the 60-day Clerkship plan otherwise. /ido and /plan/ido stay reachable.
 */
export function useNavItems() {
  const auth = useOptionalAuth();
  const code = auth?.user?.targetExam?.code;
  if (code !== 'WBPSC_IDO') return ITEMS;
  return ITEMS.map((i) => (i.children ? { ...i, children: i.children.map((c) => (c.key === 'plan' ? { ...c, to: '/ido' } : c)) } : i));
}

const base = 'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500';
const idle = 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800';
const active = 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/30';

function Chevron({ open }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** A tab with a small menu: click (or Enter/Space) opens it; Escape, a click outside or a navigation closes it. */
function MenuTab({ item, current }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const wrap = useRef(null);
  const btn = useRef(null);
  const id = useId();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!wrap.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Leaving the menu with Tab closes it.
  const onBlur = (e) => {
    if (!wrap.current?.contains(e.relatedTarget)) setOpen(false);
  };

  return (
    <div ref={wrap} className="relative" onBlur={onBlur}>
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={`${base} ${current ? active : idle}`}
      >
        <Localized value={item.label} />
        <Chevron open={open} />
      </button>
      {open && (
        <ul
          id={id}
          className="absolute left-1/2 top-full z-40 mt-2 w-72 -translate-x-1/2 space-y-0.5 rounded-2xl bg-white p-2 shadow-xl shadow-slate-900/10 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700"
        >
          {item.children.map((c) => (
            <li key={c.key}>
              <NavLink
                to={c.to}
                end={c.to === '/me'}
                className={({ isActive }) =>
                  `flex gap-3 rounded-xl p-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                    isActive ? 'bg-indigo-50 dark:bg-indigo-500/15' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`
                }
              >
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-lg dark:bg-slate-800">
                  {c.icon}
                </span>
                <span className="min-w-0">
                  <Localized value={c.label} className="block text-sm font-semibold text-slate-900 dark:text-white" />
                  {c.sub && <Localized value={c.sub} className="mt-0.5 block text-xs leading-snug text-slate-500 dark:text-slate-400" />}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Site-wide tabs. desktopOnly: hidden below md, where MobileMenu takes over. The display
 * class is chosen here rather than passing `hidden` in className, because the nav's own
 * `flex` would win over it.
 */
export default function SiteNav({ className = '', desktopOnly = false }) {
  const { pathname } = useLocation();
  const items = useNavItems();
  const current = activeTabKey(pathname, items);
  return (
    <nav aria-label="Site" className={`${desktopOnly ? 'hidden md:flex' : 'flex'} items-center gap-1 ${className}`}>
      {items.map((i) =>
        i.children ? (
          <MenuTab key={i.key} item={i} current={current === i.key} />
        ) : (
          <Link
            key={i.key}
            to={i.to}
            aria-current={current === i.key ? 'page' : undefined}
            className={`${base} ${current === i.key ? active : idle}`}
          >
            <Localized value={i.label} />
          </Link>
        ),
      )}
    </nav>
  );
}
