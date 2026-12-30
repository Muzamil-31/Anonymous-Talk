"use client";

import type { Session } from "next-auth";
import { getSession, SessionProvider as NextAuthProvider, useSession } from "next-auth/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { QueryProvider } from "./query-provider";

function sessionKey(session: Session) {
  return `${session.user.id}:${session.expires}`;
}

type ReplaceSession = (session: Session | null, checkedScope?: string) => void;

function AccountQueries({ children, session, checkedScope, replace }: {
  children: ReactNode;
  session: Session;
  checkedScope?: string;
  replace: ReplaceSession;
}) {
  const active = useRef(false);
  const [checking, setChecking] = useState(false);

  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function reconcile() {
    if (!active.current) return;
    setChecking(true);
    const scope = sessionKey(session);
    // A second denial of the same verified login must not start a refresh loop.
    if (checkedScope === scope) {
      replace(null);
      return;
    }
    const fresh = await getSession({ broadcast: false }).catch(() => null);
    if (!active.current) return;
    if (!fresh?.user?.id || !(Date.parse(fresh.expires) > Date.now())) {
      replace(null);
      return;
    }
    replace(fresh, sessionKey(fresh) === scope ? scope : undefined);
  }

  // Unmount observers while the old NextAuth provider still receives cross-tab events.
  if (checking) return null;
  return (
    <QueryProvider accountId={session.user.id} onUnauthorized={() => void reconcile()}>
      {children}
    </QueryProvider>
  );
}

function SessionCache({
  children,
  replace,
  checkedScope,
}: {
  children: ReactNode;
  replace: ReplaceSession;
  checkedScope?: string;
}) {
  const { data: session } = useSession();
  const expires = session?.expires;

  useEffect(() => {
    if (!expires) return;
    const deadline = Date.parse(expires);
    let timer: number;
    const checkExpiry = () => {
      window.clearTimeout(timer);
      const remaining = deadline - Date.now();
      if (!Number.isFinite(remaining) || remaining <= 0) {
        replace(null);
        return;
      }
      timer = window.setTimeout(checkExpiry, remaining);
    };
    // The server fixes expiry at sign-in. Also check after a suspended tab resumes.
    checkExpiry();
    document.addEventListener("visibilitychange", checkExpiry);
    window.addEventListener("pageshow", checkExpiry);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkExpiry);
      window.removeEventListener("pageshow", checkExpiry);
    };
  }, [expires, replace]);

  // Switch clients during render so a new account cannot observe the old cache.
  if (!session) return <QueryProvider>{children}</QueryProvider>;
  return (
    <AccountQueries key={sessionKey(session)} session={session} replace={replace} checkedScope={checkedScope}>
      {children}
    </AccountQueries>
  );
}

// NextAuth v4 clears its shared session on unmount. Finish that cleanup before
// seeding the replacement provider, so it does not issue a second session GET.
function SessionHandoff({ onReady }: { onReady: () => void }) {
  useEffect(() => { onReady(); }, [onReady]);
  return null;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{
    initial?: Session | null;
    checkedScope?: string;
    switching: boolean;
  }>({ switching: false });
  const replace = useCallback<ReplaceSession>((initial, checkedScope) => {
    setState({ initial, checkedScope, switching: true });
  }, []);
  const ready = useCallback(() => {
    setState(current => ({ ...current, switching: false }));
  }, []);

  if (state.switching) return <SessionHandoff onReady={ready} />;
  return (
    <NextAuthProvider session={state.initial} refetchOnWindowFocus refetchWhenOffline={false}>
      <SessionCache replace={replace} checkedScope={state.checkedScope}>{children}</SessionCache>
    </NextAuthProvider>
  );
}
