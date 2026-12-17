import './dashboard.css';
import { useEffect, useState } from 'react';
import { request } from '../../api';
// Adapte ce chemin selon l'emplacement de ton dossier assets
import heroImg from '/assets/dashboard.webp';

const svgProps = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const StarIcon = () => (
  <svg {...svgProps}>
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" />
  </svg>
);
const UserIcon = () => (
  <svg {...svgProps}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="10" r="3" />
    <path d="M6.2 18.5c1.4-2.4 3.4-3.5 5.8-3.5s4.4 1.1 5.8 3.5" />
  </svg>
);
const ListIcon = () => (
  <svg {...svgProps}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <circle cx="4.5" cy="6" r=".8" />
    <circle cx="4.5" cy="12" r=".8" />
    <circle cx="4.5" cy="18" r=".8" />
  </svg>
);
const ArrowIcon = () => (
  <svg {...svgProps} width={18} height={18}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export function DashboardPage({
  notify,
  onNavigate,
}: {
  notify: (m: string, b?: boolean) => void;
  onNavigate: (p: any) => void;
}) {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    Promise.all([
      request('/power-ups/admin/catalog'),
      request('/avatars'),
      request('/admin/audit?page=1&limit=5'),
    ])
      .then(([p, a, l]) => setData({ p, a, l }))
      .catch((e) => notify(e.message, true));
  }, []);

  return (
    <div className="dash">
      <div className="dash-top">
        <div className="badge badge-admin">ADMIN</div>
      </div>

      <header className="hero">
        <div className="hero-text">
          <div className="hero-eyebrow">ESPACE D’ADMINISTRATION</div>
          <h2>Vue générale</h2>
          <p>Un aperçu rapide des outils d’administration.</p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-bubble">Bienvenue au QG, chef !</div>
          <img src={heroImg} alt="" />
        </div>
      </header>

      {!data ? (
        <div className="boot">Chargement des données…</div>
      ) : (
        <>
          <section className="grid">
            <article className="card stat-card">
              <div className="stat-icon"><StarIcon /></div>
              <div className="stat-body">
                <div className="stat-caption">BONUS ACTIFS</div>
                <div className="stat">
                  {data.p.filter((x: any) => x.active).length}
                  <span className="small"> / {data.p.length}</span>
                </div>
              </div>
              <div className="stat-foot">Disponibles dans le jeu</div>
            </article>

            <article className="card stat-card">
              <div className="stat-icon"><UserIcon /></div>
              <div className="stat-body">
                <div className="stat-caption">AVATARS ACTIFS</div>
                <div className="stat">
                  {data.a.filter((x: any) => x.isActive).length}
                  <span className="small"> / {data.a.length}</span>
                </div>
              </div>
              <div className="stat-foot">Dans le catalogue joueur</div>
            </article>

            <article className="card stat-card">
              <div className="stat-icon"><ListIcon /></div>
              <div className="stat-body">
                <div className="stat-caption">ACTIONS ADMIN</div>
                <div className="stat">{data.l.total}</div>
              </div>
              <div className="stat-foot">Événements enregistrés</div>
            </article>
          </section>

          <section className="section">
            <div className="section-head">
              <h3>Activité récente</h3>
              <button className="btn ghost btn-journal" onClick={() => onNavigate('audit')}>
                Tout le journal <ArrowIcon />
              </button>
            </div>
            {data.l.items.length ? (
              <AuditTable items={data.l.items} />
            ) : (
              <div className="card empty">Aucune action administrative enregistrée.</div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export function AuditTable({ items, includeUser = true }: { items: any[]; includeUser?: boolean }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Action</th>
            <th>Élément</th>
            {includeUser && <th>Administrateur</th>}
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
          {items.map((x: any) => (
            <tr key={x.id}>
              <td>
                <span className="badge badge-action">{x.action}</span>
              </td>
              <td>
                {x.entity || '—'}
                {x.entityId && ` · ${x.entityId.slice(0, 8)}`}
              </td>
              {includeUser && <td>{x.user?.nickname || 'Système'}</td>}
              <td>{new Date(x.createdAt).toLocaleString('fr-FR')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}