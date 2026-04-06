// auth.js — Authentication logic for login, signup, password reset

// ── TAB SWITCHING ──
function switchAuthTab(tab) {
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.auth-form-panel').forEach(p => p.classList.remove('active'));

  document.getElementById(`tab${capitalize(tab)}`).classList.add('active');
  document.getElementById(`panel${capitalize(tab)}`).classList.add('active');

  // Update heading
  const heading = document.getElementById('authHeading');
  const subheading = document.getElementById('authSubheading');
  if (tab === 'login') {
    heading.textContent = 'Welcome Back';
    subheading.textContent = 'Sign in to manage your events';
  } else {
    heading.textContent = 'Create Account';
    subheading.textContent = 'Join EventSpark to discover amazing events';
  }

  clearAuthMessage();
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── MESSAGE DISPLAY ──
function showAuthMessage(type, msg) {
  const el = document.getElementById('authMessage');
  if (!el) return;
  el.className = `auth-message ${type}`;
  el.textContent = msg;
}

function clearAuthMessage() {
  const el = document.getElementById('authMessage');
  if (el) {
    el.className = 'auth-message';
    el.textContent = '';
  }
}

// ── PASSWORD VISIBILITY TOGGLE ──
function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = '🙈';
  } else {
    input.type = 'password';
    btn.textContent = '👁️';
  }
}

// ── VALIDATION ──
function setAuthError(fieldId, msg) {
  const el = document.getElementById(fieldId);
  if (el) el.textContent = msg;
}

function clearFieldErrors(ids) {
  ids.forEach(id => setAuthError(id, ''));
}

function markFieldError(inputId, errId, msg) {
  const input = document.getElementById(inputId);
  if (input) input.classList.add('error');
  setAuthError(errId, msg);
}

function markFieldOk(inputId) {
  const input = document.getElementById(inputId);
  if (input) input.classList.remove('error');
}

// ── LOGIN ──
async function handleLogin(e) {
  e.preventDefault();
  clearAuthMessage();
  clearFieldErrors(['err-loginEmail', 'err-loginPassword']);

  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  let valid = true;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    markFieldError('loginEmail', 'err-loginEmail', '⚠️ Enter a valid email');
    valid = false;
  } else {
    markFieldOk('loginEmail');
  }

  if (!password || password.length < 6) {
    markFieldError('loginPassword', 'err-loginPassword', '⚠️ Password must be at least 6 characters');
    valid = false;
  } else {
    markFieldOk('loginPassword');
  }

  if (!valid) return;

  const btn = document.getElementById('loginBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="auth-spinner"></span> Signing in...';

  try {
    await auth.signInWithEmailAndPassword(email, password);
    showAuthMessage('success', '✅ Login successful! Redirecting...');
    setTimeout(() => {
      const redirect = sessionStorage.getItem('authRedirect');
      sessionStorage.removeItem('authRedirect');
      window.location.href = redirect || 'index.html';
    }, 800);
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = 'Sign In →';
    const friendlyMsg = getAuthErrorMessage(err.code);
    showAuthMessage('error', friendlyMsg);
  }
}

// ── SIGNUP ──
async function handleSignup(e) {
  e.preventDefault();
  clearAuthMessage();
  clearFieldErrors(['err-signupName', 'err-signupEmail', 'err-signupPassword', 'err-signupConfirm']);

  const name = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  const confirm = document.getElementById('signupConfirm').value;

  let valid = true;

  if (!name || name.length < 2) {
    markFieldError('signupName', 'err-signupName', '⚠️ Enter your full name');
    valid = false;
  } else {
    markFieldOk('signupName');
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    markFieldError('signupEmail', 'err-signupEmail', '⚠️ Enter a valid email');
    valid = false;
  } else {
    markFieldOk('signupEmail');
  }

  if (!password || password.length < 6) {
    markFieldError('signupPassword', 'err-signupPassword', '⚠️ Password must be at least 6 characters');
    valid = false;
  } else {
    markFieldOk('signupPassword');
  }

  if (password !== confirm) {
    markFieldError('signupConfirm', 'err-signupConfirm', '⚠️ Passwords do not match');
    valid = false;
  } else {
    markFieldOk('signupConfirm');
  }

  if (!valid) return;

  const btn = document.getElementById('signupBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="auth-spinner"></span> Creating account...';

  try {
    const cred = await auth.createUserWithEmailAndPassword(email, password);
    // Set display name
    await cred.user.updateProfile({ displayName: name });

    // Save user info to Firestore
    await db.collection('users').doc(cred.user.uid).set({
      name: name,
      email: email,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    showAuthMessage('success', '🎉 Account created! Redirecting...');
    setTimeout(() => {
      const redirect = sessionStorage.getItem('authRedirect');
      sessionStorage.removeItem('authRedirect');
      window.location.href = redirect || 'index.html';
    }, 800);
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = 'Create Account 🚀';
    const friendlyMsg = getAuthErrorMessage(err.code);
    showAuthMessage('error', friendlyMsg);
  }
}

// ── FORGOT PASSWORD ──
async function handleForgotPassword(e) {
  e.preventDefault();
  clearAuthMessage();

  const email = document.getElementById('loginEmail').value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showAuthMessage('error', '⚠️ Please enter your email address in the Email field first, then click Forgot Password.');
    return;
  }

  try {
    await auth.sendPasswordResetEmail(email);
    showAuthMessage('success', `📧 Password reset email sent to ${email}. Check your inbox!`);
  } catch (err) {
    const friendlyMsg = getAuthErrorMessage(err.code);
    showAuthMessage('error', friendlyMsg);
  }
}

// ── FRIENDLY ERROR MESSAGES ──
function getAuthErrorMessage(code) {
  const map = {
    'auth/user-not-found': '❌ No account found with this email. Please sign up first.',
    'auth/wrong-password': '❌ Incorrect password. Try again or reset your password.',
    'auth/invalid-credential': '❌ Invalid email or password. Please check and try again.',
    'auth/email-already-in-use': '❌ This email is already registered. Try logging in.',
    'auth/weak-password': '❌ Password is too weak. Use at least 6 characters.',
    'auth/invalid-email': '❌ Please enter a valid email address.',
    'auth/too-many-requests': '⏳ Too many attempts. Please wait a moment and try again.',
    'auth/network-request-failed': '🌐 Network error. Check your internet connection.',
    'auth/user-disabled': '🚫 This account has been disabled. Contact support.',
  };
  return map[code] || `❌ Authentication error: ${code}`;
}

// ── LIVE VALIDATION CLEARING ──
document.addEventListener('DOMContentLoaded', () => {
  // If user is already logged in, redirect to home
  if (window.auth) {
    window.auth.onAuthStateChanged(user => {
      if (user && !sessionStorage.getItem('authRedirect')) {
        // Already logged in, redirect away from auth page
        // But give a moment for the page to render
        setTimeout(() => {
          if (window.auth.currentUser) {
            window.location.href = 'index.html';
          }
        }, 500);
      }
    });
  }

  // Clear errors on input
  ['loginEmail', 'loginPassword', 'signupName', 'signupEmail', 'signupPassword', 'signupConfirm'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        el.classList.remove('error');
        setAuthError(`err-${id}`, '');
        clearAuthMessage();
      });
    }
  });
});
