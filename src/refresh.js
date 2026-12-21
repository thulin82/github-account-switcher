'use strict';

function createRefresher(gh, state, changes, render) {
  let refreshPromise;
  return async function refresh(force = false) {
    if (refreshPromise) {
      await refreshPromise;
      if (!force) return;
    }
    state.loading = true;
    changes.fire();
    refreshPromise = (async () => {
      try {
        state.accounts = await gh.getAccounts();
        state.error = undefined;
      } catch (error) {
        state.error = error.message;
      } finally {
        state.loading = false;
        refreshPromise = undefined;
        render();
      }
    })();
    return refreshPromise;
  };
}

module.exports = { createRefresher };
