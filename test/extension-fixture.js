'use strict';

const Module = require('node:module');

function createHarness(t) {
  const state = {
    accounts: [
      { login: 'alice', active: true, state: 'success', tokenSource: 'keyring' },
      { login: 'bob', active: false, state: 'success', tokenSource: 'keyring' }
    ],
    accepted: true,
    added: [],
    messages: [],
    onRemoveConfirm: undefined,
    refreshes: 0,
    removeAccepted: false,
    removeFailure: false,
    removed: [],
    requests: [],
    switched: [],
    tokenSource: 'keyring'
  };
  const commands = new Map();
  const status = { show() {}, dispose() {} };
  const { vscode, getProvider } = createVscode(state, commands, status);
  const cleanup = installExtension(vscode, state);
  t.after(() => cleanup());
  return { commands, getProvider, messages: state.messages, state, status };
}

function createVscode(state, commands, status) {
  let provider;
  const disposable = { dispose() {} };
  const vscode = {
    EventEmitter: class { constructor() { this.event = () => {}; } fire() {} dispose() {} },
    ThemeIcon: class { constructor(id) { this.id = id; } },
    TreeItem: class { constructor(label) { this.label = label; } },
    StatusBarAlignment: { Left: 1 },
    authentication: {
      getSession: async (...args) => {
        state.requests.push(args);
        return { accessToken: 'test-credential', account: { label: 'charlie' } };
      }
    },
    commands: { registerCommand(name, handler) { commands.set(name, handler); return disposable; } },
    window: createWindow(state, status, disposable, value => { provider = value; })
  };
  return { vscode, getProvider: () => provider };
}

function createWindow(state, status, disposable, setProvider) {
  return {
    createStatusBarItem: () => status,
    registerTreeDataProvider(id, provider) { setProvider(provider); return disposable; },
    onDidChangeWindowState: () => disposable,
    showErrorMessage: message => { state.messages.push(message); },
    showWarningMessage: async (message, options) => {
      state.messages.push(message);
      if (options && state.onRemoveConfirm) state.onRemoveConfirm();
      return options && state.removeAccepted ? 'Remove' : undefined;
    },
    showInformationMessage: async (message, options) => {
      state.messages.push(message);
      return options && state.accepted ? 'Continue' : undefined;
    }
  };
}

function installExtension(vscode, state) {
  const ghPath = require.resolve('../src/gh');
  const originalGh = require.cache[ghPath];
  const actualGh = require('../src/gh');
  require.cache[ghPath].exports = createGhMock(actualGh, state);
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
  return () => {
    for (const subscription of context.subscriptions) subscription.dispose();
    delete require.cache[extensionPath];
    if (originalGh) require.cache[ghPath] = originalGh;
    else delete require.cache[ghPath];
    Module._load = originalLoad;
  };
}

function createGhMock(actualGh, state) {
  return {
    ...actualGh,
    getAccounts: async () => {
      state.refreshes++;
      return state.accounts.map(account => ({ ...account }));
    },
    addAccount: async token => {
      state.added.push(token);
      state.accounts.push({ login: 'charlie', active: false, state: 'success', tokenSource: state.tokenSource });
    },
    switchAccount: async login => {
      state.switched.push(login);
      state.accounts = state.accounts.map(account => ({ ...account, active: account.login === login }));
    },
    removeAccount: async login => removeFromMock(state, login)
  };
}

function removeFromMock(state, login) {
  state.removed.push(login);
  if (state.removeFailure) throw new Error('logout failed');
  const active = state.accounts.find(account => account.login === login).active;
  state.accounts = state.accounts.filter(account => account.login !== login);
  if (active && state.accounts.length) state.accounts[0].active = true;
}

module.exports = { createHarness };
