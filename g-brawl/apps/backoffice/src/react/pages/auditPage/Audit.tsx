import './audit.css';
import { useEffect, useState } from 'react';
import { request } from '../../api';
import { AuditTable } from '../dashboardPage/Dashboard';
import heroImg from '/assets/audit.webp';

export function AuditPage({ notify }: { notify: (m: string, b?: boolean) => void }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    setData(null);
    request(`/admin/audit?page=${page}&limit=25`)
      .then(setData)
      .catch((e) => notify(e.message, true));
  }, [page]);

  return (
    <div className="au-page">
      <div className="au-top">
        <div className="au-admin">ADMIN</div>
      </div>

      <header className="au-hero">
        <div className="au-hero-text">
          <div className="au-eyebrow">ESPACE D’ADMINISTRATION</div>
          <h2>Journal d’audit</h2>
          <p>Historique des opérations sensibles du back-office.</p>
        </div>
        <div className="au-hero-art" aria-hidden="true">
          <div className="au-bubble">Rien ne m’échappe, chef !</div>
          <img src={heroImg} alt="" />
        </div>
      </header>

      {!data ? (
        <div className="boot">Chargement du journal…</div>
      ) : (
        <>
          {data.items.length ? (
            <AuditTable items={data.items} />
          ) : (
            <div className="card empty">Aucune action enregistrée pour le moment.</div>
          )}
          <div className="pagination">
            <span>
              {data.total} action(s) · Page {data.page} sur {data.totalPages}
            </span>
            <div className="actions">
              <button
                type="button"
                className="btn secondary"
                disabled={page <= 1}
                onClick={() => setPage((x) => Math.max(1, x - 1))}
              >
                Précédent
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={page >= data.totalPages}
                onClick={() => setPage((x) => x + 1)}
              >
                Suivant
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}