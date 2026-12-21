import type { Account } from './types';

const ENVIRONMENT_SOURCES = new Set(['GH_TOKEN', 'GITHUB_TOKEN']);

export function hasEnvironmentOverride(accounts: Account[]): boolean {
  return accounts.some(account => account.active && ENVIRONMENT_SOURCES.has(account.tokenSource));
}
