const runtime = globalThis.__EDTECH_CONFIG__;

export const API_BASE = String(runtime?.apiBaseUrl ?? import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
if (!API_BASE) throw new Error('PUBLIC_API_BASE_URL (or VITE_API_BASE_URL in development) is required');

export const DAILY_GOAL = Number(runtime?.dailyGoal ?? import.meta.env.VITE_DAILY_GOAL);
if (!Number.isSafeInteger(DAILY_GOAL) || DAILY_GOAL < 1) throw new Error('DAILY_GOAL must be a positive integer');

export const USE_FIXTURES = (runtime?.useFixtures ?? import.meta.env.VITE_USE_FIXTURES) === true
  || (runtime?.useFixtures ?? import.meta.env.VITE_USE_FIXTURES) === 'true';
