/**
 * EventSpark Main Application Script
 * Orchestrates dynamic database event loading, real-time filtering, custom cursor physics,
 * floating hover previews, interactive RSVP checkout & Razorpay payment flows,
 * digital wallet pass generator, host proposal submissions, user authentication, and audio micro-interactions.
 */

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

document.addEventListener('DOMContentLoaded', () => {
  // State
  const state = {
    events: [],
    currentCategory: 'all',
    currentCity: 'all',
    searchQuery: '',
    viewMode: 'table', // 'table' or 'grid'
    activeEventId: null,
    selectedTierIndex: 0,
    ticketQuantity: 1,
    userToken: localStorage.getItem('eventspark_user_jwt'),
    currentUser: null,
    // Cached profile is only used for the non-sensitive navbar label until /me verifies the token.
    // Never trust cached passes as proof of authentication. Tickets are loaded
    // from the authenticated account only after /api/auth/me succeeds.
    userPasses: [],
    pendingCheckout: null,
    mouse: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    cursor: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    preview: { x: window.innerWidth / 2, y: window.innerHeight / 2 }
  };

  // Sound Engine Initialization
  window.soundEngine = new SoundEngine();

  // DOM Elements
  const header = document.querySelector('.site-header');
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
  const searchInput = document.getElementById('event-search-input');
  const viewTableBtn = document.getElementById('view-mode-table');
  const viewGridBtn = document.getElementById('view-mode-grid');

  // Modals
  const eventModal = document.getElementById('event-dossier-modal');
  const hostModal = document.getElementById('host-submission-modal');
  const passConfirmedModal = document.getElementById('pass-confirmed-modal');
  const userDrawerModal = document.getElementById('user-drawer-modal');
  const fullscreenMenu = document.getElementById('fullscreen-nav-menu');
  const toast = document.getElementById('toast-notification');
  const toastMessage = document.getElementById('toast-message');

  // Buttons & Controls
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

  // =========================================================================
  // 1. Custom Smooth Cursor & Floating Image Preview (Lerp Physics)
  // =========================================================================
  window.addEventListener('mousemove', (e) => {
    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;

    if (cursorDot) {
      cursorDot.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    }
  });

  const lerp = (start, end, factor) => start + (end - start) * factor;

  function renderCursorPhysics() {
    state.cursor.x = lerp(state.cursor.x, state.mouse.x, 0.2);
    state.cursor.y = lerp(state.cursor.y, state.mouse.y, 0.2);

    if (customCursor) {
      customCursor.style.transform = `translate(${state.cursor.x}px, ${state.cursor.y}px)`;
    }

    if (cursorPreview && cursorPreview.classList.contains('active')) {
      state.preview.x = lerp(state.preview.x, state.mouse.x + 30, 0.12);
      state.preview.y = lerp(state.preview.y, state.mouse.y - 110, 0.12);
      cursorPreview.style.transform = `translate(${state.preview.x}px, ${state.preview.y}px)`;
    }

    requestAnimationFrame(renderCursorPhysics);
  }
  requestAnimationFrame(renderCursorPhysics);

  function attachCursorHoverEffects() {
    const interactives = document.querySelectorAll('a, button, input, select, textarea, .event-row, .grid-event-card, .category-card, .city-hub-card, .wallet-pass-card');
    interactives.forEach(el => {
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

  // =========================================================================
  // 2. Global Live Clocks & Header Scroll
  // =========================================================================
  function updateGlobalClocks() {
    const timeOptions = { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' };
    const now = new Date();

    const lonEl = document.getElementById('clock-lon');
    const berEl = document.getElementById('clock-ber');
    const tyoEl = document.getElementById('clock-tyo');
    const nycEl = document.getElementById('clock-nyc');

    if (lonEl) lonEl.textContent = new Intl.DateTimeFormat('en-GB', { ...timeOptions, timeZone: 'Europe/London' }).format(now);
    if (berEl) berEl.textContent = new Intl.DateTimeFormat('de-DE', { ...timeOptions, timeZone: 'Europe/Berlin' }).format(now);
    if (tyoEl) tyoEl.textContent = new Intl.DateTimeFormat('ja-JP', { ...timeOptions, timeZone: 'Asia/Tokyo' }).format(now);
    if (nycEl) nycEl.textContent = new Intl.DateTimeFormat('en-US', { ...timeOptions, timeZone: 'America/New_York' }).format(now);
  }
  setInterval(updateGlobalClocks, 1000);
  updateGlobalClocks();

  window.addEventListener('scroll', () => {
    if (window.scrollY > 40) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  });

  // =========================================================================
  // 3. Dynamic Database Events Fetching
  // =========================================================================
  function renderHomepageFeaturedAndMarquee() {
    const escapeHtml = value => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    if (!Array.isArray(state.events) || !state.events.length) return;
    const featured = state.events.find(ev => ev.featured) || state.events[0];
    const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value ?? ''; };
    const setAttr = (id, attr, value) => { const el = document.getElementById(id); if (el && value) el.setAttribute(attr, value); };
    const featuredImg = document.getElementById('homepage-featured-image');
    if (featuredImg) { featuredImg.src = featured.image || featured.bannerImage || ''; featuredImg.alt = featured.title || 'Featured event'; }
    setText('homepage-featured-badge', `${featured.badge || 'FEATURED'} • ${featured.status || 'PASSES OPEN'}`);
    setText('homepage-featured-overlay-badge', featured.badge || 'FEATURED');
    setText('homepage-featured-index', featured.index || String(featured.rawId || 1).padStart(2, '0'));
    setText('homepage-featured-title', featured.title);
    setText('homepage-featured-desc', featured.description);
    setText('homepage-featured-venue', [featured.venue, featured.cityName].filter(Boolean).join(', '));
    setText('homepage-featured-date', [featured.date, featured.doors].filter(Boolean).join(' • '));
    setText('homepage-featured-guests', (featured.lineup || []).join(', '));
    setText('homepage-featured-category', featured.categoryLabel || featured.category || 'EVENT');
    const minPrice = featured.tiers && featured.tiers.length ? Math.min(...featured.tiers.map(t => Number(t.price) || 0)) : (featured.priceNum || 0);
    setText('homepage-featured-price', featured.isPaid ? `₹ ${minPrice.toLocaleString('en-IN')}` : 'FREE');
    const bookBtn = document.getElementById('homepage-featured-book-btn');
    if (bookBtn) bookBtn.onclick = () => openEventDossier(featured.id);
    const marquee = document.getElementById('homepage-event-marquee-content');
    if (marquee) {
      const items = state.events.slice(0, Math.min(state.events.length, 10)).map(ev => `<span class="marquee-item"><span>${escapeHtml(ev.title)}${ev.date ? ' // ' + escapeHtml(String(ev.date).split('—')[0].trim()) : ''}</span> <span class="marquee-star">✦</span></span>`);
      marquee.innerHTML = items.concat(items.slice(0, Math.min(4, items.length))).join('');
    }
  }

  async function fetchLiveEvents() {
    try {
      const res = await apiFetch('/api/events');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data && data.data.length > 0) {
          state.events = data.data;
          renderHomepageFeaturedAndMarquee();
          renderCategoryPills();
          populateCityFilter();
          renderEvents();
        }
      }
    } catch (err) {
      console.warn('Using local curated fallback events data:', err.message);
    }
  }

  // =========================================================================
  // 4. Render Events (Editorial Index Table & Visual Grid)
  // =========================================================================
  function filterEvents() {
    return state.events.filter(item => {
      const matchesCat = state.currentCategory === 'all' || item.category === state.currentCategory;
      const matchesCity = state.currentCity === 'all' || item.city.toLowerCase() === state.currentCity.toLowerCase();
      const query = state.searchQuery.toLowerCase().trim();
      const matchesSearch = !query ||
        item.title.toLowerCase().includes(query) ||
        (item.description && item.description.toLowerCase().includes(query)) ||
        (item.cityName && item.cityName.toLowerCase().includes(query)) ||
        (item.venue && item.venue.toLowerCase().includes(query)) ||
        (item.lineup && item.lineup.some(artist => artist.toLowerCase().includes(query)));

      return matchesCat && matchesCity && matchesSearch;
    });
  }

  function renderEvents() {
    const filtered = filterEvents();
    const exploreMoreBar = document.getElementById('homepage-explore-more-bar');

    // 1. Render Editorial Table View
    if (filtered.length === 0) {
      if (exploreMoreBar) exploreMoreBar.style.display = 'none';
      eventsTableContainer.innerHTML = `
        <div class="no-results-box">
          <div class="badge-tag badge-lime" style="margin-bottom: 1rem;">NO MATCHES FOUND</div>
          <h3>NO EVENTS FOUND FOR THIS SEARCH</h3>
          <p>Try clearing your city filter or searching for experiences like "TechFest", "Sunburn", "Standup Comedy", or "Hackathon".</p>
          <button class="btn btn-outline" id="reset-filters-btn">RESET ALL FILTERS</button>
        </div>
      `;
      eventsGridContainer.innerHTML = '';
      const resetBtn = document.getElementById('reset-filters-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', resetAllFilters);
      }
      return;
    }

    // Limit homepage display to top 10 events
    const displayedEvents = filtered.slice(0, 10);

    // Editorial Table Rows
    let tableHtml = '';
    displayedEvents.forEach(ev => {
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
              <span class="badge-tag ${ev.badge === 'HEADLINE' ? 'badge-lime' : ''}">${ev.badge}</span>
              <span>${lineupPreview}</span>
            </div>
          </div>
          <div class="event-row-venue-block">
            <span class="event-row-city">${ev.cityName}</span>
            <span class="event-row-venue">${(ev.venue || '').split(',')[0]}</span>
          </div>
          <div class="event-row-category">
            <span class="badge-tag">${ev.categoryLabel || ev.category}</span>
          </div>
          <div class="event-row-action">
            <span class="event-row-price">${ev.price}</span>
            <div class="event-row-arrow-btn">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
            </div>
          </div>
        </div>
      `;
    });
    eventsTableContainer.innerHTML = tableHtml;

    // 2. Render Visual Grid View
    let gridHtml = '';
    displayedEvents.forEach(ev => {
      gridHtml += `
        <div class="grid-event-card" data-id="${ev.id}">
          <div class="grid-card-media">
            <img src="${ev.image}" alt="${ev.title}" loading="lazy">
            <div class="grid-card-badge">
              <span class="badge-tag ${ev.badge === 'HEADLINE' ? 'badge-lime' : ''}">${ev.badge}</span>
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

    if (state.viewMode === 'grid') { document.body.classList.add('events-page-view-grid'); document.body.classList.remove('events-page-view-table'); } else { document.body.classList.add('events-page-view-table'); document.body.classList.remove('events-page-view-grid'); }

    // Show Explore More Bar if there are more than 10 events
    if (exploreMoreBar) {
      if (state.events.length > 10 || filtered.length > 10) {
        exploreMoreBar.style.display = 'block';
      } else {
        exploreMoreBar.style.display = 'none';
      }
    }

    attachEventRowListeners();
    attachCursorHoverEffects();
  }

  function attachEventRowListeners() {
    // Row Click -> Open Modal
    document.querySelectorAll('.event-row, .grid-event-card').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-id');
        openEventDossier(id);
      });
    });

    // Desktop Hover Preview for Table Rows
    const rows = document.querySelectorAll('.event-row');
    rows.forEach(row => {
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
        if (cursorPreview) {
          cursorPreview.classList.remove('active');
        }
      });
    });
  }

  function resetAllFilters() {
    state.currentCategory = 'all';
    state.currentCity = 'all';
    state.searchQuery = '';
    searchInput.value = '';
    citySelect.value = 'all';

    document.querySelectorAll('.category-pill-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-cat') === 'all');
    });

    renderEvents();
    showToast('Filters reset to default view.');
  }

  // =========================================================================
  // 5. Category Pills & City Filter
  // =========================================================================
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

  function populateCityFilter() {
    const citySet = new Set(['all']);
    state.events.forEach(e => {
      if (e.city) citySet.add(e.city.toLowerCase());
    });

    let opts = `<option value="all">ALL CITIES</option>`;
    citySet.forEach(c => {
      if (c === 'all') return;
      opts += `<option value="${c}">${c.toUpperCase()}</option>`;
    });
    citySelect.innerHTML = opts;

    citySelect.addEventListener('change', (e) => {
      state.currentCity = e.target.value;
      renderEvents();
    });
  }

  // Search Input Debounce
  let searchTimer;
  searchInput.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.searchQuery = e.target.value;
      renderEvents();
    }, 150);
  });

  // View Mode Switcher
  viewTableBtn.addEventListener('click', () => {
    state.viewMode = 'table';
    viewTableBtn.classList.add('active');
    viewGridBtn.classList.remove('active');
    eventsTableContainer.style.display = 'flex';
    eventsGridContainer.style.display = 'none';
    document.body.classList.remove('events-page-view-grid');
    document.body.classList.add('events-page-view-table');
  });

  viewGridBtn.addEventListener('click', () => {
    state.viewMode = 'grid';
    viewGridBtn.classList.add('active');
    viewTableBtn.classList.remove('active');
    eventsTableContainer.style.display = 'none';
    eventsGridContainer.style.display = 'grid';
    document.body.classList.remove('events-page-view-table');
    document.body.classList.add('events-page-view-grid');
  });

  // Category Cards in Gallery section
  document.querySelectorAll('.category-card').forEach(card => {
    card.addEventListener('click', () => {
      const cat = card.getAttribute('data-cat');
      state.currentCategory = cat;
      document.querySelectorAll('.category-pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-cat') === cat);
      });
      renderEvents();
      document.getElementById('event-index').scrollIntoView({ behavior: 'smooth' });
    });
  });

  // City Hub Cards in Cities section
  document.querySelectorAll('.city-hub-card').forEach(card => {
    card.addEventListener('click', () => {
      const cityId = card.getAttribute('data-city');
      state.currentCity = cityId;
      citySelect.value = cityId;
      renderEvents();
      document.getElementById('event-index').scrollIntoView({ behavior: 'smooth' });
    });
  });

  // =========================================================================
  // 6. Event Dossier & Interactive RSVP / Checkout Flow
  // =========================================================================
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

    const modalBannerImg = document.getElementById('dossier-banner-img');
    const modalBadge = document.getElementById('dossier-badge');
    const modalIndex = document.getElementById('dossier-index');
    const modalTitle = document.getElementById('dossier-title');
    const modalDate = document.getElementById('dossier-date');
    const modalVenue = document.getElementById('dossier-venue');
    const modalDesc = document.getElementById('dossier-desc');
    const modalLineup = document.getElementById('dossier-lineup');
    const modalTags = document.getElementById('dossier-tags');
    const tierSelector = document.getElementById('ticket-tiers-container');
    const qtyVal = document.getElementById('ticket-qty-val');

    modalBannerImg.src = event.bannerImage || event.image;
    modalBadge.textContent = event.badge;
    modalIndex.textContent = `INDEX // ${event.index}`;
    modalTitle.textContent = event.title;
    modalDate.textContent = `${event.date} • DOORS: ${event.doors}`;
    modalVenue.textContent = event.venue;
    modalDesc.textContent = event.description;
    qtyVal.textContent = '1';

    // Auto-fill logged in user info if available
    clearCheckoutPersonalFields();
    if (state.pendingCheckout && state.pendingCheckout.eventId === event.id && state.currentUser) fillCheckoutFromUser();

    // Lineup Chips
    let lineupHtml = '';
    (event.lineup || []).forEach(artist => {
      lineupHtml += `<div class="dossier-lineup-chip">${artist}</div>`;
    });
    modalLineup.innerHTML = lineupHtml || '<div class="dossier-lineup-chip">Curated Ensemble</div>';

    // Tags
    let tagsHtml = '';
    (event.tags || []).forEach(tag => {
      tagsHtml += `<span class="badge-tag">${tag}</span>`;
    });
    modalTags.innerHTML = tagsHtml;

    // Render Tiers
    let tiersHtml = '';
    const tiers = event.tiers && event.tiers.length ? event.tiers : [{ name: 'General Admission', price: event.priceNum || 0, desc: 'Full event entry pass.' }];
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
    tierSelector.innerHTML = tiersHtml;

    // Attach Tier Selection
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

  // Quantity Counter Actions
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

  // Checkout Booking Form Submission (Razorpay / Instant Verification)
  const bookingForm = document.getElementById('checkout-booking-form');
  if (bookingForm) {
    bookingForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const event = state.events.find(e => e.id === state.activeEventId);
      if (!event) return;

      // Ticket purchases require a verified logged-in EventSpark account.
      // Guests must log in before checkout. Keep the complete in-progress
      // checkout only in memory so we can return them to this exact ticket
      // screen after authentication without persisting personal details.
      if (!state.userToken || !state.currentUser) {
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
        // Keep the ticket modal in place behind the auth drawer. After login,
        // restorePendingCheckoutAfterLogin() re-opens/focuses this exact view.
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
        // Step 1: Create Order on Backend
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

        // Step 2: Handle Razorpay Gateway or Instant Fallback Verification
        if (orderData.razorpayKeyId && typeof Razorpay !== 'undefined' && !orderData.isFree) {
          const options = {
            key: orderData.razorpayKeyId,
            amount: orderData.amount,
            currency: 'INR',
            name: 'EventSpark',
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
                submitBtn.innerHTML = `<span>PROCEED TO RSVP / SECURE CHECKOUT</span>`;
              }
            }
          };
          const rzp = new Razorpay(options);
          rzp.open();
        } else {
          // Instant verification for free / mock orders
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
        submitBtn.innerHTML = `<span>PROCEED TO RSVP / SECURE CHECKOUT</span>`;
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
        // The server is the source of truth for tickets; do not persist ticket PII in browser storage.
        state.userPasses.unshift(data.pass);

        // Close dossier modal
        closeModal(eventModal);

        // Display Confirmed Pass Modal
        renderConfirmedPassModal(data.pass);

        if (window.soundEngine) window.soundEngine.playSuccess();
        showToast(`Pass confirmed! Ticket #${data.pass.ticketCode} added to Digital Wallet.`);
      } else {
        throw new Error(data.error || 'Verification could not be completed.');
      }
    } catch (err) {
      showToast(err.message || 'Error confirming ticket.');
    } finally {
      const submitBtn = document.getElementById('proceed-checkout-btn');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>PROCEED TO RSVP / SECURE CHECKOUT</span>`;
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

  // Print Pass Action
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

  // =========================================================================
  // 7. User Authentication & Digital Wallet Passes Drawer
  // =========================================================================
  if (openAuthBtn) openAuthBtn.addEventListener('click', () => openUserDrawer('auth'));
  if (openTicketsBtn) openTicketsBtn.addEventListener('click', () => openUserDrawer('tickets'));
  if (footerMyPassesLink) footerMyPassesLink.addEventListener('click', (e) => {
    e.preventDefault();
    openUserDrawer('tickets');
  });

  function openUserDrawer(view = 'tickets') {
    userDrawerModal.classList.add('active');
    document.body.style.overflow = 'hidden';

    // Never let a previously opened checkout/digital-pass modal remain visible
    // when the user opens account or ticket controls.
    if (passConfirmedModal) passConfirmedModal.classList.remove('active');

    if (view === 'auth') {
      // SIGN UP / LOG IN always opens the authentication pane only.
      if (paneAuth && paneMyPasses) { paneAuth.style.display = 'block'; paneMyPasses.style.display = 'none'; }
      if (!state.currentUser) clearAuthCredentials();
      updateUserAuthUI();
    } else {
      // MY TICKETS always opens the ticket pane. If logged out, the pane itself
      // explains that authentication is required instead of redirecting to auth.
      if (paneMyPasses && paneAuth) { paneMyPasses.style.display = 'block'; paneAuth.style.display = 'none'; }
      loadUserPassesView();
    }
  }

  // User drawer has two independent entry points: My Tickets and Authentication.
  // There are intentionally no Account/Digital Pass tabs inside the drawer.
  const paneMyPasses = document.getElementById('pane-my-passes');
  const paneAuth = document.getElementById('pane-auth');

  // Login / Sign Up mode selector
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

  // Password visibility toggles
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

  // User Auth Form Submit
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
        const res = await apiFetch(endpoint, {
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
        showToast(window.location.protocol === 'file:' ? 'Please start EventSpark with npm start and open http://localhost:4000.' : 'Cannot reach the EventSpark server. Make sure npm start is running.');
      }
    });
  }

  if (userLogoutBtn) {
    userLogoutBtn.addEventListener('click', () => {
      state.userToken = null;
      state.currentUser = null;
      localStorage.removeItem('eventspark_user_jwt');
      localStorage.removeItem('eventspark_user_profile');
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
          updateUserAuthUI();
        }
      } else {
        state.userToken = null;
        state.currentUser = null;
        state.userPasses = [];
        localStorage.removeItem('eventspark_user_jwt');
        localStorage.removeItem('eventspark_user_profile');
          updateUserAuthUI();
      }
    } catch (e) {
      // If authentication cannot be verified, do not expose locally cached tickets.
      state.currentUser = null;
      state.userPasses = [];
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


  function findEventForPass(pass) {
    if (!pass) return null;
    const rawName = String(pass.event_name || pass.eventName || '').trim();
    if (!rawName || !Array.isArray(state.events)) return null;
    const normalize = value => String(value || '').toLowerCase().replace(/[—–-]\s*[^—–-]+$/,'').replace(/\s+/g,' ').trim();
    return state.events.find(e => String(e.title || '').trim().toLowerCase() === rawName.toLowerCase())
      || state.events.find(e => normalize(e.title) === normalize(rawName))
      || state.events.find(e => rawName.toLowerCase().includes(String(e.title || '').trim().toLowerCase()) || String(e.title || '').trim().toLowerCase().includes(rawName.toLowerCase()))
      || null;
  }

  function openTicketDetails(pass) {
    const modal = document.getElementById('ticket-detail-modal');
    if (!modal || !pass) return;
    const event = findEventForPass(pass);
    const eventName = pass.event_name || pass.eventName || event?.title || 'EVENT';
    const holder = `${pass.first_name || ''} ${pass.last_name || ''}`.trim() || pass.attendeeName || 'Attendee';
    const qr = pass.qrDataUrl || '';
    const eventDate = pass.event_date || pass.eventDate || event?.event_date || event?.date || '';
    const eventTiming = pass.event_timing || pass.eventTiming || event?.timing || '';
    const eventCity = pass.event_city || pass.eventCity || event?.city || '';
    const eventVenue = pass.event_venue || pass.eventVenue || event?.venue || '';
    const eventCategory = pass.event_category || pass.eventCategory || pass.categoryLabel || event?.category || '';
    const eventDescription = pass.event_description || pass.eventDescription || event?.description || event?.details || '';
    const set = (id, value) => { const el=document.getElementById(id); if(el) el.textContent = value || '—'; };
    set('ticket-detail-title', eventName);
    set('ticket-detail-subtitle', eventDescription || 'Your authenticated EventSpark entry ticket.');
    set('ticket-detail-date', eventDate ? `${eventDate}${eventTiming ? ' • ' + eventTiming : ''}` : (eventTiming || 'Date TBA'));
    set('ticket-detail-venue', `${eventCity || '—'}${eventVenue ? ' • ' + eventVenue : ''}`);
    set('ticket-detail-category', eventCategory);
    set('ticket-detail-description', eventDescription);
    set('ticket-detail-code', pass.ticket_code || pass.ticketCode);
    set('ticket-detail-holder', holder);
    set('ticket-detail-tier', pass.tier_name || pass.tierName || 'Pass');
    set('ticket-detail-count', `${pass.ticket_count || pass.ticketCount || 1} Pass(es)`);
    set('ticket-detail-status', pass.status || 'BOOKED');
    const qrEl=document.getElementById('ticket-detail-qr');
    if(qrEl){ qrEl.src=qr; qrEl.style.display=qr ? 'block' : 'none'; }
    const userDrawer = document.getElementById('user-drawer-modal');
    if (userDrawer) { userDrawer.classList.remove('active'); userDrawer.setAttribute('aria-hidden', 'true'); }
    modal.dataset.passJson = JSON.stringify({ ...pass, event_date:eventDate, event_timing:eventTiming, event_city:eventCity, event_venue:eventVenue, event_category:eventCategory, event_description:eventDescription });
    modal.setAttribute('aria-hidden', 'false');
    modal.classList.add('active');
    document.body.style.overflow='hidden';
    const dialog = modal.querySelector('.ticket-detail-dialog');
    if (dialog) { dialog.scrollTop = 0; setTimeout(() => dialog.focus?.({ preventScroll: true }), 0); }
  }

  function printTicketInNewTab(pass) {
    if (!pass) return;
    const event = findEventForPass(pass);
    const holder = `${pass.first_name || ''} ${pass.last_name || ''}`.trim() || pass.attendeeName || 'Attendee';
    const esc = value => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const eventName = pass.event_name || pass.eventName || event?.title || 'EVENT';
    const eventDate = pass.event_date || pass.eventDate || event?.event_date || event?.date || 'Date TBA';
    const eventTiming = pass.event_timing || pass.eventTiming || event?.timing || '';
    const eventCity = pass.event_city || pass.eventCity || event?.city || '';
    const eventVenue = pass.event_venue || pass.eventVenue || event?.venue || '';
    const eventCategory = pass.event_category || pass.eventCategory || pass.categoryLabel || event?.category || '';
    const eventDescription = pass.event_description || pass.eventDescription || event?.description || event?.details || 'Verified EventSpark entry ticket.';
    const qr = pass.qrDataUrl ? `<img class="qr" src="${esc(pass.qrDataUrl)}" alt="Ticket QR Code">` : '<div class="qr-placeholder">QR CODE UNAVAILABLE</div>';
    const win = window.open('', '_blank');
    if (!win) { showToast('Please allow pop-ups to print your ticket.'); return; }
    try { win.opener = null; } catch (_) {}
    win.document.write(`<!doctype html><html><head><title>EventSpark Ticket — ${esc(pass.ticket_code || pass.ticketCode)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>
      @page{size:A4 portrait;margin:8mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif}body{width:100%}.ticket{width:100%;max-width:190mm;height:279mm;margin:0 auto;border:1.5px solid #111;border-radius:8px;padding:9mm;display:flex;flex-direction:column;overflow:hidden}.brand-row{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ddd;padding-bottom:6px}.brand{font-size:13px;font-weight:800;letter-spacing:.14em}.verified{border:1px solid #111;padding:4px 7px;font-size:8px;font-weight:700;letter-spacing:.08em}.title{font-size:24px;line-height:1.08;font-weight:800;margin:10px 0 4px}.sub{font-size:10px;line-height:1.4;color:#555;margin:0 0 8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.main{display:grid;grid-template-columns:1fr 58mm;gap:8mm;align-items:start}.info{display:grid;grid-template-columns:1fr 1fr;gap:0 10mm}.row{border-bottom:1px solid #ddd;padding:6px 0;min-width:0}.row.full{grid-column:1/-1}.label{font-size:8px;color:#666;letter-spacing:.11em;text-transform:uppercase}.value{font-size:10px;font-weight:700;margin-top:3px;line-height:1.3;overflow-wrap:anywhere}.description{font-weight:400;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}.qr-wrap{text-align:center}.qr{width:48mm;height:48mm;object-fit:contain}.qr-placeholder{width:48mm;height:48mm;border:1px dashed #999;display:flex;align-items:center;justify-content:center;font-size:9px;color:#666;margin:auto}.ticket-code{font-family:monospace;font-size:13px;letter-spacing:.06em}.footer{margin-top:auto;border-top:1px solid #ddd;padding-top:6px;font-size:8px;color:#666;line-height:1.35}.print-btn{margin-top:7px;border:1px solid #111;background:#111;color:#fff;padding:7px 12px;font-weight:700;cursor:pointer}@media print{.print-btn{display:none}.ticket{height:279mm;max-height:279mm;border:1.5px solid #111}}
    </style></head><body><main class="ticket"><div class="brand-row"><div class="brand">⚡ EVENTSPARK INDIA</div><div class="verified">AUTHENTICATED ENTRY TICKET</div></div><div class="title">${esc(eventName)}</div><div class="sub">${esc(eventDescription)}</div><div class="main"><section class="info"><div class="row"><div class="label">Date</div><div class="value">${esc(eventDate)}</div></div><div class="row"><div class="label">Time</div><div class="value">${esc(eventTiming || 'Time TBA')}</div></div><div class="row"><div class="label">City</div><div class="value">${esc(eventCity || '—')}</div></div><div class="row"><div class="label">Venue</div><div class="value">${esc(eventVenue || 'Venue TBA')}</div></div><div class="row"><div class="label">Category</div><div class="value">${esc(eventCategory || '—')}</div></div><div class="row"><div class="label">Ticket Code</div><div class="value ticket-code">${esc(pass.ticket_code || pass.ticketCode)}</div></div><div class="row"><div class="label">Holder</div><div class="value">${esc(holder)}</div></div><div class="row"><div class="label">Tier</div><div class="value">${esc(pass.tier_name || pass.tierName || 'Pass')}</div></div><div class="row"><div class="label">Passes</div><div class="value">${esc(pass.ticket_count || pass.ticketCount || 1)}</div></div><div class="row"><div class="label">Status</div><div class="value">${esc(pass.status || 'BOOKED')}</div></div><div class="row full"><div class="label">Event Description</div><div class="value description">${esc(eventDescription)}</div></div></section><div class="qr-wrap">${qr}</div></div><div class="footer">Present this QR code at the EventSpark entry desk. This ticket is formatted to fit on one A4 page.<br><button class="print-btn" type="button" onclick="window.print()">PRINT TICKET</button></div></main></body></html>`);
    win.document.close();
    win.focus();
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

  // =========================================================================
  // 8. Host Submission Modal Form & Secret Dispatch Newsletter
  // =========================================================================
  const openHostBtn = document.getElementById('open-host-modal-btn');
  const openHostBtn2 = document.getElementById('open-host-modal-btn-2');
  const hostForm = document.getElementById('host-event-form');

  if (openHostBtn) openHostBtn.addEventListener('click', () => openHostModal());
  if (openHostBtn2) openHostBtn2.addEventListener('click', () => openHostModal());

  function openHostModal() {
    hostModal.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (window.soundEngine) window.soundEngine.playClick();
  }

  if (hostForm) {
    hostForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = id => (document.getElementById(id)?.value || '').trim();
      const customFields = {
        endTime: val('host-event-end-time'), capacity: val('host-capacity'), format: val('host-format'),
        ticketName: val('host-ticket-name'), ticketQuantity: val('host-ticket-quantity'), salesEnd: val('host-sales-end'),
        ticketTiers: val('host-ticket-tiers'), website: val('host-website'), social: val('host-social'), map: val('host-map'),
        refundPolicy: val('host-refund'), accessibility: val('host-accessibility'), terms: val('host-terms'),
        schedule: val('host-schedule'), bannerImage: val('host-banner-url'), imageUrl: val('host-image-url')
      };
      try {
        const res = await apiFetch('/api/host-request', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: val('host-name'), organisation: val('host-organisation'), email: val('host-email'), phone: val('host-phone'),
            eventName: val('event-title-input'), city: val('event-city-input'), category: val('event-discipline'),
            venue: val('event-venue-input'), description: val('host-description'), details: val('host-details'),
            eventDate: val('host-event-date'), timing: val('host-event-timing'), specialGuests: val('host-special-guests'),
            ageLimit: val('host-age-limit'), isPaid: Number(val('host-price') || 0) > 0, price: val('host-price'),
            imageData: val('host-image-url'), customFields
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          if (window.soundEngine) window.soundEngine.playSuccess();
          closeModal(hostModal); showToast('Event submitted for verification. It will not go live until approved.'); hostForm.reset();
        } else showToast(data.error || 'Submission error.');
      } catch (err) { showToast('Network error submitting proposal.'); }
    });
  }

  // Secret Dispatch Newsletter Form
  const newsletterForm = document.getElementById('secret-dispatch-form');
  const newsletterFeedback = document.getElementById('newsletter-feedback');

  if (newsletterForm) {
    newsletterForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const emailInput = document.getElementById('newsletter-email');
      const email = emailInput.value.trim();

      if (email) {
        try {
          const res = await apiFetch('/api/newsletter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
          });
          const data = await res.json();

          const secretCode = (data && data.vipCode) || `ESP-VIP-${Math.floor(1000 + Math.random() * 9000)}-LIME`;
          newsletterFeedback.innerHTML = `✓ VIP ACCESS GRANTED. YOUR ENTRY KEY IS: <strong>${secretCode}</strong> (SENT TO ${email.toUpperCase()})`;
          newsletterFeedback.classList.add('active');

          if (window.soundEngine) window.soundEngine.playSuccess();
          emailInput.value = '';
          showToast(`VIP Key unlocked: ${secretCode}`);
        } catch (err) {
          showToast('Network error registering for dispatch.');
        }
      }
    });
  }

  // =========================================================================
  // 9. Audio Controls & General Modals
  // =========================================================================
  if (soundToggleBtn) {
    soundToggleBtn.addEventListener('click', () => {
      const isSoundOn = window.soundEngine.toggleMute();
      soundToggleBtn.classList.toggle('active', isSoundOn);
      const textSpan = soundToggleBtn.querySelector('.sound-btn-text');
      if (textSpan) {
        textSpan.textContent = isSoundOn ? 'SOUND ON' : 'SOUND OFF';
      }
      showToast(isSoundOn ? 'Audio feedback enabled' : 'Audio muted');
    });
  }

  const featuredAudioBtn = document.getElementById('featured-audio-play-btn');
  let isPlayingSnippet = false;
  if (featuredAudioBtn) {
    featuredAudioBtn.addEventListener('click', () => {
      if (!window.soundEngine.ctx) window.soundEngine.init();
      if (window.soundEngine.isMuted) window.soundEngine.toggleMute();
      isPlayingSnippet = !isPlayingSnippet;
      if (isPlayingSnippet) {
        window.soundEngine.playSubBass();
        featuredAudioBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
        showToast('Playing ambient Kraftwerk acoustic snippet...');
      } else {
        featuredAudioBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
      }
    });
  }

  // Modal Closing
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
      if (e.target === overlay) {
        closeModal(overlay);
      }
    });
  });

  // Fullscreen Navigation Menu
  const menuToggleBtn = document.getElementById('menu-toggle-btn');
  const menuCloseBtn = document.getElementById('menu-close-btn');

  if (menuToggleBtn) {
    menuToggleBtn.addEventListener('click', () => {
      fullscreenMenu.classList.add('active');
      menuToggleBtn.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      if (window.soundEngine) window.soundEngine.playClick();
    });
  }

  if (menuCloseBtn) {
    menuCloseBtn.addEventListener('click', () => {
      fullscreenMenu.classList.remove('active');
      if (menuToggleBtn) menuToggleBtn.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    });
  }

  document.querySelectorAll('.menu-nav-link').forEach(link => {
    link.addEventListener('click', () => {
      fullscreenMenu.classList.remove('active');
      if (menuToggleBtn) menuToggleBtn.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    });
  });

  // Back To Top
  const backToTopBtn = document.getElementById('back-to-top-btn');
  if (backToTopBtn) {
    backToTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // Toast Notification System
  let toastTimer;
  function showToast(msg) {
    clearTimeout(toastTimer);
    toastMessage.textContent = msg;
    toast.classList.add('active');
    toastTimer = setTimeout(() => {
      toast.classList.remove('active');
    }, 4000);
  }

  // Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
      document.getElementById('event-index').scrollIntoView({ behavior: 'smooth' });
    } else if (e.key.toLowerCase() === 'm' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      if (soundToggleBtn) soundToggleBtn.click();
    } else if (e.key === 'Escape') {
      closeModal(eventModal);
      closeModal(hostModal);
      closeModal(passConfirmedModal);
      closeModal(userDrawerModal);
      fullscreenMenu.classList.remove('active');
      document.body.style.overflow = '';
    }
  });

  // Keep the live underline on the page currently being viewed.
  const currentPage = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
  document.querySelectorAll('.main-nav .nav-link').forEach(link => {
    const href = (link.getAttribute('href') || '').split('?')[0].split('#')[0];
    if (href && href.toLowerCase() === currentPage) link.classList.add('is-current');
  });

  // Initialization
  renderCategoryPills();
  populateCityFilter();
  renderEvents();
  fetchLiveEvents();
  checkUserProfile();
  const panelParams = new URLSearchParams(window.location.search);
  if (panelParams.get('auth') === 'login' || panelParams.get('profile') === '1') {
    setTimeout(() => openUserDrawer('auth'), 150);
  } else if (panelParams.get('tickets') === '1') {
    setTimeout(() => openUserDrawer('tickets'), 150);
  }
  attachCursorHoverEffects();
});
