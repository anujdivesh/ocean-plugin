import React, { useEffect, useState } from 'react';
import TokenError from './TokenError';
import { validateTokenOnLoad, extractTokenFromURL, getStoredToken } from '../utils/tokenValidator';

// Login is on unless a build sets REACT_APP_DISABLE_AUTH=true (local dev only:
// put it in .env.development.local, which is gitignored, never in a production
// build). Saving risk thresholds also needs the login on the server side.
export const AUTH_DISABLED = process.env.REACT_APP_DISABLE_AUTH === 'true';

// Shows the widget only to a user with a valid ocean-plugin token (?token= in the
// URL, or one stored by an earlier visit), using the same checks as the other widgets.
function AuthGate({ children }) {
  const [state, setState] = useState(AUTH_DISABLED ? 'ok' : 'checking');

  useEffect(() => {
    if (AUTH_DISABLED) return undefined;
    if (!extractTokenFromURL('token') && !getStoredToken()) {
      setState('no_token');
      return undefined;
    }
    let cancelled = false;
    let outcome = 'invalid_token';
    validateTokenOnLoad(
      () => { outcome = 'ok'; },
      () => { outcome = 'invalid_token'; },
      () => { outcome = 'invalid_country'; }
    )
      .then(() => { if (!cancelled) setState(outcome); })
      .catch(() => { if (!cancelled) setState('network_error'); });
    return () => { cancelled = true; };
  }, []);

  if (state === 'ok') return children;
  if (state === 'checking') {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        fontFamily: 'Arial, sans-serif',
        backgroundColor: 'var(--color-background)'
      }}>
        <div style={{ textAlign: 'center', padding: '2rem' }}>
          <h3>Checking your login...</h3>
        </div>
      </div>
    );
  }
  return <TokenError errorType={state} />;
}

export default AuthGate;
