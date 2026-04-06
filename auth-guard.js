// auth-guard.js — Shared auth state management + navbar UI update
// Include this on EVERY page after firebase-config.js

(function () {
  const auth = window.auth;
  if (!auth) return;

  // ── AUTH STATE LISTENER ──
  auth.onAuthStateChanged(user => {
    window.currentUser = user;
    updateNavbar(user);
  });

  // ── UPDATE NAVBAR ──
  async function updateNavbar(user) {
    const authArea = document.getElementById('authArea');
    if (!authArea) return;

    if (user) {
      const displayName = user.displayName || user.email.split('@')[0];

      // Check if this user is an admin
      let isAdmin = false;
      try {
        const adminDoc = await db.collection('admins').doc(user.uid).get();
        isAdmin = adminDoc.exists;
      } catch (e) { /* ignore */ }

      const adminLink = isAdmin
        ? `<a class="auth-dropdown-item" href="admin.html">⚙️ Admin Panel</a>`
        : '';

      authArea.innerHTML = `
        <div class="auth-user-menu">
          <button class="auth-user-btn" id="userMenuToggle">
            <span class="auth-avatar">${displayName.charAt(0).toUpperCase()}</span>
            <span class="auth-name">${displayName}</span>
          </button>
          <div class="auth-dropdown" id="authDropdown">
            <div class="auth-dropdown-header">
              <span class="auth-avatar-lg">${displayName.charAt(0).toUpperCase()}</span>
              <div>
                <div class="auth-dropdown-name">${displayName}</div>
                <div class="auth-dropdown-email">${user.email}</div>
              </div>
            </div>
            <div class="auth-dropdown-divider"></div>
            <a class="auth-dropdown-item" href="my-events.html">🎫 My Events</a>
            ${adminLink}
            <button class="auth-dropdown-item" onclick="logoutUser()">
              🚪 Logout
            </button>
          </div>
        </div>
      `;

      // Toggle dropdown
      const toggle = document.getElementById('userMenuToggle');
      const dropdown = document.getElementById('authDropdown');
      if (toggle && dropdown) {
        toggle.addEventListener('click', (e) => {
          e.stopPropagation();
          dropdown.classList.toggle('show');
        });
        document.addEventListener('click', () => {
          dropdown.classList.remove('show');
        });
      }
    } else {
      authArea.innerHTML = `
        <a href="auth.html" class="btn btn-primary auth-login-btn">Login</a>
      `;
    }
  }

  // ── LOGOUT ──
  window.logoutUser = function () {
    auth.signOut().then(() => {
      window.location.href = 'index.html';
    }).catch(err => {
      console.error('Logout error:', err);
    });
  };

  // ── REQUIRE AUTH (redirect to login if not signed in) ──
  window.requireAuth = function (callback) {
    const user = auth.currentUser;
    if (!user) {
      sessionStorage.setItem('authRedirect', window.location.href);
      window.location.href = 'auth.html';
      return false;
    }
    if (callback) callback(user);
    return true;
  };
})();
