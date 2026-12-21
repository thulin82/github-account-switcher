'use strict';

const { runGh } = require('./gh-command');

const HOST = 'github.com';
const LOGIN_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

async function getAccounts(run = runGh) {
  const { stdout } = await readStatus(run);
  const accounts = parseStatus(stdout);
  const active = accounts.find(account => account.active && !account.login && account.state === 'success');
  if (active) await resolveActiveLogin(active, run);
  return accounts;
}

async function readStatus(run) {
  try {
    return await run(['auth', 'status', '--hostname', HOST, '--json', 'hosts', '--no-refresh']);
  } catch (error) {
    if (error.code !== 'UNSUPPORTED_NO_REFRESH') throw error;
    return run(['auth', 'status', '--hostname', HOST, '--json', 'hosts']);
  }
}

async function resolveActiveLogin(account, run) {
  const result = await run(['api', '--hostname', HOST, 'user', '--jq', '.login']);
  const login = result.stdout.trim();
  if (!LOGIN_PATTERN.test(login)) {
    throw new Error('GitHub CLI could not identify the active account. Check your connection and refresh.');
  }
  account.login = login;
}

function parseStatus(output) {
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

function parseJson(output) {
  try {
    return JSON.parse(output);
  } catch {
    throw new Error('GitHub CLI returned an invalid status response. Update gh and try again.');
  }
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validEntry(entry) {
  if (!entry) return false;
  return [
    typeof entry.login === 'string',
    typeof entry.active === 'boolean',
    typeof entry.state === 'string',
    typeof entry.tokenSource === 'string'
  ].every(Boolean);
}

module.exports = { getAccounts, parseStatus };
