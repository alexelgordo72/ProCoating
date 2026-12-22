(function () {
  let maps = null;
  let loadingPromise = null;

  function norm(val) {
    return String(val || '').trim().toLowerCase();
  }

  function compact(val) {
    return norm(val).replace(/\s+/g, '');
  }

  async function ensureEquipmentMap() {
    if (maps && (maps.sn.size > 0 || maps.unit.size > 0 || maps.model.size > 0)) return maps;
    if (loadingPromise) return loadingPromise;
    loadingPromise = fetch('/api/operations/lookups', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : { equipment: [] }))
      .then(data => {
        const sn = new Map();
        const unit = new Map();
        const model = new Map();
        (data.equipment || []).forEach(e => {
          const rawSn = norm(e.serial_number || e.serial);
          if (rawSn && rawSn !== 'n/a') {
            sn.set(rawSn, e.id);
            sn.set(compact(rawSn), e.id);
          }
          const rawUnit = norm(e.unit_number);
          if (rawUnit) {
            unit.set(rawUnit, e.id);
            unit.set(compact(rawUnit), e.id);
          }
          const rawModel = norm(e.model);
          if (rawModel) {
            model.set(rawModel, e.id);
            model.set(compact(rawModel), e.id);
          }
        });
        maps = { sn, unit, model };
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
    const snMatch = txt.match(/S\/N:\s*([^\|\n\r]+)/i);
    if (snMatch) {
      const rawSn = norm(snMatch[1]);
      if (rawSn && rawSn !== 'n/a') {
        const bySn = m.sn.get(rawSn) || m.sn.get(compact(rawSn));
        if (bySn) return bySn;
      }
    }

    const unitMatch = txt.match(/Unit\s*#?:\s*([^\|\n\r]+)/i);
    if (unitMatch) {
      const rawUnit = norm(unitMatch[1]);
      const byUnit = m.unit.get(rawUnit) || m.unit.get(compact(rawUnit));
      if (byUnit) return byUnit;
    }

    const modelMatch = txt.match(/Model:\s*([^\|\n\r]+)/i);
    if (modelMatch) {
      const rawModel = norm(modelMatch[1]);
      const byModel = m.model.get(rawModel) || m.model.get(compact(rawModel));
      if (byModel) return byModel;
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
