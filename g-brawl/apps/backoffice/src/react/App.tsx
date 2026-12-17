import './App.css';
import { ReactNode, useEffect, useState } from 'react';
import { apiKey, sessionKey } from './api';
import { LoginPage } from './pages/loginPage/Login';
import { DashboardPage } from './pages/dashboardPage/Dashboard';
import { BonusesPage } from './pages/bonusesPage/Bonuses';
import { AvatarsPage } from './pages/avatarsPage/Avatars';
import { DictionaryPage } from './pages/dictionaryPage/Dictionary';
import { AuditPage } from './pages/auditPage/Audit';

type Page = 'overview' | 'powerups' | 'avatars' | 'dictionary' | 'audit';

/* ---------- Images des onglets (à placer dans /public) ----------
   idle   : œuf dans un nid, avec l'icône de l'onglet dessus
   active : hibou + œuf rouge dans le nid (peut être la même image pour tous) */
const ACTIVE_DEFAULT = '/assets/auditIcone.webp';

const tabImages: Record<Page, { idle: string; active?: string }> = {
  overview:   { idle: '/assets/dashboardIcone.webp' },
  powerups:   { idle: '/assets/bonusIcone.webp' },
  avatars:    { idle: '/assets/avatarIcone.webp' },
  dictionary: { idle: '/assets/dictionnaireicone.webp' },
  audit:      { idle: '/assets/aud.webp' },
};

const tabImage = (id: Page, isActive: boolean) =>
  isActive ? tabImages[id].active ?? ACTIVE_DEFAULT : tabImages[id].idle;

/* ---------- Icônes ---------- */
const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const icons: Record<Page, ReactNode> = {
  overview: (
    <Icon>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      <path d="M10 21v-6h4v6" />
    </Icon>
  ),
  powerups: (
    <Icon>
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9L12 3.5z" />
    </Icon>
  ),
  avatars: (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3.2" />
      <path d="M5.8 18.2c1.4-2.3 3.6-3.4 6.2-3.4s4.8 1.1 6.2 3.4" />
    </Icon>
  ),
  dictionary: (
    <Icon>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8.5 15.5l2-5.5 2 5.5M9.2 13.8h2.6M15 10v5.5" />
    </Icon>
  ),
  audit: (
    <Icon>
      <rect x="4" y="3" width="16" height="18" rx="2.5" />
      <path d="M8 8h.01M8 12h.01M8 16h.01M12 8h4M12 12h4M12 16h4" />
    </Icon>
  ),
};

const nav: [Page, string][] = [
  ['overview', 'Vue générale'],
  ['powerups', 'Bonus'],
  ['avatars', 'Avatars'],
  ['dictionary', 'Dictionnaire'],
  ['audit', 'Journal d’audit'],
];

/* Si l'image d'un nid manque, on la cache et on garde l'icône */
const hideBrokenImage = (e: React.SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.style.display = 'none';
  e.currentTarget.parentElement?.classList.add('no-img');
};

export function App() {
  const [session, setSession] = useState<any>(() => {
    try {
      return JSON.parse(localStorage.getItem(sessionKey) || 'null');
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState<Page>('overview');
  const [toast, setToast] = useState<{ message: string; bad: boolean } | null>(null);

  const notify = (message: string, bad = false) => {
    setToast({ message, bad });
    window.setTimeout(() => setToast(null), 4200);
  };

  useEffect(() => {
    const expire = () => setSession(null);
    window.addEventListener('gbrawl:session-expired', expire);
    return () => window.removeEventListener('gbrawl:session-expired', expire);
  }, []);

  useEffect(() => {
    if (session?.accessToken && session?.user?.role !== 'ADMIN') {
      setSession(null);
      localStorage.removeItem(sessionKey);
    }
  }, []);

  const signOut = () => {
    setSession(null);
    localStorage.removeItem(sessionKey);
  };

  const toastEl = toast && (
    <div className={`toast${toast.bad ? ' bad' : ''}`}>{toast.message}</div>
  );

  if (!session)
    return (
      <>
        <LoginPage
          onLogin={(s, api) => {
            localStorage.setItem(apiKey, api);
            localStorage.setItem(sessionKey, JSON.stringify(s));
            setSession(s);
          }}
          notify={notify}
        />
        {toastEl}
      </>
    );

  const props = { notify };
  const content =
    page === 'overview' ? (
      <DashboardPage {...props} onNavigate={setPage} />
    ) : page === 'powerups' ? (
      <BonusesPage {...props} />
    ) : page === 'avatars' ? (
      <AvatarsPage {...props} />
    ) : page === 'dictionary' ? (
      <DictionaryPage {...props} />
    ) : (
      <AuditPage {...props} />
    );

  const email: string = session.user.email ?? '';
  const initial = (email[0] ?? '?').toUpperCase();

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="rail-logo" title="G-BRAWL QG">
          <span className="rail-g">G</span>
          <span className="rail-qg">QG</span>
        </div>

        <div className="rail-divider" />

<nav className="nav">
  {nav.map(([id, label]) => {
    const isActive = page === id;
    return (
      <button
        type="button"
        key={id}
        className={`rail-tab${isActive ? ' active' : ''}`}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => setPage(id)}
      >
        <span className="rail-art">
          <img
            key={tabImage(id, isActive)}
            src={tabImage(id, isActive)}
            alt=""
            draggable={false}
            onError={hideBrokenImage}
          />
          <span className="rail-icon">{icons[id]}</span>
        </span>
        <span className="rail-label">{label}</span>
      </button>
    );
  })}
</nav>

        <div className="sidebar-bottom">
          <div className="rail-divider" />
          <div className="rail-avatar" title={email}>
            {initial}
          </div>
          <button
            type="button"
            className="rail-logout"
            onClick={signOut}
            aria-label="Déconnexion"
            title="Déconnexion"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
              <path d="M16 16l4-4-4-4M20 12H9" />
            </svg>
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="mobile-brand">G-BRAWL / ADMIN</div>
        {content}
      </main>

      <nav className="mobile-nav">
        {nav.map(([id, label]) => (
          <button
            type="button"
            key={id}
            className={page === id ? 'active' : ''}
            onClick={() => setPage(id)}
          >
            <span className="icon">{icons[id]}</span>
            {label}
          </button>
        ))}
      </nav>

      {toastEl}
    </div>
  );
}
