import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ModelPapersPage from '../pages/ModelPapersPage';
import { DataSourceProvider } from '../app/DataSourceContext';
import { createFixtureDataSource } from '../lib/dataSource';
import { clearResourceCache } from '../hooks/useResource';
import { languageStore } from '../hooks/useLanguagePreference';
import { examStore } from '../lib/examStore';

const t = (en, bn) => ({ en, bn });
const sections = [
  { subject: 'english', name: t('English', 'ইংরেজি'), count: 30 },
  { subject: 'gs', name: t('General Studies', 'সাধারণ পাঠ'), count: 40 },
  { subject: 'quant', name: t('Arithmetic', 'পাটিগণিত'), count: 30 },
];
const paper = (n, extra = {}) => ({
  code: `CLK-MP-${n}`, number: n, title: t(`WBPSC Clerkship Part-I · Model Paper ${n}`, `মডেল প্রশ্নপত্র ${n}`),
  questionCount: 100, minutes: 90, marking: { positive: 1, negative: 0.25 }, sections, available: true, attempts: 0, best: null, ...extra,
});
const LIST = {
  exam: 'WBPSC_CLERKSHIP',
  pattern: { minutes: 90, marking: { positive: 1, negative: 0.25 }, sections },
  papers: [
    paper(1, { attempts: 2, best: { score: 61.5, maxScore: 100, sessionId: 's-old' } }),
    paper(2),
    paper(3, { available: false }),
  ],
};
const SESSION = {
  sessionId: 's-new',
  status: 'ACTIVE',
  config: { category: 'WBPSC', subject: 'full_paper', questionCount: 1, timeLimitMinutes: 90, perQuestionTimer: false, allowPause: false, language: 'bn', markingScheme: { positive: 1, negative: 0.25, basis: 'OFFICIAL' } },
  topicNames: { grammar: t('Grammar', 'ব্যাকরণ') },
  startedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 90 * 60_000).toISOString(),
  questions: [{ questionId: 'q1', seq: 1, stem: t('Q', 'প্র'), options: [{ optionId: 'a', text: t('A', 'ক') }, { optionId: 'b', text: t('B', 'খ') }] }],
};

function Location() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

function renderPage(overrides = {}) {
  const source = { ...createFixtureDataSource({ latencyMs: 0 }), listModelPapers: vi.fn(async () => LIST), startModelPaper: vi.fn(async () => SESSION), ...overrides };
  const user = userEvent.setup();
  render(
    <DataSourceProvider source={source}>
      <MemoryRouter initialEntries={['/model-papers']}>
        <Routes>
          <Route path="/model-papers" element={<ModelPapersPage />} />
          <Route path="*" element={null} />
        </Routes>
        <Location />
      </MemoryRouter>
    </DataSourceProvider>,
  );
  return { user, source };
}

beforeEach(() => {
  clearResourceCache();
  act(() => languageStore.set('en'));
});

describe('model papers page', () => {
  it('shows each paper level and filters papers by level', async () => {
    const levels = [{ code: 'easy', name: t('Easy', 'সহজ') }, { code: 'standard', name: t('Exam level', 'পরীক্ষার মান') }, { code: 'hard', name: t('Hard', 'কঠিন') }];
    const lv = (code) => ({ level: code, levelName: levels.find((l) => l.code === code).name });
    const list = { ...LIST, levels, papers: [paper(1, lv('standard')), paper(6, lv('easy')), paper(7, lv('easy')), paper(13, lv('hard'))] };
    const { user } = renderPage({ listModelPapers: vi.fn(async () => list) });
    const cards = () => screen.getAllByRole('listitem').filter((li) => li.querySelector('h2'));
    expect(await screen.findByRole('radio', { name: /^Easy.*2$/ })).toBeInTheDocument();
    expect(cards()).toHaveLength(4);
    expect(within(cards()[0]).getByText('Exam level')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Hard.*1$/ }));
    expect(cards()).toHaveLength(1);
    expect(within(cards()[0]).getByText('WBPSC Clerkship Part-I · Model Paper 13')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^All/ }));
    expect(cards()).toHaveLength(4);
  });

  it('shows the official pattern, each paper with its sections, best score and an unavailable paper', async () => {
    renderPage();
    expect(await screen.findByText(/100 questions · 90 minutes · \+1 for a right answer, −0.25 for a wrong one/)).toBeInTheDocument();
    const cards = screen.getAllByRole('listitem').filter((li) => li.querySelector('h2'));
    expect(cards).toHaveLength(3);
    expect(within(cards[0]).getByText('Best: 61.5 / 100')).toBeInTheDocument();
    expect(within(cards[0]).getByRole('link', { name: /See report/ })).toHaveAttribute('href', '/mock/s-old');
    expect(within(cards[0]).getByRole('button', { name: /Take again/ })).toBeInTheDocument();
    expect(within(cards[1]).getByRole('button', { name: /Start paper/ })).toBeInTheDocument();
    expect(within(cards[2]).queryByRole('button')).toBeNull();
    expect(within(cards[2]).getByText('Being updated')).toBeInTheDocument();
  });

  it('starts a paper in the chosen language and opens the timed test page', async () => {
    const put = vi.spyOn(examStore, 'put').mockResolvedValue(undefined);
    const { user, source } = renderPage();
    const langs = await screen.findByRole('radiogroup', { name: 'Question language' });
    await user.click(within(langs).getByRole('radio', { name: 'বাংলা' }));
    const card = screen.getAllByRole('listitem').filter((li) => li.querySelector('h2'))[1];
    await user.click(within(card).getByRole('button', { name: /Start paper/ }));
    expect(source.startModelPaper).toHaveBeenCalledWith('CLK-MP-2', { language: 'bn' });
    expect(put).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 's-new', meta: expect.objectContaining({ subject: 'full_paper', topicNames: SESSION.topicNames, topicPath: '/model-papers' }) }));
    expect(screen.getByTestId('path').textContent).toBe('/mock/s-new');
    put.mockRestore();
    act(() => languageStore.set('en'));
  });

  it('says so when a paper cannot start', async () => {
    const { user } = renderPage({ startModelPaper: vi.fn(async () => { throw new Error('503'); }) });
    const card = (await screen.findAllByRole('listitem')).filter((li) => li.querySelector('h2'))[1];
    await user.click(within(card).getByRole('button', { name: /Start paper/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start the paper');
    expect(screen.getByTestId('path').textContent).toBe('/model-papers');
  });
});
