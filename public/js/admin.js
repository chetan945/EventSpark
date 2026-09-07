const API_BASE = (() => {
  if (window.location.protocol === 'file:') return 'http://127.0.0.1:4000';
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return `${window.location.protocol}//${window.location.hostname}:4000`;
  }
  return '';
})();
const apiFetch = async (path, options = {}) => {
  try {
    return await fetch(`${API_BASE}${path}`, options);
  } catch (firstError) {
    if (API_BASE.includes('localhost')) {
      return await fetch(`http://127.0.0.1:4000${path}`, options);
    }
    if (API_BASE.includes('127.0.0.1')) {
      return await fetch(`http://localhost:4000${path}`, options);
    }
    throw firstError;
  }
};

/**
 * EventSpark Admin Dashboard Script
 * Manages admin authentication, real-time KPI overview, host request approval workflow,
 * live turnstile ticket check-in verification, event catalog management, and data exports.
 */

document.addEventListener('DOMContentLoaded', () => {
  const tokenKey = 'eventspark_admin_jwt';
  let adminToken = localStorage.getItem(tokenKey);

  // Sound Engine
  window.soundEngine = new SoundEngine();

  // DOM Elements
  const loginSection = document.getElementById('admin-login-section');
  const dashboardSection = document.getElementById('admin-dashboard-section');
  const loginForm = document.getElementById('admin-login-form');
  const logoutBtn = document.getElementById('admin-logout-btn');
  const toast = document.getElementById('toast-notification');
  const toastMessage = document.getElementById('toast-message');

  // Password visibility toggle for admin login.
  document.querySelectorAll('.password-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.textContent = showing ? 'SHOW' : 'HIDE';
      btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });
  });

  // Custom Cursor
  const customCursor = document.getElementById('custom-cursor');
  const cursorDot = document.getElementById('cursor-dot');
  window.addEventListener('mousemove', (e) => {
    if (cursorDot) cursorDot.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    if (customCursor) customCursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  });

  function showToast(msg) {
    toastMessage.textContent = msg;
    toast.classList.add('active');
    setTimeout(() => toast.classList.remove('active'), 4000);
  }

  // Check initial authentication
  if (adminToken) {
    showDashboard();
  } else {
    showLogin();
  }

  function showLogin() {
    loginSection.style.display = 'block';
    dashboardSection.style.display = 'none';
  }

  function showDashboard() {
    loginSection.style.display = 'none';
    dashboardSection.style.display = 'block';
    loadOverviewStats();
    loadHostRequests();
    loadRegistrations();
    loadAdminEvents();
    loadSubscribers();
  }

  // 1. Admin Login
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('admin-user-input').value.trim();
      const password = document.getElementById('admin-pass-input').value;

      try {
        const res = await apiFetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const data = await res.json();

        if (data.success && data.token) {
          adminToken = data.token;
          localStorage.setItem(tokenKey, adminToken);
          document.getElementById('logged-admin-badge').textContent = `ADMIN: ${data.admin.username.toUpperCase()}`;
          window.soundEngine.playSuccess();
          showToast(`Welcome back, Operator ${data.admin.username}.`);
          showDashboard();
        } else {
          showToast(data.error || 'Authentication failed.');
        }
      } catch (err) {
        showToast(window.location.protocol === 'file:' ? 'Please start EventSpark with npm start and open http://localhost:4000/admin.html.' : 'Cannot reach the EventSpark server. Make sure npm start is running.');
      }
    });
  }

  // Logout
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      localStorage.removeItem(tokenKey);
      adminToken = null;
      window.soundEngine.playClick();
      showToast('Logged out of Admin Portal.');
      showLogin();
    });
  }

  // 2. Tab Navigation
  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-tab');
      switchTab(tab);
      window.soundEngine.playClick();
    });
  });

  window.switchTab = function(tabName) {
    document.querySelectorAll('.admin-tab-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabName);
    });
    document.querySelectorAll('.tab-pane').forEach(pane => {
      pane.style.display = 'none';
    });
    const target = document.getElementById(`tab-content-${tabName}`);
    if (target) target.style.display = 'block';
  };

  // Helper auth fetch
  async function authFetch(url, options = {}) {
    options.headers = {
      ...(options.headers || {}),
      'Authorization': `Bearer ${adminToken}`,
      'Content-Type': 'application/json'
    };
    const res = await fetch(url, options);
    if (res.status === 401) {
      localStorage.removeItem(tokenKey);
      adminToken = null;
      showToast('Session expired. Please log in again.');
      showLogin();
      throw new Error('Unauthorized');
    }
    return res.json();
  }

  // 3. Overview Stats
  async function loadOverviewStats() {
    try {
      const data = await authFetch('/api/admin/stats');
      if (data.success) {
        const s = data.stats;
        document.getElementById('kpi-revenue').textContent = s.totalRevenueFormatted;
        document.getElementById('kpi-registrations').textContent = s.totalRegistrations;
        document.getElementById('kpi-checked-in').textContent = s.checkedInCount;
        document.getElementById('kpi-published').textContent = s.publishedEvents;
        document.getElementById('kpi-pending-reqs').textContent = s.pendingRequests;
        document.getElementById('kpi-subscribers').textContent = s.totalSubscribers;
        document.getElementById('tab-pending-badge').textContent = s.pendingRequests;
      }
    } catch (e) {}
  }

  // 4. Turnstile Ticket Check-In Desk
  const checkinForm = document.getElementById('ticket-checkin-form');
  const checkinInput = document.getElementById('checkin-ticket-code');
  const banner = document.getElementById('checkin-result-banner');
  const scanCard = document.getElementById('checkin-details-card');

  // Camera QR scanner. The QR payload generated by EventSpark contains ticketCode.
  const startScannerBtn = document.getElementById('start-qr-scanner');
  const qrReader = document.getElementById('qr-reader');
  const qrReaderStatus = document.getElementById('qr-reader-status');
  let qrScanner = null;
  if (startScannerBtn && qrReader) {
    startScannerBtn.addEventListener('click', async () => {
      if (typeof Html5Qrcode === 'undefined') {
        if (qrReaderStatus) { qrReaderStatus.style.display='block'; qrReaderStatus.textContent='QR scanner library is still loading. Please try again.'; }
        return;
      }
      qrReader.style.display='block';
      if (qrReaderStatus) { qrReaderStatus.style.display='block'; qrReaderStatus.textContent='Allow camera access and point it at the EventSpark ticket QR code.'; }
      startScannerBtn.textContent='STOP QR SCANNER';
      startScannerBtn.classList.add('active');
      if (qrScanner) return;
      qrScanner = new Html5Qrcode('qr-reader');
      const onScanSuccess = async decodedText => {
        let code = decodedText.trim();
        try {
          const payload = JSON.parse(decodedText);
          code = payload.ticketCode || payload.ticket_code || code;
        } catch (_) {}
        if (!code) return;
        checkinInput.value = String(code).trim().toUpperCase();
        if (qrReaderStatus) qrReaderStatus.textContent = `QR detected: ${checkinInput.value}`;
        try { await qrScanner.stop(); } catch (_) {}
        try { qrScanner.clear(); } catch (_) {}
        qrScanner = null;
        qrReader.style.display='none';
        startScannerBtn.textContent='SCAN QR WITH CAMERA';
        startScannerBtn.classList.remove('active');
        checkinForm?.requestSubmit();
      };
      try {
        await qrScanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 260, height: 260 } }, onScanSuccess, () => {});
      } catch (err) {
        if (qrReaderStatus) qrReaderStatus.textContent = 'Unable to access the camera. Check browser camera permission and use HTTPS or localhost.';
        try { qrScanner.clear(); } catch (_) {}
        qrScanner = null;
        startScannerBtn.textContent='SCAN QR WITH CAMERA';
        startScannerBtn.classList.remove('active');
      }
    });
  }

  if (checkinForm) {
    checkinForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = checkinInput.value.trim().toUpperCase();
      if (!code) return;

      banner.className = 'scan-status-banner';
      banner.style.display = 'none';
      scanCard.style.display = 'none';

      try {
        const res = await fetch(`/api/admin/registrations/${encodeURIComponent(code)}/checkin`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${adminToken}`,
            'Content-Type': 'application/json'
          }
        });
        const data = await res.json();

        if (res.ok && data.success) {
          banner.className = 'scan-status-banner success';
          banner.innerHTML = `
            <div style="font-size: 1.15rem; font-weight: 800; margin-bottom: 4px; color: var(--neon-lime);">
              ✓ ENTRY GRANTED • PASS AUTHENTICATED
            </div>
            <div style="font-size: 0.9rem; color: #fff;">${data.message}</div>
          `;
          window.soundEngine.playSuccess();
          renderScannedPassDetails(data.pass);
          checkinInput.value = '';
          loadOverviewStats();
        } else if (res.status === 409 || data.alreadyUsed) {
          banner.className = 'scan-status-banner warning';
          const rawTime = data.usedAt || data.firstScannedAt || (data.pass && data.pass.used_at);
          const scanTime = rawTime 
            ? new Date(rawTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) 
            : 'Earlier session';
          
          banner.innerHTML = `
            <div style="font-size: 1.25rem; font-weight: 900; margin-bottom: 6px; color: #ffaa00; letter-spacing: 0.05em;">
              ⚠️ TICKET ALREADY USED / CHECKED IN!
            </div>
            <div style="font-size: 0.95rem; line-height: 1.4; color: #e0e0e0; margin-bottom: 8px;">
              ${data.message || 'This pass has already been used for entry.'}
            </div>
            <div style="font-size: 0.85rem; color: #ffffff; background: rgba(0,0,0,0.4); padding: 6px 12px; border-radius: 4px; display: inline-block;">
              First Check-In Recorded: <strong>${scanTime}</strong>
            </div>
            <div style="margin-top: 10px; font-size: 0.9rem; color: #ff5555; font-weight: 800; letter-spacing: 0.1em;">
              🚫 ENTRY DENIED — DUPLICATE SCAN
            </div>
          `;
          if (data.pass) renderScannedPassDetails(data.pass);
        } else {
          banner.className = 'scan-status-banner danger';
          banner.innerHTML = `
            <div style="font-size: 1.15rem; font-weight: 800; margin-bottom: 4px; color: #ff3c3c;">
              ✕ INVALID TICKET CODE
            </div>
            <div style="font-size: 0.9rem; color: #fff;">${data.error || 'This ticket code was not found in the database.'}</div>
          `;
        }
      } catch (err) {
        banner.className = 'scan-status-banner danger';
        banner.innerHTML = `
          <div style="font-size: 1.15rem; font-weight: 800; color: #ff3c3c;">
            ✕ NETWORK ERROR
          </div>
          <div style="font-size: 0.85rem;">Could not reach verification server.</div>
        `;
      }
    });
  }

  function renderScannedPassDetails(pass) {
    if (!pass) return;
    scanCard.style.display = 'block';
    document.getElementById('scan-pass-holder').textContent = `${pass.first_name} ${pass.last_name}`;
    document.getElementById('scan-pass-event').textContent = pass.event_name;
    document.getElementById('scan-pass-tier').textContent = pass.tier_name || 'General Pass';
    document.getElementById('scan-pass-count').textContent = `${pass.ticket_count} ticket(s)`;
    
    const statusEl = document.getElementById('scan-pass-status');
    statusEl.textContent = pass.status;
    if (pass.status === 'CHECKED_IN') {
      statusEl.style.color = '#ffaa00';
    } else {
      statusEl.style.color = 'var(--neon-lime)';
    }

    const usedTime = pass.used_at 
      ? new Date(pass.used_at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' }) 
      : 'JUST NOW';
    document.getElementById('scan-pass-time').textContent = usedTime;
  }

  // 5. Host Proposals Management
  async function loadHostRequests() {
    const tbody = document.getElementById('host-requests-tbody');
    try {
      const data = await authFetch('/api/admin/host-requests');
      if (data.success) {
        const requests = data.data;
        hostRequestCache = requests;
        document.getElementById('proposals-count-badge').textContent = `${requests.length} SUBMISSIONS`;
        if (requests.length === 0) {
          tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 2rem;">No pending host proposals found.</td></tr>`;
          return;
        }

        let html = '';
        requests.forEach(req => {
          const isPending = req.status === 'pending';
          html += `
            <tr>
              <td class="font-mono">#${req.id}</td>
              <td><strong>${req.event_name}</strong></td>
              <td>${req.name}<br><small style="color:var(--text-muted);">${req.email}</small></td>
              <td>${req.city}</td>
              <td><span class="badge-tag">${req.category || 'electronic'}</span></td>
              <td>${req.event_date || 'TBA'} • ${req.timing || '20:00'}</td>
              <td>
                <span class="badge-tag ${req.status === 'approved' ? 'badge-lime' : req.status === 'rejected' ? 'badge-muted' : ''}">
                  ${(req.status || 'pending').toUpperCase()}
                </span>
              </td>
              <td>
                <button class="btn btn-outline" style="padding: 4px 10px; font-size: 0.7rem; margin-right: 4px;" onclick='viewHostRequest(${req.id})'>DETAILS</button>
                ${isPending ? `
                  <button class="btn btn-primary" style="padding: 4px 10px; font-size: 0.7rem; margin-right: 4px;" onclick="approveHostRequest(${req.id})">VERIFY & APPROVE</button>
                  <button class="btn btn-outline" style="padding: 4px 10px; font-size: 0.7rem; color: #ff5555; border-color: rgba(255,85,85,0.4);" onclick="rejectHostRequest(${req.id})">REJECT</button>
                ` : `
                  <span style="font-size: 0.75rem; color: var(--text-muted); font-family: var(--font-mono);">PROCESSED</span>
                `}
              </td>
            </tr>
          `;
        });
        tbody.innerHTML = html;
      }
    } catch (e) {}
  }

  let hostRequestCache = [];
  window.viewHostRequest = function(id) {
    const req = hostRequestCache.find(r => Number(r.id) === Number(id));
    if (!req) return;
    let extra = {};
    try { extra = JSON.parse(req.custom_fields || '{}'); } catch(e) {}
    const esc = v => String(v ?? '—').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    let modal = document.getElementById('host-request-detail-modal');
    if (!modal) {
      modal = document.createElement('div'); modal.id='host-request-detail-modal'; modal.className='modal-overlay'; modal.setAttribute('aria-hidden','false');
      modal.innerHTML='<div class="modal-dialog" style="max-width:900px;max-height:88vh;overflow:auto;padding:2.5rem"><button class="modal-close-btn" onclick="this.closest(\'.modal-overlay\').remove()">×</button><div id="host-request-detail-body"></div></div>';
      document.body.appendChild(modal);
    }
    const body = modal.querySelector('#host-request-detail-body');
    body.innerHTML = `<div class="badge-tag badge-lime">${esc((req.status||'pending').toUpperCase())} • VERIFICATION DOSSIER</div><h2 class="font-display" style="font-size:2rem;margin:.7rem 0 1.5rem">${esc(req.event_name)}</h2>
      <div class="host-detail-grid">
      <section><h4>ORGANIZER</h4><p><b>${esc(req.name)}</b><br>${esc(req.organisation)}<br>${esc(req.email)}<br>${esc(req.phone)}</p></section>
      <section><h4>EVENT</h4><p>${esc(req.category)}<br>${esc(req.event_date)} • ${esc(req.timing)}<br>${esc(req.venue)}<br>${esc(req.city)}</p></section>
      <section><h4>DESCRIPTION</h4><p>${esc(req.description)}</p><p>${esc(req.details)}</p></section>
      <section><h4>PROGRAM / LINEUP</h4><p>${esc(req.special_guests)}<br><br>${esc(extra.schedule)}</p></section>
      <section><h4>TICKETING</h4><p>Price: ₹${Number(req.price||0)/100}<br>Paid event: ${req.is_paid?'Yes':'No'}<br>Primary tier: ${esc(extra.ticketName)}<br>Quantity: ${esc(extra.ticketQuantity)}<br>Additional tiers:<br>${esc(extra.ticketTiers)}</p></section>
      <section><h4>OPERATIONS</h4><p>Capacity: ${esc(extra.capacity)}<br>Format: ${esc(extra.format)}<br>Sales end: ${esc(extra.salesEnd)}<br>Age: ${esc(req.age_limit)}<br>Map: ${extra.map?`<a href="${esc(extra.map)}" target="_blank" rel="noopener">OPEN MAP</a>`:'—'}</p></section>
      <section><h4>MEDIA & LINKS</h4><p>Image: ${esc(extra.imageUrl || req.image_data)}<br>Banner: ${esc(extra.bannerImage)}<br>Website: ${esc(extra.website)}<br>Social: ${esc(extra.social)}</p></section>
      <section><h4>POLICIES / ACCESS</h4><p>Refund: ${esc(extra.refundPolicy)}<br>Accessibility: ${esc(extra.accessibility)}<br>Terms: ${esc(extra.terms)}</p></section></div>
      ${req.status==='pending'?`<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:1.5rem"><button class="btn btn-outline" style="color:#ff5555" onclick="rejectHostRequest(${req.id});this.closest('.modal-overlay').remove()">REJECT</button><button class="btn btn-primary" onclick="approveHostRequest(${req.id});this.closest('.modal-overlay').remove()">VERIFY & APPROVE</button></div>`:''}`;
  };

  window.approveHostRequest = async function(id) {
    if (!confirm('Approve this proposal and publish it immediately to the live Event Index?')) return;
    try {
      const data = await authFetch(`/api/admin/host-requests/${id}/approve`, { method: 'POST' });
      if (data.success) {
        window.soundEngine.playSuccess();
        showToast('Event approved and published live!');
        loadHostRequests();
        loadOverviewStats();
        loadAdminEvents();
      } else {
        showToast(data.error || 'Could not approve proposal.');
      }
    } catch (err) {
      showToast('Error approving host request.');
    }
  };

  window.rejectHostRequest = async function(id) {
    if (!confirm('Reject this proposal?')) return;
    try {
      const data = await authFetch(`/api/admin/host-requests/${id}/reject`, { method: 'POST' });
      if (data.success) {
        showToast('Proposal marked as rejected.');
        loadHostRequests();
        loadOverviewStats();
      }
    } catch (err) {
      showToast('Error rejecting host request.');
    }
  };

  // 6. Registrations & Attendees Directory
  let allRegistrations = [];
  async function loadRegistrations() {
    const tbody = document.getElementById('all-registrations-tbody');
    const recentTbody = document.getElementById('recent-registrations-body');

    try {
      const data = await authFetch('/api/admin/registrations');
      if (data.success) {
        allRegistrations = data.data;

        // Populate Recent (first 5)
        let recentHtml = '';
        allRegistrations.slice(0, 5).forEach(r => {
          recentHtml += `
            <tr>
              <td class="font-mono text-lime"><strong>${r.ticket_code}</strong></td>
              <td>${r.first_name} ${r.last_name}</td>
              <td>${r.event_name}</td>
              <td>${r.tier_name || 'General Pass'}</td>
              <td>₹${((r.amount || 0) / 100).toLocaleString('en-IN')}</td>
              <td><span class="badge-tag ${r.status === 'CHECKED_IN' ? 'badge-lime' : ''}">${r.status}</span></td>
              <td style="font-size:0.75rem;">${new Date(r.created_at).toLocaleDateString()}</td>
            </tr>
          `;
        });
        if (recentTbody) recentTbody.innerHTML = recentHtml || '<tr><td colspan="7" style="text-align:center;">No registrations yet.</td></tr>';

        renderRegistrationsTable(allRegistrations);
      }
    } catch (e) {}
  }

  function renderRegistrationsTable(regs) {
    const tbody = document.getElementById('all-registrations-tbody');
    if (!tbody) return;

    if (regs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" style="text-align: center; padding: 2rem;">No matching registrations found.</td></tr>`;
      return;
    }

    let html = '';
    regs.forEach(r => {
      html += `
        <tr>
          <td class="font-mono">#${r.id}</td>
          <td class="font-mono text-lime"><strong>${r.ticket_code}</strong></td>
          <td>${r.first_name} ${r.last_name}</td>
          <td>${r.email}</td>
          <td><strong>${r.event_name}</strong></td>
          <td>${r.tier_name || 'General Pass'}</td>
          <td>${r.ticket_count}</td>
          <td>₹${((r.amount || 0) / 100).toLocaleString('en-IN')}</td>
          <td><span class="badge-tag ${r.status === 'CHECKED_IN' ? 'badge-lime' : ''}">${r.status}</span></td>
          <td style="font-size: 0.75rem;">${new Date(r.created_at).toLocaleString()}</td>
        </tr>
      `;
    });
    tbody.innerHTML = html;
  }

  const regSearchInput = document.getElementById('reg-search-input');
  if (regSearchInput) {
    regSearchInput.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      const filtered = allRegistrations.filter(r =>
        r.ticket_code.toLowerCase().includes(q) ||
        r.first_name.toLowerCase().includes(q) ||
        r.last_name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.event_name.toLowerCase().includes(q)
      );
      renderRegistrationsTable(filtered);
    });
  }

  // Export Registrations CSV
  const exportRegsBtn = document.getElementById('export-regs-btn');
  if (exportRegsBtn) {
    exportRegsBtn.addEventListener('click', () => {
      if (allRegistrations.length === 0) return showToast('No registrations to export.');
      let csv = 'ID,TicketCode,FirstName,LastName,Email,Phone,EventName,Tier,Count,AmountINR,Status,CreatedAt\n';
      allRegistrations.forEach(r => {
        csv += `"${r.id}","${r.ticket_code}","${r.first_name}","${r.last_name}","${r.email}","${r.phone || ''}","${r.event_name}","${r.tier_name || ''}","${r.ticket_count}","${(r.amount || 0)/100}","${r.status}","${r.created_at}"\n`;
      });
      downloadCsv(csv, 'eventspark_registrations.csv');
    });
  }

  // 7. Event Canon Management
  let adminEventsCache = [];
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const parseEventCustom = value => { try { return JSON.parse(value || '{}') || {}; } catch (_) { return {}; } };
  const eventDetailBlock = (label, value, full=false) => {
    const text = String(value ?? '').trim();
    if (!text) return '';
    return `<section class="admin-event-detail-block${full ? ' full' : ''}"><div class="admin-event-detail-label">${escapeHtml(label)}</div><div class="admin-event-detail-value">${escapeHtml(text)}</div></section>`;
  };

  async function loadAdminEvents() {
    const list = document.getElementById('admin-events-list');
    try {
      const data = await authFetch('/api/admin/events');
      if (!data.success) return;
      const events = Array.isArray(data.data) ? data.data : [];
      adminEventsCache = events;
      if (!events.length) {
        list.innerHTML = '<div class="admin-event-empty">No events in catalog.</div>';
        return;
      }
      list.innerHTML = events.map(ev => {
        const featured = ev.featured ? '<span class="badge-tag badge-lime">FEATURED</span>' : '';
        return `<button type="button" class="admin-event-item" onclick="openAdminEventDetails(${Number(ev.id)})" aria-label="View details for ${escapeHtml(ev.title)}">
          <span class="admin-event-item-main">
            <strong class="admin-event-item-title">${escapeHtml(ev.title)}</strong>
            <span class="admin-event-item-meta"><span class="badge-tag">${escapeHtml(ev.category || 'EVENT')}</span>${ev.city ? `<span class="badge-tag">${escapeHtml(ev.city)}</span>` : ''}${featured}</span>
          </span>
          <span class="admin-event-item-arrow" aria-hidden="true">→</span>
        </button>`;
      }).join('');
    } catch (e) {
      if (list) list.innerHTML = '<div class="admin-event-empty">Could not load event catalog.</div>';
    }
  }

  window.openAdminEventDetails = function(id) {
    const ev = adminEventsCache.find(item => Number(item.id) === Number(id));
    const modal = document.getElementById('admin-event-details-modal');
    const content = document.getElementById('admin-event-details-content');
    if (!ev || !modal || !content) return;
    const custom = parseEventCustom(ev.custom_fields);
    let schedule = '';
    try {
      const arr = JSON.parse(ev.schedule || '[]');
      if (Array.isArray(arr)) schedule = arr.map(x => `${x.time || ''}${x.time ? ' — ' : ''}${x.title || x.name || ''}`.trim()).filter(Boolean).join('\n');
    } catch (_) {}
    const tiers = Array.isArray(custom.tiers) ? custom.tiers.map(x => `${x.name || 'General Admission'} — ₹${Number(x.price || 0).toLocaleString('en-IN')}${x.desc ? ` — ${x.desc}` : ''}`).join('\n') : '';
    const price = `₹${Number((ev.price || 0) / 100).toLocaleString('en-IN')}`;
    content.innerHTML = `
      <div class="admin-event-details-hero">
        <span class="badge-tag ${ev.featured ? 'badge-lime' : ''}">${ev.featured ? 'FEATURED EVENT' : escapeHtml(ev.status || 'EVENT')}</span>
        <h2 id="admin-event-details-title" class="admin-event-details-title">${escapeHtml(ev.title)}</h2>
        <div class="admin-event-details-meta"><span class="badge-tag">${escapeHtml(ev.category || 'EVENT')}</span><span class="badge-tag">${escapeHtml(ev.city || '—')}</span><span class="badge-tag">${escapeHtml(ev.event_date || 'TBA')}</span></div>
      </div>
      <div class="admin-event-details-grid">
        ${eventDetailBlock('VENUE & ADDRESS', ev.venue)}
        ${eventDetailBlock('TIMING / DOORS', ev.timing)}
        ${eventDetailBlock('AGE LIMIT', ev.age_limit)}
        ${eventDetailBlock('STARTING PRICE', price)}
        ${eventDetailBlock('SPEAKERS / ARTISTS / GUESTS', ev.special_guests, true)}
        ${eventDetailBlock('SHORT DESCRIPTION', ev.description, true)}
        ${eventDetailBlock('FULL EVENT DETAILS', ev.details, true)}
        ${eventDetailBlock('SCHEDULE / PROGRAM', schedule, true)}
        ${eventDetailBlock('TICKET TIERS', tiers, true)}
        ${eventDetailBlock('TAGS', Array.isArray(custom.tags) ? custom.tags.join(', ') : '')}
        ${eventDetailBlock('EVENT FORMAT', custom.format)}
        ${eventDetailBlock('CAPACITY', custom.capacity)}
        ${eventDetailBlock('DATABASE STATUS', ev.status)}
        ${eventDetailBlock('PAID EVENT', ev.is_paid ? 'YES' : 'NO')}
        ${eventDetailBlock('HOMEPAGE FEATURED', ev.featured ? 'YES' : 'NO')}
        ${eventDetailBlock('WEBSITE', custom.website)}
        ${eventDetailBlock('SOCIAL / INSTAGRAM', custom.social)}
        ${eventDetailBlock('MAP / LOCATION', custom.map)}
        ${eventDetailBlock('REFUND / CANCELLATION', custom.refundPolicy, true)}
        ${eventDetailBlock('ACCESSIBILITY / SPECIAL REQUIREMENTS', custom.accessibility, true)}
        ${eventDetailBlock('ATTENDEE TERMS / ENTRY INSTRUCTIONS', custom.terms, true)}
        ${eventDetailBlock('CARD IMAGE', ev.image_data)}
        ${eventDetailBlock('BANNER IMAGE', ev.banner_image)}
      </div>
      <div class="admin-event-details-actions">
        <button type="button" class="btn btn-outline" onclick="closeAdminEventDetails()">CLOSE</button>
        <button type="button" class="btn btn-outline" style="color:#ff5555;border-color:rgba(255,85,85,.4);" onclick="closeAdminEventDetails(); deleteAdminEvent(${Number(ev.id)})">DELETE</button>
        <button type="button" class="btn btn-primary" onclick="closeAdminEventDetails(); editAdminEvent(${Number(ev.id)})">EDIT EVENT</button>
      </div>`;
    modal.classList.add('active');
    modal.setAttribute('aria-hidden','false');
  };

  window.closeAdminEventDetails = function() {
    const modal = document.getElementById('admin-event-details-modal');
    if (modal) { modal.classList.remove('active'); modal.setAttribute('aria-hidden','true'); }
  };

  document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('admin-event-details-modal');
    if (!modal) return;
    modal.querySelector('.admin-event-details-close')?.addEventListener('click', closeAdminEventDetails);
    modal.addEventListener('click', e => { if (e.target === modal) closeAdminEventDetails(); });
  });

  window.deleteAdminEvent = async function(id) {
    if (!confirm(`Delete event #${id} permanently?`)) return;
    try {
      const data = await authFetch(`/api/admin/events/${id}`, { method: 'DELETE' });
      if (data.success) {
        showToast('Event deleted.');
        loadAdminEvents();
        loadOverviewStats();
      }
    } catch (e) {}
  };

  // Create / Edit Event Modal Actions
  const createEventModal = document.getElementById('admin-create-event-modal');
  const openCreateEventBtn = document.getElementById('open-create-event-modal-btn');
  const createEventForm = document.getElementById('admin-create-event-form');
  const eventModalTitle = document.getElementById('admin-event-modal-title');
  const eventEditId = document.getElementById('admin-event-edit-id');
  const eventSubmitBtn = document.getElementById('admin-event-submit-btn');

  function resetEventEditor() {
    createEventForm.reset();
    eventEditId.value = '';
    eventModalTitle.textContent = 'PUBLISH NEW EVENT';
    eventSubmitBtn.textContent = 'PUBLISH EVENT';
    document.getElementById('new-event-status').value = 'published';
  }

  if (openCreateEventBtn) {
    openCreateEventBtn.addEventListener('click', () => {
      resetEventEditor();
      createEventModal.classList.add('active');
    });
  }

  const parseCustom = value => {
    try { return JSON.parse(value || '{}') || {}; } catch (_) { return {}; }
  };
  const parseScheduleText = value => String(value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(line => {
    const parts = line.split(/\s*[|—–]\s*/);
    if (parts.length >= 2) return { time: parts[0], title: parts.slice(1).join(' | ') };
    return { time: '', title: line };
  });
  const parseTiersText = value => String(value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(line => {
    const parts = line.split('|').map(x => x.trim());
    return { name: parts[0] || 'General Admission', price: Number(parts[1]) || 0, desc: parts.slice(2).join(' | ') || '' };
  });
  const scheduleToText = value => Array.isArray(value) ? value.map(x => `${x.time || ''}${x.time ? ' | ' : ''}${x.title || x.name || ''}`.trim()).filter(Boolean).join('\n') : '';
  const tiersToText = value => Array.isArray(value) ? value.map(x => `${x.name || 'General Admission'} | ${Number(x.price) || 0} | ${x.desc || ''}`).join('\n') : '';

  window.editAdminEvent = async function(id) {
    try {
      const data = await authFetch('/api/admin/events');
      const ev = data.success ? data.data.find(item => Number(item.id) === Number(id)) : null;
      if (!ev) return showToast('Event could not be loaded.');
      const custom = parseCustom(ev.custom_fields);
      eventEditId.value = ev.id;
      document.getElementById('new-event-title').value = ev.title || '';
      document.getElementById('new-event-cat').value = ev.category || '';
      document.getElementById('new-event-icon').value = ev.icon || '';
      document.getElementById('new-event-index').value = custom.index || String(ev.id).padStart(2, '0');
      document.getElementById('new-event-badge').value = custom.badge || '';
      document.getElementById('new-event-status-label').value = custom.status || '';
      document.getElementById('new-event-city').value = ev.city || '';
      document.getElementById('new-event-venue').value = ev.venue || '';
      document.getElementById('new-event-date').value = ev.event_date || '';
      document.getElementById('new-event-timing').value = ev.timing || '';
      document.getElementById('new-event-age').value = ev.age_limit || '';
      document.getElementById('new-event-price').value = ((ev.price || 0) / 100);
      document.getElementById('new-event-guests').value = ev.special_guests || '';
      document.getElementById('new-event-tags').value = Array.isArray(custom.tags) ? custom.tags.join(', ') : '';
      document.getElementById('new-event-desc').value = ev.description || '';
      document.getElementById('new-event-details').value = ev.details || '';
      document.getElementById('new-event-schedule').value = scheduleToText(JSON.parse(ev.schedule || '[]'));
      document.getElementById('new-event-tiers').value = tiersToText(custom.tiers || []);
      document.getElementById('new-event-image').value = ev.image_data || '';
      document.getElementById('new-event-banner').value = ev.banner_image || '';
      document.getElementById('new-event-format').value = custom.format || '';
      document.getElementById('new-event-capacity').value = custom.capacity || '';
      document.getElementById('new-event-website').value = custom.website || '';
      document.getElementById('new-event-social').value = custom.social || '';
      document.getElementById('new-event-map').value = custom.map || '';
      document.getElementById('new-event-refund').value = custom.refundPolicy || '';
      document.getElementById('new-event-accessibility').value = custom.accessibility || '';
      document.getElementById('new-event-terms').value = custom.terms || '';
      document.getElementById('new-event-status').value = ev.status || 'published';
      document.getElementById('new-event-paid').checked = !!ev.is_paid;
      document.getElementById('new-event-featured').checked = !!ev.featured;
      eventModalTitle.textContent = 'EDIT EVENT';
      eventSubmitBtn.textContent = 'SAVE CHANGES';
      createEventModal.classList.add('active');
    } catch (err) { showToast('Error loading event.'); }
  };

  if (createEventForm) {
    createEventForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = eventEditId.value.trim();
      const customFields = {
        index: document.getElementById('new-event-index').value.trim(),
        badge: document.getElementById('new-event-badge').value.trim(),
        status: document.getElementById('new-event-status-label').value.trim(),
        tags: document.getElementById('new-event-tags').value.split(',').map(x => x.trim()).filter(Boolean),
        tiers: parseTiersText(document.getElementById('new-event-tiers').value),
        format: document.getElementById('new-event-format').value.trim(),
        capacity: document.getElementById('new-event-capacity').value ? Number(document.getElementById('new-event-capacity').value) : null,
        website: document.getElementById('new-event-website').value.trim(),
        social: document.getElementById('new-event-social').value.trim(),
        map: document.getElementById('new-event-map').value.trim(),
        refundPolicy: document.getElementById('new-event-refund').value.trim(),
        accessibility: document.getElementById('new-event-accessibility').value.trim(),
        terms: document.getElementById('new-event-terms').value.trim()
      };
      const payload = {
        title: document.getElementById('new-event-title').value,
        category: document.getElementById('new-event-cat').value,
        icon: document.getElementById('new-event-icon').value,
        city: document.getElementById('new-event-city').value,
        venue: document.getElementById('new-event-venue').value,
        eventDate: document.getElementById('new-event-date').value,
        timing: document.getElementById('new-event-timing').value,
        ageLimit: document.getElementById('new-event-age').value,
        price: document.getElementById('new-event-price').value,
        specialGuests: document.getElementById('new-event-guests').value,
        description: document.getElementById('new-event-desc').value,
        details: document.getElementById('new-event-details').value,
        imageData: document.getElementById('new-event-image').value,
        bannerImage: document.getElementById('new-event-banner').value,
        featured: document.getElementById('new-event-featured').checked ? 1 : 0,
        isPaid: document.getElementById('new-event-paid').checked ? 1 : 0,
        status: document.getElementById('new-event-status').value,
        customFields,
        schedule: parseScheduleText(document.getElementById('new-event-schedule').value)
      };
      try {
        const data = await authFetch(editId ? `/api/admin/events/${editId}` : '/api/admin/events', {
          method: editId ? 'PUT' : 'POST', body: JSON.stringify(payload)
        });
        if (data.success) {
          if (window.soundEngine) window.soundEngine.playSuccess();
          showToast(editId ? 'Event changes saved.' : 'New event published.');
          createEventModal.classList.remove('active'); resetEventEditor(); loadAdminEvents(); loadOverviewStats();
        } else showToast(data.error || 'Failed to save event.');
      } catch (err) { showToast('Error saving event.'); }
    });
  }

  // 8. Subscribers List
  let allSubscribers = [];
  async function loadSubscribers() {
    const tbody = document.getElementById('admin-subscribers-tbody');
    try {
      const data = await authFetch('/api/admin/subscribers');
      if (data.success) {
        allSubscribers = data.data;
        if (allSubscribers.length === 0) {
          tbody.innerHTML = `<tr><td colspan="3" style="text-align: center; padding: 2rem;">No subscribers yet.</td></tr>`;
          return;
        }

        let html = '';
        allSubscribers.forEach(s => {
          html += `
            <tr>
              <td class="font-mono">#${s.id}</td>
              <td class="text-lime"><strong>${s.email}</strong></td>
              <td>${new Date(s.created_at).toLocaleString()}</td>
            </tr>
          `;
        });
        tbody.innerHTML = html;
      }
    } catch (e) {}
  }

  // Export Subscribers CSV
  const exportSubsBtn = document.getElementById('export-subs-btn');
  if (exportSubsBtn) {
    exportSubsBtn.addEventListener('click', () => {
      if (allSubscribers.length === 0) return showToast('No subscribers to export.');
      let csv = 'ID,Email,SubscribedAt\n';
      allSubscribers.forEach(s => {
        csv += `"${s.id}","${s.email}","${s.created_at}"\n`;
      });
      downloadCsv(csv, 'eventspark_subscribers.csv');
    });
  }

  // Helper CSV download
  function downloadCsv(csvContent, filename) {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    showToast(`Exported ${filename} successfully.`);
  }

  // Close modals
  document.querySelectorAll('.modal-close-btn, .modal-close-btn-trigger').forEach(btn => {
    btn.addEventListener('click', () => {
      createEventModal.classList.remove('active');
    });
  });
});
