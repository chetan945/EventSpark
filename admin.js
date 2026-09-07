// admin.js — Admin Dashboard with separate login + Firestore CRUD

// ══════════════════════════════════════════════
// ADMIN CREDENTIALS
// Add your admin email here. This is the ONLY
// email that can access the admin dashboard.
// The admin logs in with their own Firebase Auth
// email/password — separate from regular users.
// ══════════════════════════════════════════════
const ADMIN_EMAILS = [
  'admin@eventspark.in',
  // Add more admin emails here if needed
];

// ── DATA STORES ──
let allRegistrations = [];
let allHostRequests = [];
let allEvents = [];
let allMessages = [];
let allPayments = [];
let currentEditData = null;

// ── TOAST NOTIFICATION ──
function showToast(message, type = 'success') {
  // Remove existing toast
  const existing = document.getElementById('adminToast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'adminToast';
  toast.style.cssText = `
    position: fixed; bottom: 30px; right: 30px; z-index: 9999;
    padding: 1rem 1.5rem; border-radius: 12px; font-weight: 600;
    font-size: 0.9rem; color: #fff; max-width: 400px;
    box-shadow: 0 10px 30px rgba(0,0,0,0.4);
    animation: fadeUp 0.3s ease;
    ${type === 'success' ? 'background: linear-gradient(135deg, #00e676, #00c853);' : ''}
    ${type === 'error' ? 'background: linear-gradient(135deg, #ef4444, #dc2626);' : ''}
    ${type === 'info' ? 'background: linear-gradient(135deg, #2b86c5, #667eea);' : ''}
  `;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

// ── CONFIRM DIALOG (Custom, replaces browser confirm) ──
function adminConfirm(message) {
  return new Promise((resolve) => {
    // Remove existing confirm
    const existing = document.getElementById('adminConfirmOverlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'adminConfirmOverlay';
    overlay.style.cssText = `
      position: fixed; inset: 0; background: rgba(0,0,0,0.7);
      backdrop-filter: blur(5px); z-index: 9999;
      display: flex; align-items: center; justify-content: center;
      animation: fadeUp 0.2s ease;
    `;

    overlay.innerHTML = `
      <div style="
        background: #1a1a2e; border: 1px solid rgba(255,255,255,0.1);
        border-radius: 20px; padding: 2rem; max-width: 420px; width: 90%;
        text-align: center; box-shadow: 0 25px 60px rgba(0,0,0,0.5);
      ">
        <div style="font-size: 2.5rem; margin-bottom: 1rem;">⚠️</div>
        <p style="color: #e0e0e0; font-size: 0.95rem; line-height: 1.6; margin-bottom: 1.5rem;">
          ${message}
        </p>
        <div style="display: flex; gap: 0.75rem; justify-content: center;">
          <button id="confirmNo" style="
            padding: 0.7rem 1.5rem; border-radius: 10px; border: 1px solid rgba(255,255,255,0.15);
            background: transparent; color: #aaa; font-weight: 700; cursor: pointer;
            font-family: inherit; font-size: 0.9rem;
          ">Cancel</button>
          <button id="confirmYes" style="
            padding: 0.7rem 1.5rem; border-radius: 10px; border: none;
            background: linear-gradient(135deg, #ff3cac, #2b86c5); color: #fff;
            font-weight: 700; cursor: pointer; font-family: inherit; font-size: 0.9rem;
          ">Yes, Proceed</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    document.getElementById('confirmYes').addEventListener('click', () => {
      overlay.remove();
      resolve(true);
    });

    document.getElementById('confirmNo').addEventListener('click', () => {
      overlay.remove();
      resolve(false);
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        overlay.remove();
        resolve(false);
      }
    });
  });
}

// ══════════════════════════════════════════════
// ADMIN LOGIN
// ══════════════════════════════════════════════
async function adminLogin(e) {
  e.preventDefault();

  const email = document.getElementById('adminEmail').value.trim();
  const password = document.getElementById('adminPassword').value;
  const errorEl = document.getElementById('adminLoginError');
  const btnText = document.getElementById('adminLoginBtnText');

  errorEl.textContent = '';

  if (!ADMIN_EMAILS.includes(email.toLowerCase())) {
    errorEl.textContent = '⚠️ This email is not registered as an admin.';
    return;
  }

  btnText.textContent = 'Signing in...';

  try {
    if (auth.currentUser) {
      await auth.signOut();
    }

    const userCredential = await auth.signInWithEmailAndPassword(email, password);
    const user = userCredential.user;

    // Ensure they're in the admins collection
    try {
      await db.collection('admins').doc(user.uid).set({
        email: user.email,
        lastLogin: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    } catch (adminErr) {
      console.warn('Could not write to admins collection:', adminErr);
    }

    document.getElementById('adminLoginSection').style.display = 'none';
    document.getElementById('adminLoading').style.display = 'block';

    setTimeout(() => {
      document.getElementById('adminLoading').style.display = 'none';
      document.getElementById('adminDashboard').style.display = 'block';
      setupTabs();
      loadAllData();
    }, 800);

  } catch (err) {
    btnText.textContent = 'Sign In to Dashboard →';

    const errorMap = {
      'auth/user-not-found': '⚠️ Admin account not found. Please create this account first via Sign Up page.',
      'auth/wrong-password': '⚠️ Incorrect password. Please try again.',
      'auth/invalid-credential': '⚠️ Invalid email or password. Please try again.',
      'auth/invalid-email': '⚠️ Invalid email format.',
      'auth/too-many-requests': '⚠️ Too many attempts. Please try again later.',
    };

    errorEl.textContent = errorMap[err.code] || `⚠️ Login failed: ${err.message}`;
  }
}

function showAdminLogin() {
  document.getElementById('accessDenied').style.display = 'none';
  document.getElementById('adminLoginSection').style.display = 'flex';
}

// ── CHECK IF ALREADY LOGGED IN AS ADMIN ──
function initAdmin() {
  const user = auth.currentUser;
  if (user && ADMIN_EMAILS.includes(user.email.toLowerCase())) {
    document.getElementById('adminLoginSection').style.display = 'none';
    document.getElementById('adminDashboard').style.display = 'block';
    setupTabs();
    loadAllData();
  }

  auth.onAuthStateChanged((user) => {
    if (user && ADMIN_EMAILS.includes(user.email.toLowerCase())) {
      document.getElementById('adminLoginSection').style.display = 'none';
      if (document.getElementById('adminDashboard').style.display !== 'block') {
        document.getElementById('adminDashboard').style.display = 'block';
        setupTabs();
        loadAllData();
      }
    }
  });
}

// ══════════════════════════════════════════════
// TABS
// ══════════════════════════════════════════════
function setupTabs() {
  document.querySelectorAll('.admin-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`panel-${tab.dataset.tab}`).classList.add('active');
    });
  });
}

// ══════════════════════════════════════════════
// LOAD ALL DATA
// ══════════════════════════════════════════════
async function loadAllData() {
  console.log('📦 Loading all admin data...');
  await Promise.all([
    loadRegistrations(),
    loadHostRequests(),
    loadEvents(),
    loadMessages(),
    loadPayments()
  ]);
  updateStats();
  console.log('✅ Admin data loaded successfully');
}

// ── REGISTRATIONS ──
async function loadRegistrations() {
  try {
    const snap = await db.collection('registrations').orderBy('createdAt', 'desc').get();
    allRegistrations = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (e) {
    console.warn('Failed to load registrations:', e);
    allRegistrations = [];
  }
  renderRegistrations();
}

function renderRegistrations() {
  const tbody = document.getElementById('tbodyRegistrations');
  const empty = document.getElementById('emptyReg');
  document.getElementById('badgeReg').textContent = allRegistrations.length;

  if (allRegistrations.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  tbody.innerHTML = allRegistrations.map(r => `
    <tr data-search="${(r.firstName + ' ' + r.lastName + ' ' + r.email + ' ' + r.event).toLowerCase()}">
      <td><strong>${r.firstName || ''} ${r.lastName || ''}</strong></td>
      <td>${r.email || ''}</td>
      <td>${r.phone || ''}</td>
      <td>${r.event || ''}</td>
      <td>${r.tickets || 1}</td>
      <td><span class="status-badge status-${r.status || 'pending'}">${r.status || 'pending'}</span></td>
      <td>${formatDate(r.createdAt)}</td>
      <td>
        <div class="action-btns">
          <button class="action-btn btn-edit" onclick="editRegistration('${r.id}')">✏️</button>
          <button class="action-btn btn-delete" onclick="deleteRecord('registrations','${r.id}')">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');
}

// ── HOST REQUESTS ──
async function loadHostRequests() {
  try {
    const snap = await db.collection('host_requests').orderBy('createdAt', 'desc').get();
    allHostRequests = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (e) {
    console.warn('Failed to load host requests:', e);
    allHostRequests = [];
  }
  renderHostRequests();
}

function renderHostRequests() {
  const tbody = document.getElementById('tbodyHostRequests');
  const empty = document.getElementById('emptyHost');
  document.getElementById('badgeHost').textContent = allHostRequests.length;

  if (allHostRequests.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  tbody.innerHTML = allHostRequests.map(h => {
    const statusClass = h.status === 'approved' ? 'approved' : h.status === 'rejected' ? 'rejected' : 'pending';
    const actions = h.status === 'pending' ? `
      <button class="action-btn btn-approve" onclick="approveHostRequest('${h.id}')">✅ Approve</button>
      <button class="action-btn btn-reject" onclick="rejectHostRequest('${h.id}')">❌ Reject</button>
    ` : '';
    return `
      <tr data-search="${(h.name + ' ' + h.eventName + ' ' + h.city + ' ' + h.email).toLowerCase()}">
        <td><strong>${h.name || ''}</strong><br><small style="color:var(--text-muted);">${h.org || ''}</small></td>
        <td><strong>${h.eventName || ''}</strong></td>
        <td><span class="badge badge-${h.category || 'general'}">${capitalize(h.category || 'general')}</span></td>
        <td>${h.city || ''}</td>
        <td>${h.email || ''}</td>
        <td><span class="status-badge status-${statusClass}">${h.status || 'pending'}</span></td>
        <td>${formatDate(h.createdAt)}</td>
        <td>
          <div class="action-btns">
            <button class="action-btn btn-view" onclick="viewHostRequest('${h.id}')">👁️</button>
            ${actions}
            <button class="action-btn btn-delete" onclick="deleteRecord('host_requests','${h.id}')">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ── EVENTS ──
async function loadEvents() {
  try {
    const snap = await db.collection('events').orderBy('id').get();
    allEvents = snap.docs.map(doc => ({ docId: doc.id, ...doc.data() }));
  } catch (e) {
    console.warn('Failed to load events:', e);
    allEvents = [];
  }
  renderEvents();
}

function renderEvents() {
  const tbody = document.getElementById('tbodyEvents');
  const empty = document.getElementById('emptyEvents');
  document.getElementById('badgeEvents').textContent = allEvents.length;

  if (allEvents.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  tbody.innerHTML = allEvents.map(e => `
    <tr data-search="${(e.title + ' ' + e.category + ' ' + e.location).toLowerCase()}">
      <td style="font-size:1.5rem;">${e.icon || '🎉'}</td>
      <td><strong>${e.title || ''}</strong></td>
      <td><span class="badge badge-${e.category || 'general'}">${capitalize(e.category || 'general')}</span></td>
      <td>${e.date || ''}</td>
      <td>${e.location || ''}</td>
      <td>${e.price || 'Free'}</td>
      <td>${e.featured ? '⭐ Yes' : 'No'}</td>
      <td>
        <div class="action-btns">
          <button class="action-btn btn-edit" onclick="editEvent('${e.docId}')">✏️</button>
          <button class="action-btn btn-delete" onclick="deleteRecord('events','${e.docId}')">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');
}

// ── MESSAGES ──
async function loadMessages() {
  try {
    const snap = await db.collection('contact_messages').orderBy('createdAt', 'desc').get();
    allMessages = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (e) {
    console.warn('Failed to load messages:', e);
    allMessages = [];
  }
  renderMessages();
}

function renderMessages() {
  const tbody = document.getElementById('tbodyMessages');
  const empty = document.getElementById('emptyMsg');
  document.getElementById('badgeMsg').textContent = allMessages.length;

  if (allMessages.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  tbody.innerHTML = allMessages.map(m => `
    <tr data-search="${(m.name + ' ' + m.email + ' ' + m.subject + ' ' + m.message).toLowerCase()}">
      <td><strong>${m.name || ''}</strong></td>
      <td>${m.email || ''}</td>
      <td>${m.subject || ''}</td>
      <td>${capitalize(m.type || 'general')}</td>
      <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(m.message || '')}">${m.message || ''}</td>
      <td>${formatDate(m.createdAt)}</td>
      <td>
        <div class="action-btns">
          <button class="action-btn btn-view" onclick="viewMessage('${m.id}')">👁️</button>
          <button class="action-btn btn-delete" onclick="deleteRecord('contact_messages','${m.id}')">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');
}

// ── PAYMENTS ──
async function loadPayments() {
  try {
    const snap = await db.collection('payments').orderBy('createdAt', 'desc').get();
    allPayments = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (e) {
    console.warn('Failed to load payments:', e);
    allPayments = [];
  }
  renderPayments();
}

function renderPayments() {
  const tbody = document.getElementById('tbodyPayments');
  const empty = document.getElementById('emptyPay');
  document.getElementById('badgePay').textContent = allPayments.length;

  if (allPayments.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  tbody.innerHTML = allPayments.map(p => `
    <tr data-search="${(p.userEmail + ' ' + p.eventName + ' ' + p.utr).toLowerCase()}">
      <td>${p.userEmail || ''}</td>
      <td>${p.eventName || ''}</td>
      <td>${p.tickets || 1}</td>
      <td><strong>₹${p.amount || 0}</strong></td>
      <td><code>${p.utr || ''}</code></td>
      <td><span class="status-badge status-${p.status || 'verified'}">${p.status || 'verified'}</span></td>
      <td>${formatDate(p.createdAt)}</td>
      <td>
        <div class="action-btns">
          <button class="action-btn btn-delete" onclick="deleteRecord('payments','${p.id}')">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');
}

// ══════════════════════════════════════════════
// STATS
// ══════════════════════════════════════════════
function updateStats() {
  document.getElementById('statRegistrations').textContent = allRegistrations.length;
  document.getElementById('statHostRequests').textContent = allHostRequests.filter(h => h.status === 'pending').length;
  document.getElementById('statEvents').textContent = allEvents.length;
  document.getElementById('statMessages').textContent = allMessages.length;

  const totalRevenue = allPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
  document.getElementById('statRevenue').textContent = '₹' + totalRevenue.toLocaleString('en-IN');
}

// ══════════════════════════════════════════════
// APPROVE / REJECT HOST REQUESTS
// ══════════════════════════════════════════════
async function approveHostRequest(requestId) {
  console.log('🔄 approveHostRequest called with:', requestId);

  const confirmed = await adminConfirm('Approve this event and make it live on the site?');
  if (!confirmed) return;

  const request = allHostRequests.find(h => h.id === requestId);
  if (!request) {
    console.error('❌ Request not found for ID:', requestId);
    showToast('Error: Request not found', 'error');
    return;
  }

  try {
    console.log('📝 Approving event:', request.eventName);

    // Generate a new event ID
    const maxId = allEvents.reduce((max, e) => Math.max(max, e.id || 0), 0);
    const newEventId = maxId + 1;

    const categoryIcons = {
      college: '🎓', corporate: '💼', concert: '🎵', general: '🌟'
    };

    const newEvent = {
      id: newEventId,
      title: request.eventName,
      category: request.category || 'general',
      icon: categoryIcons[request.category] || '🌟',
      desc: request.description || `Event hosted by ${request.name} from ${request.org || 'N/A'}.`,
      date: 'TBA',
      location: request.city || 'TBA',
      price: request.price || 'Free',
      featured: false,
      hostedBy: request.name,
      hostedByEmail: request.email,
      approvedAt: firebase.firestore.FieldValue.serverTimestamp(),
      sourceRequestId: requestId
    };

    console.log('📝 Creating event doc:', newEventId, newEvent);
    await db.collection('events').doc(String(newEventId)).set(newEvent);
    console.log('✅ Event created in Firestore');

    // Create default event details
    await db.collection('event_details').doc(String(newEventId)).set({
      eventId: newEventId,
      highlights: [
        { icon: '👥', label: 'Attendees', value: 'TBA' },
        { icon: '📅', label: 'Duration', value: 'TBA' },
        { icon: '🎯', label: 'Sessions', value: 'TBA' },
        { icon: '📍', label: 'Venue', value: request.city || 'TBA' }
      ],
      schedule: [
        { time: 'TBA', title: 'Event Schedule', desc: 'Schedule will be announced soon' }
      ],
      speakers: [
        { name: request.name, role: 'Organiser', emoji: '🎤' }
      ]
    });
    console.log('✅ Event details created');

    // Update host request status
    await db.collection('host_requests').doc(requestId).update({
      status: 'approved',
      approvedAt: firebase.firestore.FieldValue.serverTimestamp(),
      eventId: newEventId
    });
    console.log('✅ Host request updated to approved');

    showToast(`✅ Event "${request.eventName}" approved and is now live!`, 'success');
    await loadAllData();

  } catch (err) {
    console.error('❌ Approve error:', err);
    showToast('Error approving: ' + err.message, 'error');
  }
}

async function rejectHostRequest(requestId) {
  console.log('🔄 rejectHostRequest called with:', requestId);

  const confirmed = await adminConfirm('Reject this host request?');
  if (!confirmed) return;

  try {
    await db.collection('host_requests').doc(requestId).update({
      status: 'rejected',
      rejectedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    console.log('✅ Host request rejected');
    showToast('❌ Host request rejected.', 'info');
    await loadAllData();
  } catch (err) {
    console.error('❌ Reject error:', err);
    showToast('Error rejecting: ' + err.message, 'error');
  }
}

// ══════════════════════════════════════════════
// VIEW HOST REQUEST DETAILS
// ══════════════════════════════════════════════
function viewHostRequest(requestId) {
  const r = allHostRequests.find(h => h.id === requestId);
  if (!r) return;

  document.getElementById('modalTitle').textContent = '🎙️ Host Request Details';
  document.getElementById('modalSaveBtn').style.display = 'none';

  document.getElementById('modalBody').innerHTML = `
    <div class="host-detail">
      <div class="detail-row"><span class="detail-label">Organiser</span><span class="detail-value">${r.name || ''}</span></div>
      <div class="detail-row"><span class="detail-label">Organisation</span><span class="detail-value">${r.org || 'N/A'}</span></div>
      <div class="detail-row"><span class="detail-label">Email</span><span class="detail-value">${r.email || ''}</span></div>
      <div class="detail-row"><span class="detail-label">Phone</span><span class="detail-value">${r.phone || ''}</span></div>
      <div class="detail-row"><span class="detail-label">Event Name</span><span class="detail-value"><strong>${r.eventName || ''}</strong></span></div>
      <div class="detail-row"><span class="detail-label">Category</span><span class="detail-value">${capitalize(r.category || 'general')}</span></div>
      <div class="detail-row"><span class="detail-label">City</span><span class="detail-value">${r.city || ''}</span></div>
      <div class="detail-row"><span class="detail-label">Price</span><span class="detail-value"><strong>${r.price || 'Free'}</strong></span></div>
      <div class="detail-row"><span class="detail-label">Status</span><span class="detail-value"><span class="status-badge status-${r.status || 'pending'}">${r.status || 'pending'}</span></span></div>
      <div class="detail-row"><span class="detail-label">Submitted</span><span class="detail-value">${formatDate(r.createdAt)}</span></div>
    </div>
    <div class="form-group">
      <label>Description</label>
      <div style="background:rgba(255,255,255,0.03);padding:1rem;border-radius:8px;border:1px solid rgba(255,255,255,0.06);font-size:0.9rem;line-height:1.6;color:var(--text);">
        ${escapeHtml(r.description || 'No description provided.')}
      </div>
    </div>
  `;

  openAdminModal();
}

// ══════════════════════════════════════════════
// VIEW MESSAGE
// ══════════════════════════════════════════════
function viewMessage(msgId) {
  const m = allMessages.find(msg => msg.id === msgId);
  if (!m) return;

  document.getElementById('modalTitle').textContent = '✉️ Message Details';
  document.getElementById('modalSaveBtn').style.display = 'none';

  document.getElementById('modalBody').innerHTML = `
    <div class="host-detail">
      <div class="detail-row"><span class="detail-label">From</span><span class="detail-value"><strong>${m.name || ''}</strong></span></div>
      <div class="detail-row"><span class="detail-label">Email</span><span class="detail-value">${m.email || ''}</span></div>
      <div class="detail-row"><span class="detail-label">Subject</span><span class="detail-value">${m.subject || ''}</span></div>
      <div class="detail-row"><span class="detail-label">Type</span><span class="detail-value">${capitalize(m.type || 'general')}</span></div>
      <div class="detail-row"><span class="detail-label">Date</span><span class="detail-value">${formatDate(m.createdAt)}</span></div>
    </div>
    <div class="form-group">
      <label>Message</label>
      <div style="background:rgba(255,255,255,0.03);padding:1rem;border-radius:8px;border:1px solid rgba(255,255,255,0.06);font-size:0.9rem;line-height:1.6;color:var(--text);">
        ${escapeHtml(m.message || '')}
      </div>
    </div>
  `;

  openAdminModal();
}

// ══════════════════════════════════════════════
// EDIT REGISTRATION
// ══════════════════════════════════════════════
function editRegistration(regId) {
  const r = allRegistrations.find(reg => reg.id === regId);
  if (!r) return;

  currentEditData = { collection: 'registrations', docId: regId };
  document.getElementById('modalTitle').textContent = '✏️ Edit Registration';
  document.getElementById('modalSaveBtn').style.display = 'inline-flex';

  document.getElementById('modalBody').innerHTML = `
    <div class="form-row">
      <div class="form-group">
        <label>First Name</label>
        <input type="text" id="editFirstName" value="${escapeHtml(r.firstName || '')}" />
      </div>
      <div class="form-group">
        <label>Last Name</label>
        <input type="text" id="editLastName" value="${escapeHtml(r.lastName || '')}" />
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label>Email</label>
        <input type="email" id="editEmail" value="${escapeHtml(r.email || '')}" />
      </div>
      <div class="form-group">
        <label>Phone</label>
        <input type="tel" id="editPhone" value="${escapeHtml(r.phone || '')}" />
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label>Event</label>
        <input type="text" id="editEvent" value="${escapeHtml(r.event || '')}" />
      </div>
      <div class="form-group">
        <label>Tickets</label>
        <input type="number" id="editTickets" value="${r.tickets || 1}" min="1" />
      </div>
    </div>
    <div class="form-group">
      <label>Status</label>
      <select id="editStatus">
        <option value="pending_payment" ${r.status === 'pending_payment' ? 'selected' : ''}>Pending Payment</option>
        <option value="paid" ${r.status === 'paid' ? 'selected' : ''}>Paid</option>
        <option value="confirmed" ${r.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
        <option value="cancelled" ${r.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
      </select>
    </div>
    <div class="form-group">
      <label>Organisation</label>
      <input type="text" id="editOrg" value="${escapeHtml(r.org || '')}" />
    </div>
    <div class="form-group">
      <label>Note</label>
      <textarea id="editNote" rows="2">${escapeHtml(r.note || '')}</textarea>
    </div>
  `;

  openAdminModal();
}

// ══════════════════════════════════════════════
// EDIT EVENT
// ══════════════════════════════════════════════
function editEvent(docId) {
  const e = allEvents.find(ev => ev.docId === docId);
  if (!e) return;

  currentEditData = { collection: 'events', docId: docId };
  document.getElementById('modalTitle').textContent = '✏️ Edit Event';
  document.getElementById('modalSaveBtn').style.display = 'inline-flex';

  document.getElementById('modalBody').innerHTML = `
    <div class="form-row">
      <div class="form-group">
        <label>Title</label>
        <input type="text" id="editTitle" value="${escapeHtml(e.title || '')}" />
      </div>
      <div class="form-group">
        <label>Icon (Emoji)</label>
        <input type="text" id="editIcon" value="${e.icon || '🎉'}" />
      </div>
    </div>
    <div class="form-group">
      <label>Description</label>
      <textarea id="editDesc" rows="3">${escapeHtml(e.desc || '')}</textarea>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label>Category</label>
        <select id="editCategory">
          <option value="college" ${e.category === 'college' ? 'selected' : ''}>College</option>
          <option value="corporate" ${e.category === 'corporate' ? 'selected' : ''}>Corporate</option>
          <option value="concert" ${e.category === 'concert' ? 'selected' : ''}>Concert</option>
          <option value="general" ${e.category === 'general' ? 'selected' : ''}>General</option>
        </select>
      </div>
      <div class="form-group">
        <label>Date</label>
        <input type="text" id="editDate" value="${escapeHtml(e.date || '')}" placeholder="e.g. Mar 15, 2025" />
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label>Location</label>
        <input type="text" id="editLocation" value="${escapeHtml(e.location || '')}" />
      </div>
      <div class="form-group">
        <label>Price</label>
        <input type="text" id="editPrice" value="${escapeHtml(e.price || '')}" placeholder="e.g. ₹499 or Free" />
      </div>
    </div>
    <div class="form-group">
      <label>Featured</label>
      <select id="editFeatured">
        <option value="true" ${e.featured ? 'selected' : ''}>Yes — Show on homepage</option>
        <option value="false" ${!e.featured ? 'selected' : ''}>No</option>
      </select>
    </div>
  `;

  openAdminModal();
}

// ══════════════════════════════════════════════
// SAVE MODAL DATA
// ══════════════════════════════════════════════
async function saveModalData() {
  if (!currentEditData) {
    console.error('❌ No edit data set');
    return;
  }
  const { collection, docId } = currentEditData;
  console.log('💾 Saving to', collection, docId);

  try {
    let updateData = {};

    if (collection === 'registrations') {
      updateData = {
        firstName: document.getElementById('editFirstName').value.trim(),
        lastName: document.getElementById('editLastName').value.trim(),
        email: document.getElementById('editEmail').value.trim(),
        phone: document.getElementById('editPhone').value.trim(),
        event: document.getElementById('editEvent').value.trim(),
        tickets: parseInt(document.getElementById('editTickets').value) || 1,
        status: document.getElementById('editStatus').value,
        org: document.getElementById('editOrg').value.trim(),
        note: document.getElementById('editNote').value.trim(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
    } else if (collection === 'events') {
      updateData = {
        title: document.getElementById('editTitle').value.trim(),
        icon: document.getElementById('editIcon').value.trim(),
        desc: document.getElementById('editDesc').value.trim(),
        category: document.getElementById('editCategory').value,
        date: document.getElementById('editDate').value.trim(),
        location: document.getElementById('editLocation').value.trim(),
        price: document.getElementById('editPrice').value.trim(),
        featured: document.getElementById('editFeatured').value === 'true',
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
    }

    console.log('📝 Update data:', updateData);
    await db.collection(collection).doc(docId).update(updateData);
    console.log('✅ Record updated successfully');
    closeAdminModal();
    showToast('✅ Record updated successfully!', 'success');
    await loadAllData();
  } catch (err) {
    console.error('❌ Save error:', err);
    showToast('Error saving: ' + err.message, 'error');
  }
}

// ══════════════════════════════════════════════
// DELETE RECORD
// ══════════════════════════════════════════════
async function deleteRecord(collection, docId) {
  console.log('🗑️ deleteRecord called:', collection, docId);

  const confirmed = await adminConfirm('Are you sure you want to delete this record? This action cannot be undone.');
  if (!confirmed) return;

  try {
    console.log('🗑️ Deleting from', collection, docId);
    await db.collection(collection).doc(docId).delete();
    console.log('✅ Record deleted');
    showToast('🗑️ Record deleted successfully.', 'info');
    await loadAllData();
  } catch (err) {
    console.error('❌ Delete error:', err);
    showToast('Error deleting: ' + err.message, 'error');
  }
}

// ══════════════════════════════════════════════
// MODAL HELPERS
// ══════════════════════════════════════════════
function openAdminModal() {
  document.getElementById('adminModal').classList.add('show');
}

function closeAdminModal() {
  document.getElementById('adminModal').classList.remove('show');
  currentEditData = null;
}

document.addEventListener('click', (e) => {
  if (e.target.id === 'adminModal') closeAdminModal();
});

// ══════════════════════════════════════════════
// TABLE SEARCH / FILTER
// ══════════════════════════════════════════════
function filterTable(panelName) {
  const searchMap = {
    registrations: 'searchReg',
    hostRequests: 'searchHost',
    events: 'searchEvents',
    messages: 'searchMessages',
    payments: 'searchPayments'
  };

  const tableMap = {
    registrations: 'tableRegistrations',
    hostRequests: 'tableHostRequests',
    events: 'tableEvents',
    messages: 'tableMessages',
    payments: 'tablePayments'
  };

  const searchInput = document.getElementById(searchMap[panelName]);
  const table = document.getElementById(tableMap[panelName]);
  if (!searchInput || !table) return;

  const query = searchInput.value.trim().toLowerCase();
  const rows = table.querySelectorAll('tbody tr');

  rows.forEach(row => {
    const searchText = row.getAttribute('data-search') || '';
    row.style.display = searchText.includes(query) ? '' : 'none';
  });
}

// ══════════════════════════════════════════════
// UTILITIES
// ══════════════════════════════════════════════
function formatDate(timestamp) {
  if (!timestamp) return 'N/A';
  if (timestamp.toDate) {
    return timestamp.toDate().toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }
  return 'N/A';
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ══════════════════════════════════════════════
// INIT
// ══════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', initAdmin);
