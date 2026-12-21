import { spawn } from 'node:child_process';

export function addAccount(token: string, start: typeof spawn = spawn): Promise<void> {
  if (!validCredential(token)) {
    return Promise.reject(new Error('VS Code did not provide a valid GitHub credential.'));
  }
  return new Promise<void>((resolve, reject) => {
    const child = start('gh', ['auth', 'login', '--hostname', 'github.com', '--with-token'], {
      stdio: ['pipe', 'ignore', 'ignore'],
      windowsHide: true
    });
    let failed = false;
    child.on('error', () => {
      failed = true;
      reject(new Error('Could not start GitHub CLI to save the account.'));
    });
    child.stdin.on('error', () => {
      failed = true;
      reject(new Error('Could not pass the credential to GitHub CLI.'));
    });
    child.on('close', code => {
      if (failed) return;
      if (code === 0) resolve();
      else reject(new Error('GitHub CLI could not save the account. Check your connection, token permissions, and GitHub CLI configuration.'));
    });
    child.stdin.end(token);
  });
}

function validCredential(token: unknown): token is string {
  return typeof token === 'string' && token.length > 0 && !/[\r\n]/.test(token);
}
