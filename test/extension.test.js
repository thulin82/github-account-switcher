'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('./extension-fixture');

test('switches accounts and blocks switching when an environment token overrides gh', async t => {
  const { commands, getProvider, messages, state, status } = createHarness(t);
  await commands.get('githubAccountSwitcher.refresh')();
  assert.match(status.text, /alice/);
  assert.equal(getProvider().getChildren().length, 2);

  await commands.get('githubAccountSwitcher.switch')({ login: 'bob' });
  assert.deepEqual(state.switched, ['bob']);
  assert.match(status.text, /bob/);

  state.accounts[1].tokenSource = 'GH_TOKEN';
  await commands.get('githubAccountSwitcher.switch')({ login: 'alice' });
  assert.deepEqual(state.switched, ['bob']);
  assert.ok(messages.some(message => message.includes('overrides')));
});

test('adds an account through VS Code authentication and warns about plaintext storage', async t => {
  const { commands, getProvider, messages, state } = createHarness(t);
  state.accepted = false;
  await commands.get('githubAccountSwitcher.add')();
  assert.equal(state.requests.length, 0);

  state.accepted = true;
  await commands.get('githubAccountSwitcher.add')();
  assert.deepEqual(state.requests[0], ['github', ['repo', 'read:org', 'gist'], { forceNewSession: true }]);
  assert.deepEqual(state.added, ['test-credential']);
  assert.equal(getProvider().getChildren().length, 3);

  state.accounts = state.accounts.filter(account => account.login !== 'charlie');
  state.tokenSource = 'C:\\Users\\example\\gh\\hosts.yml';
  await commands.get('githubAccountSwitcher.add')();
  assert.ok(messages.some(message => message.includes('rather than the system credential store')));
});

test('confirms removals, rechecks accounts, and reports logout failures', async t => {
  const { commands, getProvider, messages, state } = createHarness(t);
  state.accounts[0].active = false;
  state.accounts[1].active = true;
  await commands.get('githubAccountSwitcher.refresh')();
  let bob = getProvider().getChildren().find(item => item.label === 'bob');
  await commands.get('githubAccountSwitcher.remove')(bob);
  assert.deepEqual(state.removed, []);
  assert.ok(messages.some(message => message.includes('active account') && message.includes('github.com')));

  state.removeAccepted = true;
  state.accounts[1].tokenSource = 'GH_TOKEN';
  await commands.get('githubAccountSwitcher.remove')(bob);
  assert.deepEqual(state.removed, []);
  state.accounts[1].tokenSource = 'keyring';

  state.onRemoveConfirm = () => { state.accounts[1].active = false; state.accounts[0].active = true; };
  await commands.get('githubAccountSwitcher.remove')(bob);
  assert.deepEqual(state.removed, []);
  assert.ok(messages.some(message => message.includes('accounts changed')));
  state.onRemoveConfirm = undefined;

  state.removeFailure = true;
  const beforeFailure = state.refreshes;
  await commands.get('githubAccountSwitcher.remove')(bob);
  assert.deepEqual(state.removed, ['bob']);
  assert.ok(messages.some(message => message.includes('Could not remove bob') && message.includes('logout failed')));
  assert.ok(state.refreshes >= beforeFailure + 3);
  assert.ok(getProvider().getChildren().some(item => item.label === 'bob'));
});

test('removes accounts and updates the active-account view', async t => {
  const { commands, getProvider, messages, state, status } = createHarness(t);
  state.accounts.push({ login: 'charlie', active: false, state: 'success', tokenSource: 'keyring' });
  state.removeAccepted = true;
  await commands.get('githubAccountSwitcher.refresh')();
  const bob = getProvider().getChildren().find(item => item.label === 'bob');
  assert.equal(bob.contextValue, 'account');

  await commands.get('githubAccountSwitcher.remove')(bob);
  assert.deepEqual(state.removed, ['bob']);
  assert.deepEqual(getProvider().getChildren().map(item => item.label), ['alice', 'charlie']);
  assert.match(status.text, /alice/);

  const alice = getProvider().getChildren().find(item => item.label === 'alice');
  await commands.get('githubAccountSwitcher.remove')(alice);
  assert.deepEqual(getProvider().getChildren().map(item => item.label), ['charlie']);
  assert.match(status.text, /charlie/);

  await commands.get('githubAccountSwitcher.remove')(bob);
  assert.deepEqual(state.removed, ['bob', 'alice']);
  assert.ok(messages.some(message => message.includes('no longer available')));
  await commands.get('githubAccountSwitcher.remove')(getProvider().getChildren()[0]);
  assert.equal(getProvider().getChildren()[0].label, 'Add a GitHub CLI account');
  assert.match(status.text, /Sign in to gh/);
});
