(function () {
  const qs = (s, el = document) => el.querySelector(s);
  const qsa = (s, el = document) => Array.from(el.querySelectorAll(s));

  const body = document.body;
  const rows = () => qsa('tbody#reportBody tr.row');
  const detailsRows = () => qsa('tbody#reportBody tr.details-row');
  const countsEl = qs('#counts');

  // --- Theme toggle (persisted)
  const themeToggle = qs('#themeToggle');
  const savedTheme = localStorage.getItem('theme') || 'light';
  if (savedTheme === 'dark') body.classList.replace('theme-light', 'theme-light'); // ensure class exists
  if (savedTheme === 'dark') body.classList.remove('theme-light');
  if (savedTheme === 'dark') body.classList.add('theme-dark'); // optional class if you want different vars
  if (savedTheme === 'dark') themeToggle.setAttribute('aria-pressed', 'true');

  themeToggle?.addEventListener('click', () => {
    const dark = body.classList.toggle('theme-dark');
    body.classList.toggle('theme-light', !dark);
    themeToggle.setAttribute('aria-pressed', String(dark));
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  });

  // --- Filters
  const searchInput = qs('#search');
  const statusSelect = qs('#status');
  const fromInput = qs('#from');
  const toInput = qs('#to');
  const resetBtn = qs('#resetFilters');

  function normalize(s) { return (s || '').toString().toLowerCase().trim(); }
  function parseDate(s) { return s ? new Date(s + 'T00:00:00Z') : null; }

  function applyFilters() {
    const needle = normalize(searchInput.value);
    const status = statusSelect.value;
    const from = parseDate(fromInput.value);
    const to = parseDate(toInput.value);

    let visible = 0;
    rows().forEach(tr => {
      const name = normalize(tr.dataset.name);
      const st = tr.dataset.status; // UP / DEGRADED / DOWN
      const last = parseDate(tr.dataset.lastcheck);

      let ok = true;
      if (needle && !name.includes(needle)) ok = false;
      if (status !== 'ALL' && st !== status) ok = false;
      if (from && last && last < from) ok = false;
      if (to && last && last > to) ok = false;

      tr.hidden = !ok;
      // also hide paired details row if parent hidden
      const details = tr.nextElementSibling;
      if (details && details.classList.contains('details-row')) {
        details.hidden = tr.hidden || details.hidden; // keep current expanded state if row visible
        if (tr.hidden) details.hidden = true;
      }
      if (ok) visible++;
    });

    countsEl.textContent = `Showing ${visible} of ${rows().length} services`;
  }

  searchInput?.addEventListener('input', applyFilters);
  statusSelect?.addEventListener('change', applyFilters);
  fromInput?.addEventListener('change', applyFilters);
  toInput?.addEventListener('change', applyFilters);
  resetBtn?.addEventListener('click', (e) => {
    // let native form reset clear fields, then re-apply
    setTimeout(applyFilters, 0);
  });

  // --- Sort
  const headers = qsa('th.sortable');
  let sortState = { key: 'uptime', dir: 'desc' };

  function compare(a, b, key) {
    if (key === 'uptime') {
      const av = parseFloat(a.dataset.uptime || '0');
      const bv = parseFloat(b.dataset.uptime || '0');
      return av - bv;
    }
    if (key === 'incidents') {
      const av = parseInt(a.dataset.incidents || '0', 10);
      const bv = parseInt(b.dataset.incidents || '0', 10);
      return av - bv;
    }
    if (key === 'lastCheck') {
      const av = new Date(a.dataset.lastcheck || '1970-01-01');
      const bv = new Date(b.dataset.lastcheck || '1970-01-01');
      return av - bv;
    }
    // default text compare (name, status)
    const av = (a.dataset[key] || '').toLowerCase();
    const bv = (b.dataset[key] || '').toLowerCase();
    return av.localeCompare(bv);
  }

  function applySort(key, dir) {
    const tbody = qs('#reportBody');
    const r = rows();
    r.sort((a, b) => {
      const cmp = compare(a, b, key);
      return dir === 'asc' ? cmp : -cmp;
    });
    // Clear aria-sort on all headers
    headers.forEach(h => h.setAttribute('aria-sort', 'none'));
    // Set on active
    const active = headers.find(h => h.dataset.sortKey === key);
    if (active) active.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');

    // Reinsert in new order, and keep each details row immediately after its parent
    r.forEach(tr => {
      const details = tr.nextElementSibling?.classList.contains('details-row') ? tr.nextElementSibling : null;
      tbody.appendChild(tr);
      if (details) tbody.appendChild(details);
    });
  }

  headers.forEach(h => {
    h.addEventListener('click', () => {
      const key = h.dataset.sortKey;
      const dir = (sortState.key === key && sortState.dir === 'asc') ? 'desc' : 'asc';
      sortState = { key, dir };
      applySort(key, dir);
      applyFilters(); // re-apply to respect current visibility
    });
  });

  // --- Expand/Collapse details
  qsa('.row-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('aria-controls');
      const row = qs('#' + id);
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!expanded));
      row.hidden = expanded; // toggle visibility
    });
  });

  // --- Export CSV (visible rows only)
  const exportBtn = qs('#exportCsv');
  exportBtn?.addEventListener('click', () => {
    const visibleRows = rows().filter(tr => !tr.hidden);
    const head = ['Service', 'Status', 'Uptime %', 'Incidents', 'Last Check'];
    const lines = [head.join(',')];

    visibleRows.forEach(tr => {
      const name = tr.dataset.name;
      const status = tr.dataset.status;
      const uptime = parseFloat(tr.dataset.uptime || '0').toFixed(2) + '%';
      const incidents = tr.dataset.incidents;
      const date = tr.dataset.lastcheck;
      const row = [name, status, uptime, incidents, date]
        .map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
      lines.push(row);
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'availability-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // Initial state
  // default sort by uptime desc (matches aria on header)
  applySort(sortState.key, sortState.dir);
  // default status = All, but requirement says status is mandatory → ensure a value is selected
  statusSelect.value = statusSelect.value || 'ALL';
  applyFilters();
})();
