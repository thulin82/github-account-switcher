import { execFile, type ExecFileException } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface GhResult {
  stdout: string;
  stderr?: string;
}

interface GhError extends ExecFileException {
  stderr?: string;
  stdout?: string;
  killed?: boolean;
}

export async function runGh(args: string[]): Promise<GhResult> {
  try {
    return await execFileAsync('gh', args, {
      timeout: args.includes('--no-refresh') ? 30000 : 0,
      maxBuffer: 1024 * 1024,
      windowsHide: true
    });
  } catch (error) {
    throw explainGhError(error as GhError, args);
  }
}

function explainGhError(error: GhError, args: string[]): Error {
  if (error.code === 'ENOENT') {
    return new Error('GitHub CLI (gh) was not found by VS Code. Install it or add it to PATH, then restart VS Code.');
  }
  if (unsupportedNoRefresh(error, args)) {
    const unsupported = new Error('The installed GitHub CLI does not support --no-refresh.') as NodeJS.ErrnoException;
    unsupported.code = 'UNSUPPORTED_NO_REFRESH';
    return unsupported;
  }
  if (/unknown flag:\s*--json\b/i.test(error.stderr || '')) {
    return new Error('The installed GitHub CLI is too old. Update GitHub CLI and restart VS Code.');
  }
  if (error.killed) {
    return new Error('GitHub CLI did not respond in time. Check your connection and refresh.');
  }
  return new Error('GitHub CLI could not complete the request. Check your connection and GitHub CLI configuration, then refresh.');
}

function unsupportedNoRefresh(error: GhError, args: string[]): boolean {
  return args.includes('--no-refresh') && /unknown flag:\s*--no-refresh\b/i.test(error.stderr || '');
}
