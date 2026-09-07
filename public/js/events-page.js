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
 * EventSpark Events Directory Script (events.html)
 * Manages all-event discovery, multi-filtering by Indian cities and categories,
 * sorting by price/featured, Razorpay payment processing, digital wallet passes, and modals.
 */

document.addEventListener('DOMContentLoaded', () => {
  const state = {
    events: [],
    currentCategory: 'all',
    currentCity: 'all',
    currentSort: 'featured',
    searchQuery: '',
    viewMode: 'table',
    activeEventId: null,
    selectedTierIndex: 0,
    ticketQuantity: 1,
    userToken: localStorage.getItem('eventspark_user_jwt'),
    currentUser: null,
    // Never trust cached passes as proof of authentication. Tickets are loaded
    // from the authenticated account only after /api/auth/me succeeds.
    userPasses: [],
    pendingCheckout: null,
    mouse: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    cursor: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    preview: { x: window.innerWidth / 2, y: window.innerHeight / 2 }
  };

  // URL Query Params Check (e.g. ?category=college or ?city=mumbai)
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('category')) state.currentCategory = urlParams.get('category').toLowerCase();
  if (urlParams.get('city')) state.currentCity = urlParams.get('city').toLowerCase();
  if (urlParams.get('search')) state.searchQuery = urlParams.get('search');

  // Sound Engine
  window.soundEngine = new SoundEngine();

  // Back To Top
  // events.html does not load app.js, so wire this control here.
  const backToTopBtn = document.getElementById('back-to-top-btn');
  if (backToTopBtn) {
    backToTopBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      // Fallback for browsers/layouts where the document root owns scrolling.
      requestAnimationFrame(() => {
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      });
    });
  }

  // DOM Elements
  const customCursor = document.getElementById('custom-cursor');
  const cursorDot = document.getElementById('cursor-dot');
  const cursorPreview = document.getElementById('cursor-preview');
  const cursorPreviewImg = document.getElementById('cursor-preview-img');
  const cursorPreviewBadge = document.getElementById('cursor-preview-badge');
  const cursorPreviewLocation = document.getElementById('cursor-preview-location');

  const eventsTableContainer = document.getElementById('events-table-body');
  const eventsGridContainer = document.getElementById('events-grid-container');
  const categoryPillsContainer = document.getElementById('category-pills-row');
  const citySelect = document.getElementById('city-filter-select');
  const sortSelect = document.getElementById('sort-filter-select');
  const searchInput = document.getElementById('event-search-input');
  const viewTableBtn = document.getElementById('view-mode-table');
  const viewGridBtn = document.getElementById('view-mode-grid');
  const totalBadge = document.getElementById('events-total-badge');

  // Modals
  const eventModal = document.getElementById('event-dossier-modal');
  const hostModal = document.getElementById('host-submission-modal');
  const passConfirmedModal = document.getElementById('pass-confirmed-modal');
  const userDrawerModal = document.getElementById('user-drawer-modal');
  const fullscreenMenu = document.getElementById('fullscreen-nav-menu');
  const toast = document.getElementById('toast-notification');
  const toastMessage = document.getElementById('toast-message');

  const soundToggleBtn = document.getElementById('sound-toggle-btn');
  function syncSoundToggleUI() {
    if (!soundToggleBtn || !window.soundEngine) return;
    const isSoundOn = !window.soundEngine.isMuted;
    document.documentElement.classList.toggle('eventspark-sound-enabled', isSoundOn);
    soundToggleBtn.classList.toggle('active', isSoundOn);
    soundToggleBtn.setAttribute('aria-pressed', String(isSoundOn));
    const textSpan = soundToggleBtn.querySelector('.sound-btn-text');
    if (textSpan) textSpan.textContent = isSoundOn ? 'SOUND ON' : 'SOUND OFF';
  }
  syncSoundToggleUI();
  const openAuthBtn = document.getElementById('open-auth-btn');
  const authBtnLabel = openAuthBtn;
  const cachedProfile = (() => { try { return JSON.parse(localStorage.getItem('eventspark_user_profile') || 'null'); } catch (_) { return null; } })();
  if (authBtnLabel && state.userToken && cachedProfile && cachedProfile.name) authBtnLabel.textContent = cachedProfile.name.toUpperCase();
  const openTicketsBtn = document.getElementById('open-tickets-btn') || document.getElementById('open-tickets-btn-main');
  const footerMyPassesLink = document.getElementById('footer-my-passes-link');

  // Match the homepage's glass/blur navbar behavior on Explore Events.
  const siteHeader = document.querySelector('.site-header');
  const syncHeader = () => siteHeader?.classList.toggle('scrolled', window.scrollY > 40);
  window.addEventListener('scroll', syncHeader, { passive: true });
  syncHeader();

  // 1. Cursor Physics
  window.addEventListener('mousemove', (e) => {
    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;
    if (cursorDot) cursorDot.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  });

  const lerp = (start, end, f) => start + (end - start) * f;
  function renderCursorPhysics() {
    state.cursor.x = lerp(state.cursor.x, state.mouse.x, 0.2);
    state.cursor.y = lerp(state.cursor.y, state.mouse.y, 0.2);
    if (customCursor) customCursor.style.transform = `translate(${state.cursor.x}px, ${state.cursor.y}px)`;

    if (cursorPreview && cursorPreview.classList.contains('active')) {
      state.preview.x = lerp(state.preview.x, state.mouse.x + 30, 0.12);
      state.preview.y = lerp(state.preview.y, state.mouse.y - 110, 0.12);
      cursorPreview.style.transform = `translate(${state.preview.x}px, ${state.preview.y}px)`;
    }
    requestAnimationFrame(renderCursorPhysics);
  }
  requestAnimationFrame(renderCursorPhysics);

  function attachCursorHoverEffects() {
    document.querySelectorAll('a, button, input, select, textarea, .event-row, .grid-event-card, .wallet-pass-card').forEach(el => {
      el.addEventListener('mouseenter', () => {
        if (customCursor) customCursor.classList.add('cursor-hover');
        if (window.soundEngine) window.soundEngine.playHover();
      });
      el.addEventListener('mouseleave', () => {
        if (customCursor) customCursor.classList.remove('cursor-hover');
      });
      el.addEventListener('mousedown', () => {
        if (customCursor) customCursor.classList.add('cursor-click');
        if (window.soundEngine) window.soundEngine.playClick();
      });
      el.addEventListener('mouseup', () => {
        if (customCursor) customCursor.classList.remove('cursor-click');
      });
    });
  }

  // 2. Fetch Events from Backend
  async function loadEvents() {
    try {
      const url = `/api/events?sort=${encodeURIComponent(state.currentSort)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await apiFetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          state.events = data.data;
          renderCategoryPills();
          populateCityDropdown();
          renderEvents();
          if (totalBadge) totalBadge.textContent = `${data.totalCount ?? state.events.length} TOTAL EVENTS IN CANON`;
        }
      }
    } catch (e) {
      console.error('Unable to load events from the database/API:', e.message);
      state.events = [];
      renderCategoryPills();
      populateCityDropdown();
      renderEvents();
    }
  }

  // 3. Filter & Sort Logic
  function getFilteredEvents() {
    return state.events.filter(ev => {
      const matchesCat = state.currentCategory === 'all' || ev.category.toLowerCase() === state.currentCategory.toLowerCase();
      const matchesCity = state.currentCity === 'all' || ev.city.toLowerCase() === state.currentCity.toLowerCase();
      const q = state.searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        ev.title.toLowerCase().includes(q) ||
        (ev.description && ev.description.toLowerCase().includes(q)) ||
        (ev.cityName && ev.cityName.toLowerCase().includes(q)) ||
        (ev.venue && ev.venue.toLowerCase().includes(q)) ||
        (ev.lineup && ev.lineup.some(a => a.toLowerCase().includes(q)));

      return matchesCat && matchesCity && matchesSearch;
    });
  }

  function renderEvents() {
    const list = getFilteredEvents();

    if (list.length === 0) {
      eventsTableContainer.innerHTML = `
        <div class="no-results-box" style="text-align: center; padding: 4rem 1rem;">
          <div class="badge-tag badge-lime" style="margin-bottom: 1rem;">NO MATCHES FOUND</div>
          <h3 style="color: #fff; margin-bottom: 8px;">NO EVENTS FOUND FOR THIS CRITERIA</h3>
          <p style="color: var(--text-muted); margin-bottom: 1.5rem;">Try selecting "ALL INDIA" or search for artists, comedy shows, or college fests.</p>
          <button class="btn btn-outline" id="reset-filters-btn">RESET ALL FILTERS</button>
        </div>
      `;
      eventsGridContainer.innerHTML = '';
      const resetBtn = document.getElementById('reset-filters-btn');
      if (resetBtn) resetBtn.addEventListener('click', resetFilters);
      return;
    }

    // 1. Table View
    let tableHtml = '';
    list.forEach(ev => {
      const dateStr = ev.date ? ev.date.split('—')[0].trim() : 'TBA';
      const lineupPreview = ev.lineup && ev.lineup.length ? `• ${ev.lineup.slice(0, 2).join(', ')}` : '';

      tableHtml += `
        <div class="event-row" data-id="${ev.id}" data-img="${ev.image}" data-badge="${ev.badge}" data-city="${ev.cityName}">
          <div class="event-row-index">${ev.index}</div>
          <div class="event-row-date">
            <span class="event-date-main">${dateStr}</span>
            <span class="event-date-time">${ev.doors}</span>
          </div>
          <div class="event-row-title-block">
            <h3 class="event-row-title">${ev.title}</h3>
            <div class="event-row-tags">
              <span class="badge-tag ${ev.badge === 'FEATURED' ? 'badge-lime' : ''}">${ev.badge}</span>
              <span>${lineupPreview}</span>
            </div>
          </div>
          <div class="event-row-venue-block">
            <span class="event-row-city">${ev.cityName}</span>
            <span class="event-row-venue">${(ev.venue || '').split(',')[0]}</span>
          </div>
          <div class="event-row-category">
            <span class="badge-tag">${ev.categoryLabel}</span>
          </div>
          <div class="event-row-action">
            <span class="event-row-price">${ev.price}</span>
            <div class="event-row-arrow-btn">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
            </div>
          </div>
        </div>
      `;
    });
    eventsTableContainer.innerHTML = tableHtml;

    // 2. Grid View
    let gridHtml = '';
    list.forEach(ev => {
      gridHtml += `
        <div class="grid-event-card" data-id="${ev.id}">
          <div class="grid-card-media">
            <img src="${ev.image}" alt="${ev.title}" loading="lazy">
            <div class="grid-card-badge">
              <span class="badge-tag ${ev.badge === 'FEATURED' ? 'badge-lime' : ''}">${ev.badge}</span>
            </div>
            <div class="grid-card-index">${ev.index}</div>
          </div>
          <div class="grid-card-body">
            <div>
              <div class="grid-card-meta-top">
                <span>${ev.date}</span>
                <span>${ev.cityName}</span>
              </div>
              <h3 class="grid-card-title">${ev.title}</h3>
              <p class="grid-card-venue">${ev.venue}</p>
            </div>
            <div class="grid-card-footer">
              <span class="grid-card-price">${ev.price}</span>
              <button class="btn btn-outline" style="padding: 8px 16px; font-size: 0.72rem;">DOSSIER & RSVP</button>
            </div>
          </div>
        </div>
      `;
    });
    eventsGridContainer.innerHTML = gridHtml;

    setViewMode(state.viewMode);

    attachEventRowListeners();
    attachCursorHoverEffects();
  }

  function attachEventRowListeners() {
    document.querySelectorAll('.event-row, .grid-event-card').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-id');
        openEventDossier(id);
      });
    });

    document.querySelectorAll('.event-row').forEach(row => {
      row.addEventListener('mouseenter', () => {
        const imgUrl = row.getAttribute('data-img');
        const badge = row.getAttribute('data-badge');
        const city = row.getAttribute('data-city');
        if (cursorPreview && cursorPreviewImg) {
          cursorPreviewImg.src = imgUrl;
          cursorPreviewBadge.textContent = badge;
          cursorPreviewLocation.textContent = city;
          cursorPreview.classList.add('active');
        }
      });
      row.addEventListener('mouseleave', () => {
        if (cursorPreview) cursorPreview.classList.remove('active');
      });
    });
  }

  function resetFilters() {
    state.currentCategory = 'all';
    state.currentCity = 'all';
    state.searchQuery = '';
    state.currentSort = 'featured';
    if (searchInput) searchInput.value = '';
    if (citySelect) citySelect.value = 'all';
    if (sortSelect) sortSelect.value = 'featured';
    document.querySelectorAll('.category-pill-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-cat') === 'all');
    });
    renderEvents();
    showToast('Filters reset to all events.');
  }

  // 4. Category Pills & City Dropdown
  function renderCategoryPills() {
    // Categories are derived ONLY from the categories actually assigned to
    // published/loaded events. Admin does not need to maintain a separate
    // category list: adding a new category to an event automatically creates
    // its filter pill here.
    const categoriesMap = new Map();
    categoriesMap.set('all', { label: 'ALL EVENTS', count: state.events.length });

    state.events.forEach(ev => {
      const raw = String(ev.category || '').trim();
      if (!raw) return;

      const key = raw.toLowerCase().trim().replace(/\s+/g, '-');
      const label = String(ev.categoryLabel || raw)
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase();

      if (!categoriesMap.has(key)) {
        categoriesMap.set(key, { label, count: 0 });
      }
      categoriesMap.get(key).count++;
    });

    let pillsHtml = '';
    categoriesMap.forEach((item, catId) => {
      const isActive = catId === state.currentCategory ? 'active' : '';
      pillsHtml += `
        <button class="category-pill-btn ${isActive}" data-cat="${catId}" role="tab" aria-selected="${catId === state.currentCategory}">
          <span>${item.label}</span>
          <span class="pill-count">(${item.count})</span>
        </button>
      `;
    });

    categoryPillsContainer.innerHTML = pillsHtml;

    document.querySelectorAll('.category-pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const cat = btn.getAttribute('data-cat');
        state.currentCategory = cat;
        document.querySelectorAll('.category-pill-btn').forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        renderEvents();
      });
    });
  }

  function populateCityDropdown() {
    const cities = new Set(['all']);
    state.events.forEach(e => {
      if (e.city) cities.add(e.city.toLowerCase());
    });

    let opts = `<option value="all">ALL INDIA (CITIES)</option>`;
    cities.forEach(c => {
      if (c === 'all') return;
      opts += `<option value="${c}" ${c === state.currentCity ? 'selected' : ''}>${c.toUpperCase()}</option>`;
    });
    citySelect.innerHTML = opts;

    citySelect.addEventListener('change', (e) => {
      state.currentCity = e.target.value;
      renderEvents();
    });
  }

  // Sorting
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      state.currentSort = e.target.value;
      loadEvents();
    });
  }

  // Search
  let searchTimer;
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.searchQuery = e.target.value;
        renderEvents();
      }, 150);
    });
  }

  // View Switcher
  function setViewMode(mode) {
    state.viewMode = mode === 'grid' ? 'grid' : 'table';
    document.body.classList.toggle('events-page-view-grid', state.viewMode === 'grid');
    document.body.classList.toggle('events-page-view-table', state.viewMode === 'table');

    // Never use flex on #events-table-body: its event rows must stack vertically.
    if (eventsTableContainer) eventsTableContainer.style.display = state.viewMode === 'table' ? 'block' : 'none';
    if (eventsGridContainer) eventsGridContainer.style.display = state.viewMode === 'grid' ? 'grid' : 'none';
    if (viewTableBtn) viewTableBtn.classList.toggle('active', state.viewMode === 'table');
    if (viewGridBtn) viewGridBtn.classList.toggle('active', state.viewMode === 'grid');
  }

  if (viewTableBtn && viewGridBtn) {
    viewTableBtn.addEventListener('click', () => setViewMode('table'));
    viewGridBtn.addEventListener('click', () => setViewMode('grid'));
  }

  // 5. Event Dossier & RSVP Checkout
  function clearCheckoutPersonalFields() {
    ['checkout-first-name','checkout-last-name','checkout-email','checkout-phone'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
  }

  function fillCheckoutFromUser() {
    if (!state.currentUser) return;
    const parts = (state.currentUser.name || '').trim().split(/\s+/).filter(Boolean);
    const first = document.getElementById('checkout-first-name');
    const last = document.getElementById('checkout-last-name');
    const email = document.getElementById('checkout-email');
    if (first) first.value = parts[0] || '';
    if (last) last.value = parts.slice(1).join(' ') || '';
    if (email) email.value = state.currentUser.email || '';
  }

  function restorePendingCheckoutAfterLogin() {
    const pending = state.pendingCheckout;
    if (!pending) return;
    const event = state.events.find(e => e.id === pending.eventId || e.rawId === pending.eventId);
    if (!event) { state.pendingCheckout = null; return; }
    state.activeEventId = event.id;
    state.selectedTierIndex = Math.max(0, Math.min(Number(pending.selectedTierIndex) || 0, (event.tiers?.length || 1) - 1));
    state.ticketQuantity = Math.max(1, Math.min(Number(pending.ticketQuantity) || 1, 10));
    const qty = document.getElementById('ticket-qty-val');
    if (qty) qty.textContent = String(state.ticketQuantity);
    document.querySelectorAll('.tier-radio-option').forEach((opt, idx) => opt.classList.toggle('selected', idx === state.selectedTierIndex));
    updateCheckoutTotal(event);

    // Restore the exact checkout information the guest entered before login.
    // This is intentionally kept only in memory during the current login flow;
    // it is never persisted to localStorage/sessionStorage.
    const first = document.getElementById('checkout-first-name');
    const last = document.getElementById('checkout-last-name');
    const email = document.getElementById('checkout-email');
    const phone = document.getElementById('checkout-phone');
    if (first) first.value = pending.firstName || '';
    if (last) last.value = pending.lastName || '';
    if (email) email.value = pending.email || '';
    if (phone) phone.value = pending.phone || '';

    // Make sure the user lands directly back on the ticket-buying screen.
    if (eventModal) eventModal.classList.add('active');
    document.body.style.overflow = 'hidden';
    state.pendingCheckout = null;
  }

  function openEventDossier(eventId) {
    const event = state.events.find(e => e.id === eventId || e.rawId === eventId);
    if (!event) return;

    state.activeEventId = event.id;
    state.selectedTierIndex = 0;
    state.ticketQuantity = 1;

    document.getElementById('dossier-banner-img').src = event.bannerImage || event.image;
    document.getElementById('dossier-badge').textContent = event.badge;
    document.getElementById('dossier-index').textContent = `INDEX // ${event.index}`;
    document.getElementById('dossier-title').textContent = event.title;
    document.getElementById('dossier-date').textContent = `${event.date} • DOORS: ${event.doors}`;
    document.getElementById('dossier-venue').textContent = event.venue;
    document.getElementById('dossier-desc').textContent = event.description;
    document.getElementById('ticket-qty-val').textContent = '1';
    clearCheckoutPersonalFields();
    if (state.pendingCheckout && state.pendingCheckout.eventId === event.id && state.currentUser) fillCheckoutFromUser();

    let lineupHtml = '';
    (event.lineup || []).forEach(artist => {
      lineupHtml += `<div class="dossier-lineup-chip">${artist}</div>`;
    });
    document.getElementById('dossier-lineup').innerHTML = lineupHtml || '<div class="dossier-lineup-chip">Live Artists</div>';

    let tagsHtml = '';
    (event.tags || []).forEach(tag => {
      tagsHtml += `<span class="badge-tag">${tag}</span>`;
    });
    document.getElementById('dossier-tags').innerHTML = tagsHtml;

    const tiers = event.tiers && event.tiers.length ? event.tiers : [{ name: 'General Admission', price: event.priceNum || 0, desc: 'Standard entry pass.' }];
    let tiersHtml = '';
    tiers.forEach((tier, idx) => {
      const isSelected = idx === 0 ? 'selected' : '';
      tiersHtml += `
        <div class="tier-radio-option ${isSelected}" data-index="${idx}">
          <div class="tier-info">
            <span class="tier-name">${tier.name}</span>
            <span class="tier-desc">${tier.desc || ''}</span>
          </div>
          <span class="tier-cost">₹ ${tier.price}</span>
        </div>
      `;
    });
    document.getElementById('ticket-tiers-container').innerHTML = tiersHtml;

    document.querySelectorAll('.tier-radio-option').forEach(opt => {
      opt.addEventListener('click', () => {
        document.querySelectorAll('.tier-radio-option').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        state.selectedTierIndex = parseInt(opt.getAttribute('data-index'), 10);
        updateCheckoutTotal(event);
        if (window.soundEngine) window.soundEngine.playClick();
      });
    });

    updateCheckoutTotal(event);
    eventModal.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (window.soundEngine) window.soundEngine.playSubBass();
  }
  window.openEventDossier = openEventDossier;

  function updateCheckoutTotal(event) {
    const tiers = event.tiers && event.tiers.length ? event.tiers : [{ name: 'General Admission', price: event.priceNum || 0 }];
    const selectedTier = tiers[state.selectedTierIndex] || tiers[0];
    const total = selectedTier.price * state.ticketQuantity;

    const totalEl = document.getElementById('checkout-total-price');
    const labelEl = document.getElementById('checkout-tier-label');
    if (totalEl) totalEl.textContent = `₹ ${total.toLocaleString('en-IN')}`;
    if (labelEl) labelEl.textContent = `${selectedTier.name} (${state.ticketQuantity}x)`;
  }

  // Quantity Counter
  const qtyMinus = document.getElementById('ticket-qty-minus');
  const qtyPlus = document.getElementById('ticket-qty-plus');
  const qtyVal = document.getElementById('ticket-qty-val');

  if (qtyMinus) {
    qtyMinus.addEventListener('click', () => {
      if (state.ticketQuantity > 1) {
        state.ticketQuantity--;
        qtyVal.textContent = state.ticketQuantity;
        const ev = state.events.find(e => e.id === state.activeEventId);
        if (ev) updateCheckoutTotal(ev);
        if (window.soundEngine) window.soundEngine.playClick();
      }
    });
  }

  if (qtyPlus) {
    qtyPlus.addEventListener('click', () => {
      if (state.ticketQuantity < 10) {
        state.ticketQuantity++;
        qtyVal.textContent = state.ticketQuantity;
        const ev = state.events.find(e => e.id === state.activeEventId);
        if (ev) updateCheckoutTotal(ev);
        if (window.soundEngine) window.soundEngine.playClick();
      }
    });
  }

  // Razorpay Checkout / Instant Verification
  const bookingForm = document.getElementById('checkout-booking-form');
  if (bookingForm) {
    bookingForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const event = state.events.find(e => e.id === state.activeEventId);
      if (!event) return;

      if (!state.userToken || !state.currentUser) {
        // Keep the complete in-progress checkout in memory so login can return
        // the user to the exact ticket screen without making them start over.
        state.pendingCheckout = {
          eventId: event.id,
          selectedTierIndex: state.selectedTierIndex,
          ticketQuantity: state.ticketQuantity,
          firstName: document.getElementById('checkout-first-name')?.value.trim() || '',
          lastName: document.getElementById('checkout-last-name')?.value.trim() || '',
          email: document.getElementById('checkout-email')?.value.trim() || '',
          phone: document.getElementById('checkout-phone')?.value.trim() || ''
        };
        showToast('Please login to buy tickets.');
        openUserDrawer('auth');
        return;
      }

      const tiers = event.tiers && event.tiers.length ? event.tiers : [{ name: 'General Admission', price: event.priceNum || 0 }];
      const selectedTier = tiers[state.selectedTierIndex] || tiers[0];

      const firstName = document.getElementById('checkout-first-name').value.trim();
      const lastName = document.getElementById('checkout-last-name').value.trim();
      const email = document.getElementById('checkout-email').value.trim().toLowerCase();
      if (!email) { showToast('Please enter the email address where the ticket should be sent.'); return; }
      const phone = document.getElementById('checkout-phone').value.trim();
      const note = ''; // Organisation/college is intentionally not collected at checkout.

      const submitBtn = document.getElementById('proceed-checkout-btn');
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span>SECURING PASS...</span>`;

      try {
        const orderRes = await apiFetch('/api/create-order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(state.userToken ? { 'Authorization': `Bearer ${state.userToken}` } : {})
          },
          body: JSON.stringify({
            eventName: event.title,
            ticketCount: state.ticketQuantity,
            firstName,
            lastName,
            email,
            phone,
            organisation: '',
            tierName: selectedTier.name,
            unitPrice: selectedTier.price
          })
        });
        const orderData = await orderRes.json();

        if (!orderRes.ok || !orderData.success) {
          throw new Error(orderData.error || 'Could not initiate booking order.');
        }

        if (orderData.razorpayKeyId && typeof Razorpay !== 'undefined' && !orderData.isFree) {
          const options = {
            key: orderData.razorpayKeyId,
            amount: orderData.amount,
            currency: 'INR',
            name: 'EventSpark India',
            description: `${event.title} — ${selectedTier.name}`,
            image: event.image,
            order_id: orderData.orderId,
            prefill: {
              name: `${firstName} ${lastName}`,
              email: email,
              contact: phone
            },
            theme: { color: '#ccff00' },
            handler: async function (response) {
              await completePaymentVerification({
                orderId: response.razorpay_order_id || orderData.orderId,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
                firstName,
                lastName,
                email,
                phone,
                eventName: event.title,
                ticketCount: state.ticketQuantity,
                tierName: selectedTier.name,
                unitPrice: selectedTier.price,
                organisation: note
              });
            },
            modal: {
              ondismiss: function() {
                submitBtn.disabled = false;
                submitBtn.innerHTML = `<span>PROCEED TO SECURE CHECKOUT</span>`;
              }
            }
          };
          const rzp = new Razorpay(options);
          rzp.open();
        } else {
          await completePaymentVerification({
            orderId: orderData.orderId,
            paymentId: `SIM-PAY-${Date.now()}`,
            firstName,
            lastName,
            email,
            phone,
            eventName: event.title,
            ticketCount: state.ticketQuantity,
            tierName: selectedTier.name,
            unitPrice: selectedTier.price,
            organisation: note
          });
        }
      } catch (err) {
        showToast(err.message || 'Payment processing error.');
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>PROCEED TO SECURE CHECKOUT</span>`;
      }
    });
  }

  async function completePaymentVerification(payload) {
    try {
      const res = await apiFetch('/api/verify-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(state.userToken ? { 'Authorization': `Bearer ${state.userToken}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (res.ok && data.success && data.pass) {
        state.userPasses.unshift(data.pass);
        localStorage.setItem('eventspark_local_passes', JSON.stringify(state.userPasses));

        closeModal(eventModal);
        renderConfirmedPassModal(data.pass);

        if (window.soundEngine) window.soundEngine.playSuccess();
        showToast(`Pass confirmed! Ticket #${data.pass.ticketCode} added to Digital Wallet.`);
      } else {
        throw new Error(data.error || 'Verification error.');
      }
    } catch (err) {
      showToast(err.message || 'Error confirming ticket.');
    } finally {
      const submitBtn = document.getElementById('proceed-checkout-btn');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>PROCEED TO SECURE CHECKOUT</span>`;
      }
    }
  }

  function renderConfirmedPassModal(pass) {
    document.getElementById('confirmed-event-name').textContent = pass.eventName;
    document.getElementById('confirmed-qr-img').src = pass.qrDataUrl;
    document.getElementById('confirmed-ticket-code').textContent = pass.ticketCode;
    document.getElementById('confirmed-holder-name').textContent = pass.attendeeName;
    document.getElementById('confirmed-tier-name').textContent = pass.tierName;
    document.getElementById('confirmed-ticket-count').textContent = `${pass.ticketCount} Pass(es)`;

    passConfirmedModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  const printPassBtn = document.getElementById('print-pass-btn');
  if (printPassBtn) {
    printPassBtn.addEventListener('click', () => {
      const pass = {
        eventName: document.getElementById('confirmed-event-name')?.textContent || 'EVENT',
        ticketCode: document.getElementById('confirmed-ticket-code')?.textContent || '',
        attendeeName: document.getElementById('confirmed-holder-name')?.textContent || 'Attendee',
        tierName: document.getElementById('confirmed-tier-name')?.textContent || 'Pass',
        ticketCount: parseInt(document.getElementById('confirmed-ticket-count')?.textContent || '1', 10) || 1,
        qrDataUrl: document.getElementById('confirmed-qr-img')?.src || ''
      };
      printTicketInNewTab(pass);
    });
  }

  // 6. User Drawer (My Passes & Auth)
  if (openAuthBtn) openAuthBtn.addEventListener('click', () => openUserDrawer('auth'));
  if (openTicketsBtn) openTicketsBtn.addEventListener('click', () => openUserDrawer('tickets'));
  if (footerMyPassesLink) footerMyPassesLink.addEventListener('click', (e) => {
    e.preventDefault();
    openUserDrawer('tickets');
  });

  function openUserDrawer(view = 'tickets') {
    userDrawerModal.classList.add('active');
    document.body.style.overflow = 'hidden';

    // Prevent a previously opened checkout/digital-pass modal from appearing
    // behind/over the account drawer.
    if (passConfirmedModal) passConfirmedModal.classList.remove('active');

    if (view === 'auth') {
      // SIGN UP / LOG IN opens only the authentication pane.
      if (paneAuth && paneMyPasses) { paneAuth.style.display = 'block'; paneMyPasses.style.display = 'none'; }
      if (!state.currentUser) clearAuthCredentials();
      updateUserAuthUI();
    } else {
      // MY TICKETS opens the ticket pane even when logged out. The pane shows
      // a login-required message instead of switching to the auth form.
      if (paneMyPasses && paneAuth) { paneMyPasses.style.display = 'block'; paneAuth.style.display = 'none'; }
      loadUserPassesView();
    }
  }

  const tabMyPassesBtn = document.getElementById('tab-my-passes-btn');
  const tabAuthBtn = document.getElementById('tab-auth-btn');
  const paneMyPasses = document.getElementById('pane-my-passes');
  const paneAuth = document.getElementById('pane-auth');

  if (tabMyPassesBtn && tabAuthBtn) {
    tabMyPassesBtn.addEventListener('click', () => {
      tabMyPassesBtn.classList.add('active');
      tabAuthBtn.classList.remove('active');
      paneMyPasses.style.display = 'block';
      paneAuth.style.display = 'none';
      loadUserPassesView();
    });

    tabAuthBtn.addEventListener('click', () => {
      tabAuthBtn.classList.add('active');
      tabMyPassesBtn.classList.remove('active');
      paneAuth.style.display = 'block';
      paneMyPasses.style.display = 'none';
    });
  }

  let isRegisterMode = false;
  const authModeTitle = document.getElementById('auth-mode-title');
  const authNameGroup = document.getElementById('auth-name-group');
  const userAuthSubmitBtn = document.getElementById('user-auth-submit-btn');
  const authLoginMode = document.getElementById('auth-login-mode');
  const authSignupMode = document.getElementById('auth-signup-mode');

  function setAuthMode(nextRegisterMode) {
    const modeChanged = isRegisterMode !== nextRegisterMode;
    isRegisterMode = nextRegisterMode;
    if (modeChanged) {
      // Keep login and sign-up input state isolated: switching modes clears the
      // credentials from the other mode instead of displaying them there.
      const emailInput = document.getElementById('user-auth-email');
      const passwordInput = document.getElementById('user-auth-password');
      const nameInput = document.getElementById('user-reg-name');
      if (emailInput) emailInput.value = '';
      if (passwordInput) { passwordInput.value = ''; passwordInput.type = 'password'; }
      if (nameInput) nameInput.value = '';
      document.querySelectorAll('.password-toggle[data-target="user-auth-password"]').forEach(btn => {
        btn.textContent = 'SHOW';
        btn.setAttribute('aria-label', 'Show password');
      });
    }
    if (authModeTitle) authModeTitle.textContent = isRegisterMode ? 'CREATE YOUR EVENTSPARK ACCOUNT' : 'LOG IN TO EVENTSPARK';
    if (authNameGroup) authNameGroup.style.display = isRegisterMode ? 'block' : 'none';
    if (userAuthSubmitBtn) userAuthSubmitBtn.innerHTML = `<span>${isRegisterMode ? 'SIGN UP' : 'LOG IN'}</span>`;
    if (authLoginMode) authLoginMode.classList.toggle('active', !isRegisterMode);
    if (authSignupMode) authSignupMode.classList.toggle('active', isRegisterMode);
  }
  if (authLoginMode) authLoginMode.addEventListener('click', () => setAuthMode(false));
  if (authSignupMode) authSignupMode.addEventListener('click', () => setAuthMode(true));
  setAuthMode(false);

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

  function clearAuthCredentials() {
    const emailInput = document.getElementById('user-auth-email');
    const passwordInput = document.getElementById('user-auth-password');
    const nameInput = document.getElementById('user-reg-name');
    if (emailInput) emailInput.value = '';
    if (passwordInput) { passwordInput.value = ''; passwordInput.type = 'password'; }
    if (nameInput) nameInput.value = '';
    document.querySelectorAll('.password-toggle[data-target="user-auth-password"]').forEach(btn => { btn.textContent='SHOW'; btn.setAttribute('aria-label','Show password'); });
  }

  const userAuthForm = document.getElementById('user-auth-form');
  const loggedInBox = document.getElementById('auth-logged-in-box');
  const userLogoutBtn = document.getElementById('user-logout-btn');

  if (userAuthForm) {
    userAuthForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('user-auth-email').value.trim();
      const password = document.getElementById('user-auth-password').value;
      const name = document.getElementById('user-reg-name').value.trim();

      const endpoint = isRegisterMode ? '/api/auth/register' : '/api/auth/login';
      const body = isRegisterMode ? { name, email, password } : { email, password };

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();

        if (res.ok && data.success) {
          state.userToken = data.token;
          state.currentUser = data.user;
          localStorage.setItem('eventspark_user_profile', JSON.stringify(data.user));
          localStorage.setItem('eventspark_user_jwt', data.token);
          localStorage.setItem('eventspark_user_profile', JSON.stringify(data.user));

          updateUserAuthUI();
          // Never keep the submitted password in the DOM after authentication.
          clearAuthCredentials();
          if (state.pendingCheckout) {
            if (userDrawerModal) userDrawerModal.classList.remove('active');
            document.body.style.overflow = 'hidden';
            restorePendingCheckoutAfterLogin();
          }
          window.soundEngine.playSuccess();
          showToast(`Welcome, ${data.user.name}!`);
        } else {
          showToast(data.error || 'Authentication error.');
        }
      } catch (err) {
        showToast('Network error during authentication.');
      }
    });
  }

  if (userLogoutBtn) {
    userLogoutBtn.addEventListener('click', () => {
      state.userToken = null;
      state.currentUser = null;
      localStorage.removeItem('eventspark_user_jwt');
      localStorage.removeItem('eventspark_user_profile');
      localStorage.removeItem('eventspark_local_passes');
      state.userPasses = [];
      state.pendingCheckout = null;
      clearAuthCredentials();
      clearCheckoutPersonalFields();
      updateUserAuthUI();
      showToast('Logged out.');
      loadUserPassesView();
    });
  }

  async function checkUserProfile() {
    if (state.userToken && !state.currentUser) {
      try {
        const cached = JSON.parse(localStorage.getItem('eventspark_user_profile') || 'null');
        if (cached && cached.name) {
          state.currentUser = cached;
          updateUserAuthUI();
        }
      } catch (_) {}
    }
    if (!state.userToken) {
      state.currentUser = null;
      state.userPasses = [];
      localStorage.removeItem('eventspark_local_passes');
      updateUserAuthUI();
      return;
    }
    try {
      const res = await apiFetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${state.userToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          state.currentUser = data.user;
          localStorage.setItem('eventspark_user_profile', JSON.stringify(data.user));
          // Always replace the ticket list, including when the server returns zero passes.
          state.userPasses = Array.isArray(data.passes) ? data.passes : [];
          localStorage.setItem('eventspark_local_passes', JSON.stringify(state.userPasses));
          updateUserAuthUI();
        }
      } else {
        state.userToken = null;
        state.currentUser = null;
        state.userPasses = [];
        localStorage.removeItem('eventspark_user_jwt');
        localStorage.removeItem('eventspark_user_profile');
        localStorage.removeItem('eventspark_local_passes');
        updateUserAuthUI();
      }
    } catch (e) {
      state.currentUser = null;
      state.userPasses = [];
      localStorage.removeItem('eventspark_local_passes');
      updateUserAuthUI();
    }
  }

  function updateUserAuthUI() {
    if (state.currentUser) {
      if (authBtnLabel) {
        authBtnLabel.textContent = (state.currentUser.name || 'ACCOUNT').toUpperCase();
        authBtnLabel.setAttribute('aria-label', `Open profile for ${state.currentUser.name || 'account'}`);
        authBtnLabel.title = 'Open profile and log out';
      }
      if (loggedInBox) {
        loggedInBox.style.display = 'block';
        const nameEl = document.getElementById('logged-user-name');
        const emailEl = document.getElementById('logged-user-email');
        if (nameEl) nameEl.textContent = state.currentUser.name || 'ACCOUNT';
        if (emailEl) emailEl.textContent = state.currentUser.email || '';
      }
      if (userAuthForm) userAuthForm.style.display = 'none';
      if (authModeTitle) authModeTitle.style.display = 'none';
      if (authLoginMode) authLoginMode.style.display = 'none';
      if (authSignupMode) authSignupMode.style.display = 'none';
      if (authNameGroup) authNameGroup.style.display = 'none';
    } else {
      if (authBtnLabel) {
        authBtnLabel.textContent = 'SIGN UP / LOG IN';
        authBtnLabel.removeAttribute('title');
      }
      if (loggedInBox) loggedInBox.style.display = 'none';
      if (userAuthForm) userAuthForm.style.display = 'block';
      if (authModeTitle) authModeTitle.style.display = '';
      if (authLoginMode) authLoginMode.style.display = '';
      if (authSignupMode) authSignupMode.style.display = '';
      setAuthMode(isRegisterMode);
    }
  }


  function openTicketDetails(pass) {
    const modal = document.getElementById('ticket-detail-modal');
    if (!modal || !pass) return;
    const eventName = pass.event_name || pass.eventName || 'EVENT';
    const holder = `${pass.first_name || ''} ${pass.last_name || ''}`.trim() || pass.attendeeName || 'Attendee';
    const qr = pass.qrDataUrl || '';
    const set = (id, value) => { const el=document.getElementById(id); if(el) el.textContent = value || '—'; };
    set('ticket-detail-title', eventName);
    set('ticket-detail-subtitle', pass.event_description || 'Your authenticated EventSpark entry ticket.');
    set('ticket-detail-date', `${pass.event_date || pass.eventDate || 'Date TBA'}${pass.event_timing || pass.eventTiming ? ' • '+(pass.event_timing || pass.eventTiming) : ''}`);
    set('ticket-detail-venue', `${pass.event_city || pass.eventCity || '—'}${(pass.event_venue || pass.eventVenue) ? ' • '+(pass.event_venue || pass.eventVenue) : ''}`);
    set('ticket-detail-category', pass.event_category || pass.eventCategory || pass.categoryLabel || '—');
    set('ticket-detail-description', pass.event_description || pass.eventDescription || '—');
    set('ticket-detail-code', pass.ticket_code || pass.ticketCode);
    set('ticket-detail-holder', holder);
    set('ticket-detail-tier', pass.tier_name || pass.tierName || 'Pass');
    set('ticket-detail-count', `${pass.ticket_count || pass.ticketCount || 1} Pass(es)`);
    set('ticket-detail-status', pass.status || 'BOOKED');
    const qrEl=document.getElementById('ticket-detail-qr');
    if(qrEl){ qrEl.src=qr; qrEl.style.display=qr ? 'block' : 'none'; }
    // My Tickets can be opened from the account drawer. Close that drawer first
    // so the ticket details modal is immediately visible instead of sitting behind it.
    const userDrawer = document.getElementById('user-drawer-modal');
    if (userDrawer) { userDrawer.classList.remove('active'); userDrawer.setAttribute('aria-hidden', 'true'); }
    modal.dataset.passJson = JSON.stringify(pass);
    modal.setAttribute('aria-hidden', 'false');
    modal.classList.add('active');
    document.body.style.overflow='hidden';
    const dialog = modal.querySelector('.ticket-detail-dialog');
    if (dialog) { dialog.scrollTop = 0; setTimeout(() => dialog.focus?.({ preventScroll: true }), 0); }
  }

  function printTicketInNewTab(pass) {
    if (!pass) return;
    const holder = `${pass.first_name || ''} ${pass.last_name || ''}`.trim() || pass.attendeeName || 'Attendee';
    const esc = value => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const qr = pass.qrDataUrl ? `<img class="qr" src="${pass.qrDataUrl}" alt="Ticket QR Code">` : '<div class="qr-placeholder">QR CODE UNAVAILABLE</div>';
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) { showToast('Please allow pop-ups to print your ticket.'); return; }
    win.document.write(`<!doctype html><html><head><title>EventSpark Ticket — ${esc(pass.ticket_code || pass.ticketCode)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>
      @page{size:A4 portrait;margin:10mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#111;font-family:Arial,sans-serif}body{width:100%;min-height:100vh}.ticket{width:100%;max-width:180mm;margin:0 auto;border:2px solid #111;border-radius:10px;padding:16mm 14mm;page-break-inside:avoid}.brand{font-size:14px;font-weight:800;letter-spacing:.16em}.verified{float:right;border:1px solid #111;padding:5px 8px;font-size:10px;font-weight:700;letter-spacing:.08em}.title{font-size:26px;font-weight:800;margin:20px 0 6px}.sub{font-size:12px;color:#555;margin-bottom:18px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:9px 24px;margin-top:15px}.row{border-bottom:1px solid #ddd;padding:7px 0}.label{font-size:9px;color:#666;letter-spacing:.12em;text-transform:uppercase}.value{font-size:12px;font-weight:700;margin-top:3px;overflow-wrap:anywhere}.qr-wrap{text-align:center;margin:18px 0}.qr{width:54mm;height:54mm;object-fit:contain}.qr-placeholder{font-size:11px;border:1px dashed #999;padding:30px}.code{font-family:monospace;font-size:15px;letter-spacing:.08em}.note{font-size:9px;color:#666;margin-top:18px}@media print{body{min-height:auto}.ticket{max-height:277mm;overflow:hidden}}</style></head><body><main class="ticket"><div class="brand">⚡ EVENTSPARK INDIA</div><span class="verified">AUTHENTICATED ENTRY TICKET</span><div class="title">${esc(pass.event_name || pass.eventName || 'EVENT')}</div><div class="sub">${esc(pass.event_description || 'Verified EventSpark entry ticket')}</div>${qr}<div class="grid"><div class="row"><div class="label">Date / Time</div><div class="value">${esc(pass.event_date || pass.eventDate || 'Date TBA')} ${esc(pass.event_timing || pass.eventTiming || '')}</div></div><div class="row"><div class="label">City / Venue</div><div class="value">${esc(pass.event_city || '')}${pass.event_venue ? ' • '+esc(pass.event_venue) : ''}</div></div><div class="row"><div class="label">Ticket Code</div><div class="value code">${esc(pass.ticket_code || pass.ticketCode)}</div></div><div class="row"><div class="label">Holder</div><div class="value">${esc(holder)}</div></div><div class="row"><div class="label">Tier</div><div class="value">${esc(pass.tier_name || pass.tierName || 'Pass')}</div></div><div class="row"><div class="label">Passes / Seats</div><div class="value">${esc(pass.ticket_count || pass.ticketCount || 1)}</div></div><div class="row"><div class="label">Status</div><div class="value">${esc(pass.status || 'BOOKED')}</div></div></div><div class="note">Present this QR code at the EventSpark entry desk. This page is formatted for a single-page print.</div></main><script>window.onload=function(){window.focus();window.print();};<\/script></body></html>`);
    win.document.close();
  }

  function loadUserPassesView() {
    const list = document.getElementById('user-passes-list');
    if (!list) return;

    // A ticket list is private account data. Never render it without a verified user.
    if (!state.userToken || !state.currentUser) {
      state.userPasses = [];
      list.innerHTML = `
      <div class="tickets-login-state" role="status" aria-live="polite">
        <div class="tickets-login-icon" aria-hidden="true">🔐</div>
        <h4>LOG IN TO VIEW YOUR TICKETS</h4>
        <p>Your booked passes are only available after you sign in.</p>
      </div>
    `;
      return;
    }

    if (state.userPasses.length === 0) {
      list.innerHTML = `
        <div class="tickets-empty-state" role="status" aria-live="polite">
          <div class="tickets-empty-icon" aria-hidden="true">🎟️</div>
          <p>No booked tickets found.</p>
        </div>
      `;
      return;
    }

    let html = '';
    state.userPasses.forEach(p => {
      html += `
        <div class="wallet-pass-card" data-ticket-json='${JSON.stringify(p).replace(/'/g, "&#39;")}'>
          <div style="flex: 1;">
            <div style="display: flex; gap: 8px; margin-bottom: 6px;">
              <span class="badge-tag ${p.status === 'CHECKED_IN' ? 'badge-lime' : ''}">${p.status || 'BOOKED'}</span>
              <span class="badge-tag">${p.tier_name || p.tierName || 'Pass'}</span>
            </div>
            <h4 class="wallet-pass-meta-title">${p.event_name || p.eventName}</h4>
            <div class="wallet-pass-code">${p.ticket_code || p.ticketCode}</div>
            <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 4px;">
              HOLDER: ${(p.first_name || p.attendeeName || 'Attendee').toUpperCase()}
            </div>
          </div>
          ${p.qrDataUrl ? `
            <div class="wallet-pass-qr">
              <img src="${p.qrDataUrl}" alt="QR">
            </div>
          ` : ''}
        </div>
      `;
    });
    list.innerHTML = html;
    list.querySelectorAll('.wallet-pass-card').forEach(card => {
      card.addEventListener('click', () => {
        try { openTicketDetails(JSON.parse(card.dataset.ticketJson.replace(/&#39;/g, "'"))); } catch (_) {}
      });
    });
  }

  const ticketDetailPrint = document.getElementById('ticket-detail-print');
  if (ticketDetailPrint) ticketDetailPrint.addEventListener('click', () => {
    const modal = document.getElementById('ticket-detail-modal');
    try { printTicketInNewTab(JSON.parse(modal.dataset.passJson || 'null')); } catch (_) {}
  });

  // 7. Host Proposal Form
  const openHostBtn = document.getElementById('open-host-modal-btn');
  const hostForm = document.getElementById('host-event-form');
  if (openHostBtn) openHostBtn.addEventListener('click', () => {
    hostModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  });

  if (hostForm) {
    hostForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('host-name').value;
      const email = document.getElementById('host-email').value;
      const eventName = document.getElementById('event-title-input').value;
      const city = document.getElementById('event-city-input').value;
      const category = document.getElementById('event-discipline').value;
      const venue = document.getElementById('event-venue-input').value;

      try {
        const res = await apiFetch('/api/host-request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, eventName, city, category, venue, description: venue })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          if (window.soundEngine) window.soundEngine.playSuccess();
          closeModal(hostModal);
          showToast('Event proposal submitted! Review completed within 24 hours.');
          hostForm.reset();
        }
      } catch (err) {
        showToast('Error submitting proposal.');
      }
    });
  }

  // Modals & Menu
  function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove('active');
    document.body.style.overflow = '';
  }

  document.querySelectorAll('.modal-close-btn, .modal-close-btn-trigger').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.closest('.modal-overlay');
      closeModal(modal);
    });
  });

  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal(overlay);
    });
  });

  const menuToggleBtn = document.getElementById('menu-toggle-btn');
  const menuCloseBtn = document.getElementById('menu-close-btn');

  if (menuToggleBtn) menuToggleBtn.addEventListener('click', () => {
    fullscreenMenu.classList.add('active');
    document.body.style.overflow = 'hidden';
  });

  if (menuCloseBtn) menuCloseBtn.addEventListener('click', () => {
    fullscreenMenu.classList.remove('active');
    document.body.style.overflow = '';
  });

  document.querySelectorAll('.menu-nav-link').forEach(link => {
    link.addEventListener('click', () => {
      fullscreenMenu.classList.remove('active');
      document.body.style.overflow = '';
    });
  });

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener('click', () => {
      const isSoundOn = window.soundEngine.toggleMute();
      soundToggleBtn.classList.toggle('active', isSoundOn);
      const textSpan = soundToggleBtn.querySelector('.sound-btn-text');
      if (textSpan) textSpan.textContent = isSoundOn ? 'SOUND ON' : 'SOUND OFF';
      showToast(isSoundOn ? 'Audio feedback enabled' : 'Audio muted');
    });
  }

  function showToast(msg) {
    clearTimeout(searchTimer);
    toastMessage.textContent = msg;
    toast.classList.add('active');
    setTimeout(() => toast.classList.remove('active'), 4000);
  }

  // Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === 'Escape') {
      closeModal(eventModal);
      closeModal(hostModal);
      closeModal(passConfirmedModal);
      closeModal(userDrawerModal);
      fullscreenMenu.classList.remove('active');
    }
  });

  // Keep the active navbar underline on the page currently being viewed.
  // This is intentionally applied on Explore Events as well; the older page script
  // did not run the shared current-page navigation logic.
  const currentPage = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
  document.querySelectorAll('.main-nav .nav-link').forEach(link => {
    const href = (link.getAttribute('href') || '').split('?')[0].split('#')[0].toLowerCase();
    link.classList.toggle('is-current', href === currentPage);
  });

  // Init
  loadEvents();
  checkUserProfile();
  const panelParams = new URLSearchParams(window.location.search);
  if (panelParams.get('auth') === 'login' || panelParams.get('profile') === '1') {
    setTimeout(() => openUserDrawer('auth'), 150);
  } else if (panelParams.get('tickets') === '1') {
    setTimeout(() => openUserDrawer('tickets'), 150);
  }
  attachCursorHoverEffects();
});
