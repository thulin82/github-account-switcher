'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('switches accounts, handles overrides, and signs in without a terminal', async t => {
  const commands = new Map();
  const messages = [];
  const switched = [];
  const added = [];
  const requests = [];
  let accounts = [
    { login: 'alice', active: true, state: 'success', tokenSource: 'keyring' },
    { login: 'bob', active: false, state: 'success', tokenSource: 'keyring' }
  ];
  let accepted = true;
  let tokenSource = 'keyring';
  let provider;
  const status = { show() {}, dispose() {} };
  const disposable = { dispose() {} };
  const vscode = {
    env: { remoteName: undefined },
    EventEmitter: class { constructor() { this.event = () => {}; } fire() {} dispose() {} },
    ThemeIcon: class { constructor(id) { this.id = id; } },
    TreeItem: class { constructor(label) { this.label = label; } },
    StatusBarAlignment: { Left: 1 },
    authentication: {
      getSession: async (...args) => {
        requests.push(args);
        return { accessToken: 'test-credential', account: { label: 'charlie' } };
      }
    },
    commands: { registerCommand(name, handler) { commands.set(name, handler); return disposable; } },
    window: {
      createStatusBarItem: () => status,
      registerTreeDataProvider(id, value) { provider = value; return disposable; },
      onDidChangeWindowState: () => disposable,
      showErrorMessage: message => { messages.push(message); },
      showWarningMessage: message => { messages.push(message); },
      showInformationMessage: async (message, options) => { messages.push(message); return options && accepted ? 'Continue' : undefined; }
    }
  };
  const ghPath = require.resolve('../src/gh');
  const originalGh = require.cache[ghPath];
  const actualGh = require('../src/gh');
  require.cache[ghPath].exports = {
    ...actualGh,
    getAccounts: async () => accounts.map(account => ({ ...account })),
    addAccount: async token => {
      added.push(token);
      accounts.push({ login: 'charlie', active: false, state: 'success', tokenSource });
    },
    switchAccount: async login => {
      switched.push(login);
      accounts = accounts.map(account => ({ ...account, active: account.login === login }));
    }
  };
  const originalLoad = Module._load;
  Module._load = function(request, ...args) {
    return request === 'vscode' ? vscode : originalLoad.call(this, request, ...args);
  };
  const extensionPath = require.resolve('../src/extension');
  delete require.cache[extensionPath];
  const extension = require(extensionPath);
  Module._load = originalLoad;
  const context = { subscriptions: [] };
  extension.activate(context);
  t.after(() => {
    for (const subscription of context.subscriptions) subscription.dispose();
    delete require.cache[extensionPath];
    if (originalGh) require.cache[ghPath] = originalGh;
    else delete require.cache[ghPath];
    Module._load = originalLoad;
  });

  await commands.get('githubAccountSwitcher.refresh')();
  assert.match(status.text, /alice/);
  assert.equal(provider.getChildren().length, 2);
  await commands.get('githubAccountSwitcher.switch')({ login: 'bob' });
  assert.deepEqual(switched, ['bob']);
  assert.match(status.text, /bob/);

  accounts[1].tokenSource = 'GH_TOKEN';
  await commands.get('githubAccountSwitcher.switch')({ login: 'alice' });
  assert.deepEqual(switched, ['bob']);
  assert.ok(messages.some(message => message.includes('overrides')));

  await commands.get('githubAccountSwitcher.add')();
  assert.equal(added.length, 0);
  accounts[1].tokenSource = 'keyring';
  accepted = false;
  await commands.get('githubAccountSwitcher.add')();
  assert.equal(requests.length, 0);
  accepted = true;
  await commands.get('githubAccountSwitcher.add')();
  assert.deepEqual(requests[0], ['github', ['repo', 'read:org', 'gist'], { forceNewSession: true }]);
  assert.deepEqual(added, ['test-credential']);
  assert.equal(provider.getChildren().length, 3);

  accounts = accounts.filter(account => account.login !== 'charlie');
  tokenSource = 'C:\\Users\\example\\gh\\hosts.yml';
  await commands.get('githubAccountSwitcher.add')();
  assert.ok(messages.some(message => message.includes('rather than the system credential store')));
});
