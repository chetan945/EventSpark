// events.js — Filter, Search and Render logic for events.html

let currentCat   = 'all';
let currentPrice = 'all';
let currentSort  = 'default';
let currentSearch = '';
let currentView  = 'grid';

function initEventPage() {
  // Read URL params
  const params = new URLSearchParams(window.location.search);
  const urlCat = params.get('cat');
  if (urlCat) {
    currentCat = urlCat;
    document.querySelectorAll('#catFilters .filter-opt').forEach(el => {
      el.classList.toggle('active', el.dataset.value === urlCat);
    });
  }

  // Count badges
  updateCounts();

  // Wire up filter clicks
  wireFilterGroup('catFilters',   val => { currentCat   = val; renderEvents(); });
  wireFilterGroup('priceFilters', val => { currentPrice = val; renderEvents(); });
  wireFilterGroup('sortFilters',  val => { currentSort  = val; renderEvents(); });

  // Search input enter key
  const input = document.getElementById('searchInput');
  if (input) {
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') applySearch();
    });
  }

  renderEvents();
}

function wireFilterGroup(groupId, callback) {
  const group = document.getElementById(groupId);
  if (!group) return;
  group.querySelectorAll('.filter-opt').forEach(opt => {
    opt.addEventListener('click', () => {
      group.querySelectorAll('.filter-opt').forEach(o => o.classList.remove('active'));
      opt.classList.add('active');
      callback(opt.dataset.value);
    });
  });
}

function updateCounts() {
  const EVENTS = window.EVENTS || [];
  const cats = ['all', 'college', 'corporate', 'concert', 'general'];
  cats.forEach(cat => {
    const el = document.getElementById(`cnt-${cat}`);
    if (!el) return;
    const count = cat === 'all' ? EVENTS.length : EVENTS.filter(e => e.category === cat).length;
    el.textContent = count;
  });
}

function applySearch() {
  const input = document.getElementById('searchInput');
  currentSearch = input ? input.value.trim().toLowerCase() : '';
  renderEvents();
}

function clearFilters() {
  currentCat    = 'all';
  currentPrice  = 'all';
  currentSort   = 'default';
  currentSearch = '';

  const input = document.getElementById('searchInput');
  if (input) input.value = '';

  ['catFilters', 'priceFilters', 'sortFilters'].forEach(groupId => {
    const group = document.getElementById(groupId);
    if (!group) return;
    group.querySelectorAll('.filter-opt').forEach((opt, i) => {
      opt.classList.toggle('active', i === 0);
    });
  });

  renderEvents();
}

function setView(view) {
  currentView = view;
  const container = document.getElementById('eventsContainer');
  if (!container) return;

  if (view === 'list') {
    container.classList.add('list-view');
    document.getElementById('gridViewBtn')?.classList.remove('active');
    document.getElementById('listViewBtn')?.classList.add('active');
  } else {
    container.classList.remove('list-view');
    document.getElementById('gridViewBtn')?.classList.add('active');
    document.getElementById('listViewBtn')?.classList.remove('active');
  }
}

function renderEvents() {
  const EVENTS = window.EVENTS || [];
  let filtered = [...EVENTS];

  // Category filter
  if (currentCat !== 'all') {
    filtered = filtered.filter(e => e.category === currentCat);
  }

  // Price filter
  if (currentPrice === 'free') {
    filtered = filtered.filter(e => e.price === 'Free');
  } else if (currentPrice === 'paid') {
    filtered = filtered.filter(e => e.price !== 'Free');
  }

  // Search filter
  if (currentSearch) {
    filtered = filtered.filter(e =>
      e.title.toLowerCase().includes(currentSearch) ||
      e.desc.toLowerCase().includes(currentSearch) ||
      e.location.toLowerCase().includes(currentSearch) ||
      e.category.toLowerCase().includes(currentSearch)
    );
  }

  // Sort
  if (currentSort === 'name') {
    filtered.sort((a, b) => a.title.localeCompare(b.title));
  } else if (currentSort === 'price-low') {
    filtered.sort((a, b) => {
      const pa = a.price === 'Free' ? 0 : parseInt(a.price.replace(/[^\d]/g, '')) || 9999;
      const pb = b.price === 'Free' ? 0 : parseInt(b.price.replace(/[^\d]/g, '')) || 9999;
      return pa - pb;
    });
  }

  // Render
  const container = document.getElementById('eventsContainer');
  const noResults = document.getElementById('noResults');
  const resultsCount = document.getElementById('resultsCount');

  if (!container) return;

  if (filtered.length === 0) {
    container.innerHTML = '';
    if (noResults) noResults.style.display = 'block';
    if (resultsCount) resultsCount.textContent = '0 events found';
    return;
  }

  if (noResults) noResults.style.display = 'none';
  if (resultsCount) {
    resultsCount.textContent = `Showing ${filtered.length} event${filtered.length !== 1 ? 's' : ''}`;
  }

  const renderCard = window.renderEventCard;
  if (!renderCard) return;

  container.innerHTML = filtered.map(renderCard).join('');

  // Stagger animation
  container.querySelectorAll('.event-card').forEach((el, i) => {
    el.style.animationDelay = `${i * 0.07}s`;
  });

  // Update counts
  updateCounts();
}

// ── INIT ──
// Wait for Firestore events to load, then init
window.addEventListener('eventsLoaded', () => {
  initEventPage();
});

// Also try DOMContentLoaded as fallback
document.addEventListener('DOMContentLoaded', () => {
  // If events already loaded (e.g. from seed), init immediately
  if (window.EVENTS && window.EVENTS.length > 0) {
    initEventPage();
  }
});
