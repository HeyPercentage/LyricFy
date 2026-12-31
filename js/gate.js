'use strict';
// Passphrase screen. Open the site with #makehash at the end of the address to make a new code.

// Passphrase code: open the site with #makehash at the end of the address to make a new one.
const PASS_HASH = 'a01882a2031da177870c47042ea1f0d43ad91088b66d01915bf4440bf96572f3';

// ---------- passphrase ----------
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s.trim().toLowerCase()));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function initGate() {
  if (!(window.crypto && crypto.subtle)) return;
  const maker = location.hash === '#makehash';
  let ok = false;
  try { ok = localStorage.getItem('vl-pass') === PASS_HASH; } catch (e) {}
  if (!maker && (!PASS_HASH || ok)) return;
  $('#gate').hidden = false;
  if (maker) { $('#gtext').textContent = 'Type a new passphrase to get its code.'; $('#gbtn').textContent = 'Make code'; $('#gpass').type = 'text'; }
  setTimeout(() => $('#gpass').focus(), 50);
  $('#gform').addEventListener('submit', async e => {
    e.preventDefault();
    const h = await sha($('#gpass').value);
    if (maker) { $('#gmsg').textContent = h; $('#gmsg').classList.add('code'); return; }
    if (h === PASS_HASH) { try { localStorage.setItem('vl-pass', h); } catch (err) {} $('#gate').hidden = true; }
    else { $('#gmsg').textContent = 'Wrong passphrase.'; $('#gpass').select(); }
  });
}
