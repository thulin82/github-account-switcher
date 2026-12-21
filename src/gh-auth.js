'use strict';

const { runGh } = require('./gh-command');

const HOST = 'github.com';
const ENVIRONMENT_SOURCES = new Set(['GH_TOKEN', 'GITHUB_TOKEN']);
const LOGIN_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

function hasEnvironmentOverride(accounts) {
  return accounts.some(account => account.active && ENVIRONMENT_SOURCES.has(account.tokenSource));
}

async function switchAccount(login) {
  validateLogin(login);
  await runGh(['auth', 'switch', '--hostname', HOST, '--user', login]);
}

async function removeAccount(login, run = runGh) {
  validateLogin(login);
  await run(['auth', 'logout', '--hostname', HOST, '--user', login]);
}

function validateLogin(login) {
  if (typeof login !== 'string' || !LOGIN_PATTERN.test(login)) {
    throw new Error('The account name returned by GitHub CLI is invalid.');
  }
}

module.exports = { hasEnvironmentOverride, removeAccount, switchAccount };
