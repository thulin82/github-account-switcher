'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { addAccount, getAccounts, parseStatus, hasEnvironmentOverride, removeAccount, switchAccount } = require('../src/gh');

test('parses only github.com account metadata and excludes credentials', () => {
  const accounts = parseStatus(JSON.stringify({
    hosts: {
      'github.com': [
        { login: 'alice', active: true, state: 'success', tokenSource: 'keyring', token: 'secret' },
        { login: 'bob', active: false, state: 'error', tokenSource: 'keyring' }
      ],
      'enterprise.example': [{ login: 'other', active: true, state: 'success', tokenSource: 'keyring' }]
    }
  }));
  assert.deepEqual(accounts, [
    { login: 'alice', active: true, state: 'success', tokenSource: 'keyring' },
    { login: 'bob', active: false, state: 'error', tokenSource: 'keyring' }
  ]);
});

test('handles no accounts and rejects invalid output', () => {
  assert.deepEqual(parseStatus('{"hosts":{}}'), []);
  assert.throws(() => parseStatus('not json'), /invalid status/);
  assert.throws(() => parseStatus('{"hosts":{"github.com":[{}]}}'), /unexpected account/);
  assert.throws(() => parseStatus('{"hosts":[]}'), /unexpected status/);
});

test('recognizes active environment token overrides', () => {
  assert.equal(hasEnvironmentOverride([{ active: true, tokenSource: 'GH_TOKEN' }]), true);
  assert.equal(hasEnvironmentOverride([{ active: true, tokenSource: 'GITHUB_TOKEN' }]), true);
  assert.equal(hasEnvironmentOverride([{ active: false, tokenSource: 'GH_TOKEN' }]), false);
  assert.equal(hasEnvironmentOverride([{ active: true, tokenSource: 'keyring' }]), false);
});

test('resolves an authenticated legacy keyring account without a stored login', async () => {
  const calls = [];
  const accounts = await getAccounts(async args => {
    calls.push(args);
    if (args[0] === 'auth') {
      return { stdout: '{"hosts":{"github.com":[{"login":"","active":true,"state":"success","tokenSource":"keyring"}]}}' };
    }
    return { stdout: 'alice\n' };
  });
  assert.equal(accounts[0].login, 'alice');
  assert.deepEqual(calls[1], ['api', '--hostname', 'github.com', 'user', '--jq', '.login']);
});

test('does not resolve a failed active account or accept an invalid API login', async () => {
  const status = state => JSON.stringify({ hosts: { 'github.com': [
    { login: '', active: true, state, tokenSource: 'keyring' }
  ] } });
  let calls = 0;
  await getAccounts(async () => { calls++; return { stdout: status('error') }; });
  assert.equal(calls, 1);
  await assert.rejects(getAccounts(async args =>
    ({ stdout: args[0] === 'auth' ? status('success') : 'bad login' })
  ), /could not identify/);
});

test('falls back to older status syntax only when no-refresh is unsupported', async () => {
  const calls = [];
  const accounts = await getAccounts(async args => {
    calls.push(args);
    if (args.includes('--no-refresh')) {
      const error = new Error('unsupported');
      error.code = 'UNSUPPORTED_NO_REFRESH';
      throw error;
    }
    return { stdout: '{"hosts":{}}' };
  });
  assert.deepEqual(accounts, []);
  assert.equal(calls.length, 2);
  assert.ok(!calls[1].includes('--no-refresh'));
  await assert.rejects(getAccounts(async () => { throw new Error('network error'); }), /network error/);
});

test('sends credential through stdin, not command line, and reports errors', async () => {
  let command;
  let input;
  const start = (executable, args, options) => {
    command = { executable, args, options };
    const child = new EventEmitter();
    child.stdin = new EventEmitter();
    child.stdin.end = value => { input = value; process.nextTick(() => child.emit('close', 0)); };
    return child;
  };
  await addAccount('test-credential', start);
  assert.equal(input, 'test-credential');
  assert.equal(command.executable, 'gh');
  assert.deepEqual(command.args, ['auth', 'login', '--hostname', 'github.com', '--with-token']);
  assert.ok(!JSON.stringify(command).includes('test-credential'));
  await assert.rejects(addAccount('bad\ncredential', start), /valid GitHub credential/);
  await assert.rejects(addAccount('test-credential', () => {
    const child = new EventEmitter();
    child.stdin = new EventEmitter();
    child.stdin.end = () => process.nextTick(() => child.emit('close', 1));
    return child;
  }), /could not save/);
});

test('rejects invalid account names without invoking gh', async () => {
  await assert.rejects(switchAccount('--help'), /invalid/);
  await assert.rejects(switchAccount('alice; echo secret'), /invalid/);
});

test('removes only the specified account on github.com and propagates CLI failures', async () => {
  const calls = [];
  await removeAccount('alice', async args => { calls.push(args); });
  assert.deepEqual(calls, [['auth', 'logout', '--hostname', 'github.com', '--user', 'alice']]);
  await assert.rejects(removeAccount('--help', async () => assert.fail('must not run gh')), /invalid/);
  await assert.rejects(removeAccount('alice', async () => { throw new Error('logout failed'); }), /logout failed/);
});
