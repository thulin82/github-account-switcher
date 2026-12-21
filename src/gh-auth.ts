import { runGh } from './gh-command';

const HOST = 'github.com';
const LOGIN_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

export async function switchAccount(login: string): Promise<void> {
  validateLogin(login);
  await runGh(['auth', 'switch', '--hostname', HOST, '--user', login]);
}

export async function removeAccount(login: string, run: (args: string[]) => Promise<unknown> = runGh): Promise<void> {
  validateLogin(login);
  await run(['auth', 'logout', '--hostname', HOST, '--user', login]);
}

function validateLogin(login: string): void {
  if (typeof login !== 'string' || !LOGIN_PATTERN.test(login)) {
    throw new Error('The account name returned by GitHub CLI is invalid.');
  }
}
