import './bonuses.css';
import { useEffect, useState } from 'react';
import { request } from '../../api';
// Adapte le chemin selon ta structure
import heroImg from '/assets/bonus.webp';

const EggIcon = () => (
  <svg width="26" height="32" viewBox="0 0 26 32" fill="none">
    <path
      d="M13 2C7.5 2 2.5 12 2.5 19.5 2.5 25.8 7.2 30 13 30s10.5-4.2 10.5-10.5C23.5 12 18.5 2 13 2Z"
      fill="#EF4444"
      stroke="#B4232B"
      strokeWidth="2"
    />
    <ellipse cx="9.5" cy="14" rx="2.6" ry="4" fill="#fff" fillOpacity=".55" transform="rotate(18 9.5 14)" />
  </svg>
);

export function BonusesPage({ notify }: { notify: (m: string, b?: boolean) => void }) {
  const [items, setItems] = useState<any[]>([]);
  const [busy, setBusy] = useState(true);

  async function load() {
    try {
      setItems(await request('/power-ups/admin/catalog'));
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function save(item: any, update: any) {
    try {
      await request(`/power-ups/admin/${encodeURIComponent(item.code)}`, {
        method: 'PATCH',
        body: JSON.stringify(update),
      });
      notify('Bonus mis à jour.');
      await load();
    } catch (e) {
      notify((e as Error).message, true);
    }
  }

  return (
    <div className="bonus-page">
      <div className="bonus-top">
        <div className="bonus-admin">ADMIN</div>
      </div>

      <header className="bonus-hero">
        <div className="bonus-hero-text">
          <div className="bonus-eyebrow">ESPACE D’ADMINISTRATION</div>
          <h2>Bonus</h2>
          <p>Ajuste les coûts et les modes où chaque bonus est proposé.</p>
        </div>
        <img className="bonus-hero-img" src={heroImg} alt="" aria-hidden="true" />
      </header>

      {busy ? (
        <div className="boot">Chargement du catalogue…</div>
      ) : (
        <section className="bonus-grid">
  {items.map((item) => (
    <article className="bn-card" key={item.code}>
      <div className="bn-head">
        <div className="bn-icon">
          <EggIcon />
        </div>
        <div className="bn-info">
          <h3 className="bn-title">{item.name}</h3>
          <p className="bn-desc">{item.description}</p>
        </div>
        <span className={`bn-state ${item.active ? '' : 'off'}`}>
          {item.active ? 'ACTIF' : 'INACTIF'}
        </span>
      </div>

      <div className="bn-body">
        <label className="bn-cost">
          <span className="bn-label">Coût en points</span>
          <input
            className="bn-input"
            type="number"
            min="0"
            max="10000"
            step="1"
            defaultValue={item.cost}
            data-cost
          />
        </label>

        <div className="bn-side">
          <div className="bn-checks">
            <label className="bn-check">
              <input type="checkbox" defaultChecked={item.availableInSolo} data-solo />
              <span>Partie solo</span>
            </label>
            <label className="bn-check">
              <input type="checkbox" defaultChecked={item.availableInMulti} data-multi />
              <span>Multijoueur</span>
            </label>
          </div>

          <div className="bn-actions">
            <button
              className="bn-btn bn-btn-secondary"
              onClick={(e) => {
                const c = e.currentTarget.closest('.bn-card')!;
                const cost = Number((c.querySelector('[data-cost]') as HTMLInputElement).value);
                if (!Number.isInteger(cost) || cost < 0 || cost > 10000)
                  return notify('Le coût doit être un entier entre 0 et 10 000.', true);
                save(item, {
                  cost,
                  availableInSolo: (c.querySelector('[data-solo]') as HTMLInputElement).checked,
                  availableInMulti: (c.querySelector('[data-multi]') as HTMLInputElement).checked,
                });
              }}
            >
              Enregistrer
            </button>
            <button
              className={`bn-btn ${item.active ? 'bn-btn-danger' : 'bn-btn-success'}`}
              onClick={() => save(item, { active: !item.active })}
            >
              {item.active ? 'Désactiver' : 'Activer'}
            </button>
          </div>
        </div>
      </div>
    </article>
  ))}
</section>
      )}
    </div>
  );
}