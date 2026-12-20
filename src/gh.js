'use strict';

const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);
const HOST = 'github.com';
const ENVIRONMENT_SOURCES = new Set(['GH_TOKEN', 'GITHUB_TOKEN']);
const LOGIN_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

async function runGh(args) {
  try {
    return await execFileAsync('gh', args, {
      timeout: args.includes('--no-refresh') ? 30000 : 0,
      maxBuffer: 1024 * 1024,
      windowsHide: true
    });
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error('GitHub CLI (gh) was not found by VS Code. Install it or add it to PATH, then restart VS Code.');
    }
    if (args.includes('--no-refresh') && /unknown flag:\s*--no-refresh\b/i.test(error.stderr || '')) {
      const unsupported = new Error('The installed GitHub CLI does not support --no-refresh.');
      unsupported.code = 'UNSUPPORTED_NO_REFRESH';
      throw unsupported;
    }
    if (/unknown flag:\s*--json\b/i.test(error.stderr || '')) {
      throw new Error('The installed GitHub CLI is too old. Update GitHub CLI and restart VS Code.');
    }
    if (error.killed) {
      throw new Error('GitHub CLI did not respond in time. Check your connection and refresh.');
    }
    throw new Error('GitHub CLI could not complete the request. Check your connection and GitHub CLI configuration, then refresh.');
  }
}

function parseStatus(output) {
  let data;
  try {
    data = JSON.parse(output);
  } catch {
    throw new Error('GitHub CLI returned an invalid status response. Update gh and try again.');
  }
  if (!data || !data.hosts || typeof data.hosts !== 'object' || Array.isArray(data.hosts)) {
    throw new Error('GitHub CLI returned an unexpected status response. Update gh and try again.');
  }
  const entries = data.hosts[HOST] ?? [];
  if (!Array.isArray(entries) || entries.some(entry =>
    !entry || typeof entry.login !== 'string' || typeof entry.active !== 'boolean' ||
    typeof entry.state !== 'string' || typeof entry.tokenSource !== 'string'
  )) {
    throw new Error('GitHub CLI returned an unexpected account response. Update gh and try again.');
  }
  return entries.map(({ login, active, state, tokenSource }) => ({
    login, active, state, tokenSource
  }));
}

async function getAccounts(run = runGh) {
  let result;
  try {
    result = await run(['auth', 'status', '--hostname', HOST, '--json', 'hosts', '--no-refresh']);
  } catch (error) {
    if (error.code !== 'UNSUPPORTED_NO_REFRESH') throw error;
    result = await run(['auth', 'status', '--hostname', HOST, '--json', 'hosts']);
  }
  const { stdout } = result;
  const accounts = parseStatus(stdout);
  const active = accounts.find(account => account.active && !account.login && account.state === 'success');
  if (active) {
    const result = await run(['api', '--hostname', HOST, 'user', '--jq', '.login']);
    const login = result.stdout.trim();
    if (!LOGIN_PATTERN.test(login)) {
      throw new Error('GitHub CLI could not identify the active account. Check your connection and refresh.');
    }
    active.login = login;
  }
  return accounts;
}

function hasEnvironmentOverride(accounts) {
  return accounts.some(account => account.active && ENVIRONMENT_SOURCES.has(account.tokenSource));
}

async function switchAccount(login) {
  if (typeof login !== 'string' || !LOGIN_PATTERN.test(login)) {
    throw new Error('The account name returned by GitHub CLI is invalid.');
  }
  await runGh(['auth', 'switch', '--hostname', HOST, '--user', login]);
}

async function removeAccount(login, run = runGh) {
  if (typeof login !== 'string' || !LOGIN_PATTERN.test(login)) {
    throw new Error('The account name returned by GitHub CLI is invalid.');
  }
  await run(['auth', 'logout', '--hostname', HOST, '--user', login]);
}

function addAccount(token, start = spawn) {
  if (typeof token !== 'string' || !token || /[\r\n]/.test(token)) {
    return Promise.reject(new Error('VS Code did not provide a valid GitHub credential.'));
  }
  return new Promise((resolve, reject) => {
    const child = start('gh', ['auth', 'login', '--hostname', HOST, '--with-token'], {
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

module.exports = { addAccount, getAccounts, hasEnvironmentOverride, parseStatus, removeAccount, switchAccount };
