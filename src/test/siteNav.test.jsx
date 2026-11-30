import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import SiteNav, { ITEMS, activeTabKey } from '../components/navigation/SiteNav';

function renderNav(path = '/') {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <SiteNav />
      <Routes>
        <Route path="*" element={<p data-testid="page" />} />
      </Routes>
    </MemoryRouter>,
  );
  return { user, nav: screen.getByRole('navigation', { name: 'Site' }) };
}

describe('Site navigation: five tabs', () => {
  it('shows Home, Learn, Practice, Revision and Progress, in that order', () => {
    const { nav } = renderNav('/');
    const tabs = within(nav).getAllByRole('link').concat(within(nav).getAllByRole('button'));
    expect(tabs).toHaveLength(5);
    expect(ITEMS.map((i) => i.key)).toEqual(['home', 'learn', 'practice', 'revision', 'progress']);
  });

  it('every page of the old nine tabs is still one menu away', () => {
    const links = ITEMS.flatMap((i) => (i.children ? i.children.map((c) => c.to) : [i.to]));
    for (const p of ['/', '/exams', '/plan', '/learn', '/pyq', '/revision', '/vocabulary', '/tips', '/me']) expect(links).toContain(p);
  });

  it('marks the tab that owns the current page (longest prefix wins)', () => {
    expect(activeTabKey('/')).toBe('home');
    expect(activeTabKey('/learn/quant/percentage')).toBe('learn');
    expect(activeTabKey('/vocabulary')).toBe('learn');
    expect(activeTabKey('/learn/gk/revision')).toBe('revision');
    expect(activeTabKey('/mistakes')).toBe('revision');
    expect(activeTabKey('/pyq')).toBe('practice');
    expect(activeTabKey('/mock/abc')).toBe('practice');
    expect(activeTabKey('/mocks/p1')).toBe('practice');
    expect(activeTabKey('/plan/ido')).toBe('progress');
    expect(activeTabKey('/me')).toBe('progress');
    expect(activeTabKey('/meadow')).toBe(null); // a prefix must end at a "/" boundary
    expect(activeTabKey('/privacy')).toBe(null);
  });

  it('a group tab opens its menu, and Escape closes it and returns focus', async () => {
    const { user, nav } = renderNav('/pyq');
    const practice = within(nav).getByRole('button', { name: /Practice/ });
    expect(practice).toHaveClass('bg-indigo-600'); // current section
    expect(practice).toHaveAttribute('aria-expanded', 'false');
    await user.click(practice);
    expect(practice).toHaveAttribute('aria-expanded', 'true');
    expect(within(nav).getByRole('link', { name: /Previous years' papers/ })).toHaveAttribute('href', '/pyq');
    expect(within(nav).getByRole('link', { name: /Exams and mock tests/ })).toHaveAttribute('href', '/exams');
    await user.keyboard('{Escape}');
    expect(practice).toHaveAttribute('aria-expanded', 'false');
    expect(practice).toHaveFocus();
  });

  it('choosing a page from the menu navigates and closes the menu', async () => {
    const { user, nav } = renderNav('/');
    const learn = within(nav).getByRole('button', { name: /Learn/ });
    await user.click(learn);
    await user.click(within(nav).getByRole('link', { name: /Vocabulary Mastery/ }));
    expect(learn).toHaveAttribute('aria-expanded', 'false');
    expect(learn).toHaveClass('bg-indigo-600');
  });
});
