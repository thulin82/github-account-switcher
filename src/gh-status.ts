import { runGh, type GhResult } from './gh-command';
import type { Account } from './types';

const HOST = 'github.com';
const LOGIN_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

type RunGh = (args: string[]) => Promise<GhResult>;


export async function getAccounts(run: RunGh = runGh): Promise<Account[]> {
  const { stdout } = await readStatus(run);
  const accounts = parseStatus(stdout);
  const active = accounts.find(account => account.active && !account.login && account.state === 'success');
  if (active) await resolveActiveLogin(active, run);
  return accounts;
}

async function readStatus(run: RunGh): Promise<GhResult> {
  try {
    return await run(['auth', 'status', '--hostname', HOST, '--json', 'hosts', '--no-refresh']);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'UNSUPPORTED_NO_REFRESH') throw error;
    return run(['auth', 'status', '--hostname', HOST, '--json', 'hosts']);
  }
}

async function resolveActiveLogin(account: Account, run: RunGh): Promise<void> {
  const result = await run(['api', '--hostname', HOST, 'user', '--jq', '.login']);
  const login = result.stdout.trim();
  if (!LOGIN_PATTERN.test(login)) {
    throw new Error('GitHub CLI could not identify the active account. Check your connection and refresh.');
  }
  account.login = login;
}

export function parseStatus(output: string): Account[] {
  const data = parseJson(output);
  if (!isObject(data) || !isObject(data.hosts)) {
    throw new Error('GitHub CLI returned an unexpected status response. Update gh and try again.');
  }
  const entries = data.hosts[HOST] ?? [];
  if (!Array.isArray(entries) || entries.some(entry => !validEntry(entry))) {
    throw new Error('GitHub CLI returned an unexpected account response. Update gh and try again.');
  }
  return entries.map(({ login, active, state, tokenSource }) => ({ login, active, state, tokenSource }));
}

function parseJson(output: string): unknown {
  try {
    return JSON.parse(output);
  } catch {
    throw new Error('GitHub CLI returned an invalid status response. Update gh and try again.');
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validEntry(entry: unknown): entry is Account {
  if (!isObject(entry)) return false;
  return [
    typeof entry.login === 'string',
    typeof entry.active === 'boolean',
    typeof entry.state === 'string',
    typeof entry.tokenSource === 'string'
  ].every(Boolean);
}
