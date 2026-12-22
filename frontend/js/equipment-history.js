(function () {
  let maps = null;
  let loadingPromise = null;

  function norm(val) {
    return String(val || '').trim().toLowerCase();
  }

  function compact(val) {
    return norm(val).replace(/\s+/g, '');
  }

  function addUnique(map, key, id) {
    if (!key) return;
    if (map.has(key) && map.get(key) !== id) {
      map.set(key, null); // ambiguo / duplicado: no usar este índice
    } else {
      map.set(key, id);
    }
  }

  async function ensureEquipmentMap() {
    if (maps) return maps;
    if (loadingPromise) return loadingPromise;
    loadingPromise = fetch('/api/operations/lookups', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : { equipment: [] }))
      .then(data => {
        const sn = new Map();
        const model = new Map();
        const unit = new Map();
        const modelUnit = new Map();
        const qr = new Map();

        (data.equipment || []).forEach(e => {
          const id = e.id;
          const rawQr = norm(e.qr_code);
          if (rawQr) {
            addUnique(qr, rawQr, id);
            addUnique(qr, compact(rawQr), id);
          }

          const rawSn = norm(e.serial_number || e.serial);
          if (rawSn && rawSn !== 'n/a') {
            addUnique(sn, rawSn, id);
            addUnique(sn, compact(rawSn), id);
          }

          const rawModel = norm(e.model);
          const rawUnit = norm(e.unit_number);
          if (rawModel) {
            addUnique(model, rawModel, id);
            addUnique(model, compact(rawModel), id);
          }
          if (rawUnit) {
            addUnique(unit, rawUnit, id);
            addUnique(unit, compact(rawUnit), id);
          }
          if (rawModel && rawUnit) {
            const key = `${compact(rawModel)}|${compact(rawUnit)}`;
            addUnique(modelUnit, key, id);
          }
        });

        maps = { sn, model, unit, modelUnit, qr };
        return maps;
      })
      .finally(() => { loadingPromise = null; });
    return loadingPromise;
  }

  async function openFallbackHistoryModal(eqId) {
    if (typeof window._pctShowEquipmentHistory === 'function') {
      return window._pctShowEquipmentHistory(eqId);
    }
    const res = await fetch(`/api/equipment/${eqId}/history`, { credentials: 'include' });
    const data = await res.json();
    const eq = data.equipment || {};
    const hist = data.history || [];
    alert(`Equipment: ${eq.name || ''} (S/N: ${eq.serial_number || 'N/A'})\nCurrent Status: ${eq.status || 'Available'}\nTransitions: ${hist.length}`);
  }

  function findEquipmentId(txt, m) {
    const qrMatch = txt.match(/PCT-EQ-\d+/i);
    if (qrMatch) {
      const byQr = m.qr.get(norm(qrMatch[0])) || m.qr.get(compact(qrMatch[0]));
      if (byQr) return byQr;
    }

    const snMatch = txt.match(/S\/N:\s*([^\|\n\r]+)/i);
    if (snMatch) {
      const rawSn = norm(snMatch[1]);
      if (rawSn && rawSn !== 'n/a') {
        const bySn = m.sn.get(rawSn) || m.sn.get(compact(rawSn));
        if (bySn) return bySn;
      }
    }

    const modelMatch = txt.match(/Model:\s*([^\|\n\r]+)/i);
    const unitMatch = txt.match(/Unit\s*#?:\s*([^\|\n\r]+)/i);
    const rawModel = modelMatch ? compact(modelMatch[1]) : '';
    const rawUnit = unitMatch ? compact(unitMatch[1]) : '';

    if (rawModel && rawUnit) {
      const byBoth = m.modelUnit.get(`${rawModel}|${rawUnit}`);
      if (byBoth) return byBoth;
    }

    if (rawModel) {
      const byModel = m.model.get(rawModel);
      if (byModel) return byModel;
    }

    if (rawUnit) {
      const byUnit = m.unit.get(rawUnit);
      if (byUnit) return byUnit;
    }

    return null;
  }

  async function hookEquipmentCards() {
    const heading = Array.from(document.querySelectorAll('h1, h2, h3')).find(
      el => /Equipment Fleet/i.test(el.textContent || '')
    );
    if (!heading) return;

    const eqMaps = await ensureEquipmentMap();
    if (!eqMaps) return;

    const root = heading.closest('section') || heading.parentElement?.parentElement || document.body;
    Array.from(root.querySelectorAll('div')).forEach(card => {
      if (card.dataset.eqHistHooked) return;
      const txt = card.textContent || '';
      if (!/S\/N:/i.test(txt) || !/Model:/i.test(txt)) return;
      const hasInner = Array.from(card.querySelectorAll('div')).some(
        d => /S\/N:/i.test(d.textContent || '') && /Model:/i.test(d.textContent || '')
      );
      if (hasInner) return;

      const eqId = findEquipmentId(txt, eqMaps);
      if (!eqId) return;

      const bar = document.createElement('div');
      bar.style.cssText = 'margin-top:10px;padding-top:8px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'History / Traceability';
      btn.style.cssText = 'padding:5px 10px;border-radius:6px;border:1px solid #005596;background:#EFF6FF;color:#003B6F;font-size:0.78rem;font-weight:700;cursor:pointer;';
      btn.onmouseenter = () => { btn.style.background = '#003B6F'; btn.style.color = '#FFFFFF'; };
      btn.onmouseleave = () => { btn.style.background = '#EFF6FF'; btn.style.color = '#003B6F'; };
      btn.onclick = (ev) => { ev.stopPropagation(); openFallbackHistoryModal(eqId); };
      bar.appendChild(btn);
      card.appendChild(bar);
      card.dataset.eqHistHooked = '1';
    });
  }

  const obs = new MutationObserver(() => hookEquipmentCards());
  const start = () => { obs.observe(document.body, { childList: true, subtree: true }); hookEquipmentCards(); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
