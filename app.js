// Community Sports Ground & Facility Booking — Free Leaflet + Offline SVG Map + Zero-Key Google Directions
(function () {
  'use strict';

  const STORAGE_KEY = 'csg_moodbidri_gitbash_v1';

  // APPROXIMATE demo Moodbidri coordinates — right-click any real gate in Google Maps to update gateLat/gateLng.
  const GROUNDS = [
    {
      id: 'muni-turf-a',
      name: 'Moodbidri Municipal Sports Turf A',
      address: 'Swarajya Maidan Road, Moodbidri, Karnataka 574227',
      landmark: 'North Gate opposite Municipal Bus Stand',
      lat: 13.0689, lng: 74.9936, gateLat: 13.0692, gateLng: 74.9934,
      mapX: 380, mapY: 96,
      sports: ['Football', 'Cricket'],
      amenities: ['Floodlights', 'Drinking Water', 'Washrooms', 'Parent Seating'],
      caretaker: { name: 'Ramesh Poojary', phone: '+919845012345', shift: '06:00 AM - 09:00 PM', backupAdmin: '+918258236000' },
      hourlyRate: 400
    },
    {
      id: 'alvas-arena',
      name: "Alva's Community Badminton & Basketball Arena",
      address: 'Vidyagiri, Moodbidri, Karnataka 574227',
      landmark: 'East Indoor Gate near Vidyagiri Main Arch',
      lat: 13.0254, lng: 74.9682, gateLat: 13.0258, gateLng: 74.9680,
      mapX: 220, mapY: 196,
      sports: ['Badminton', 'Basketball'],
      amenities: ['Indoor Court', 'Drinking Water', 'First-Aid Kit', 'Parent Seating'],
      caretaker: { name: 'Suresh Shetty', phone: '+919845067890', shift: '06:00 AM - 08:30 PM', backupAdmin: '+918258236000' },
      hourlyRate: 400
    },
    {
      id: 'town-youth-ground',
      name: 'Town Youth Cricket & Football Ground',
      address: 'Near Moodbidri Bus Stand, Moodbidri 574227',
      landmark: 'Main Iron Gate beside Town Park',
      lat: 13.0655, lng: 74.9965, gateLat: 13.0658, gateLng: 74.9962,
      mapX: 595, mapY: 138,
      sports: ['Cricket', 'Football'],
      amenities: ['Floodlights', 'Parking', 'Washrooms', 'First-Aid Kit'],
      caretaker: { name: 'Mahesh Nayak', phone: '+919845024680', shift: '06:00 AM - 09:00 PM', backupAdmin: '+918258236000' },
      hourlyRate: 400
    }
  ];

  const DEFAULT_SLOTS = [
    { time: '06:00 - 07:00', status: 'available' },
    { time: '07:00 - 08:00', status: 'booked' },
    { time: '08:00 - 09:00', status: 'maintenance' },
    { time: '16:00 - 17:00', status: 'available' },
    { time: '17:00 - 18:00', status: 'available' },
    { time: '19:00 - 20:00', status: 'booked' }
  ];

  let appState = loadState();
  let selectedSport = 'All';
  let selectedGroundId = GROUNDS[0].id;
  let adminGroundId = GROUNDS[0].id;
  let heldSlotIndex = null;
  let holdSecondsLeft = 0;
  let holdTimer = null;
  let leafletMap = null;

  function buildInitialState() {
    const slotsByGround = {};
    GROUNDS.forEach((g) => { slotsByGround[g.id] = DEFAULT_SLOTS.map((s) => ({ ...s })); });
    return {
      loggedInPhone: null, weeklyQuotaCap: 4, cancelWindowHrs: 2, weeklyUsedHrs: 1,
      slotsByGround,
      bookings: [
        { id: 'CSG-2026-101', groundId: 'muni-turf-a', time: '07:00 - 08:00', team: 'Alva Warriors', payment: 'Free under Youth Quota (₹0)', checkedIn: false }
      ]
    };
  }

  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (s && s.slotsByGround && s.slotsByGround['muni-turf-a']) return s;
    } catch (e) {}
    return buildInitialState();
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(appState)); } catch (e) {}
  }

  function getDirectionsUrl(g) {
    return 'https://www.google.com/maps/dir/?api=1&destination=' + g.gateLat + ',' + g.gateLng;
  }

  function getGround(id) {
    return GROUNDS.find((g) => g.id === id) || GROUNDS[0];
  }

  function showToast(msg) {
    const t = document.getElementById('appToast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // Interactive Offline SVG Map Fallback (Always works even when OpenStreetMap tiles are offline)
  function renderOfflineSvgMap() {
    const mapEl = document.getElementById('groundsMap');
    const pins = GROUNDS.map((g) => {
      const active = g.id === selectedGroundId;
      return '<g style="cursor:pointer" data-pin="' + g.id + '">' +
        '<circle cx="' + g.mapX + '" cy="' + g.mapY + '" r="' + (active ? 16 : 12) + '" fill="' + (active ? '#10b981' : '#0284c7') + '" stroke="#ffffff" stroke-width="3" />' +
        '<text x="' + (g.mapX + 20) + '" y="' + (g.mapY + 4) + '" fill="#f8fafc" font-size="12" font-weight="700" font-family="sans-serif">' + g.name.split(' ')[0] + ' ' + (g.sports[0]) + '</text>' +
        '</g>';
    }).join('');

    mapEl.innerHTML =
      '<div class="svg-map-wrap">' +
      '<svg viewBox="0 0 800 270" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">' +
      '<rect width="800" height="270" fill="#091526"/>' +
      '<path d="M0 110 L800 165 M160 0 L280 270 M470 0 L420 270 M0 215 L800 185" stroke="#1e293b" stroke-width="8"/>' +
      '<path d="M0 110 L800 165 M160 0 L280 270 M470 0 L420 270" stroke="#334155" stroke-width="2" stroke-dasharray="10 8"/>' +
      '<text x="26" y="34" fill="#38bdf8" font-size="12" font-weight="700" font-family="sans-serif">MOODBIDRI COMMUNITY SPORTS MAP (INTERACTIVE PIN FALLBACK)</text>' +
      pins +
      '</svg>' +
      '<div class="svg-map-label">Offline/Fallback Pin Map — Tap any pin or use Get Directions for live Google Maps</div>' +
      '</div>';

    mapEl.querySelectorAll('[data-pin]').forEach((el) => {
      el.addEventListener('click', () => {
        selectedGroundId = el.getAttribute('data-pin');
        releaseHold(false); renderAll();
        showToast('Selected ' + getGround(selectedGroundId).name);
      });
    });
  }

  function initMap() {
    const mapEl = document.getElementById('groundsMap');
    if (typeof L === 'undefined') { renderOfflineSvgMap(); return; }
    try {
      leafletMap = L.map(mapEl).setView([13.055, 74.985], 13);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
      }).addTo(leafletMap);
      GROUNDS.forEach((g) => {
        const marker = L.circleMarker([g.lat, g.lng], { radius: 10, fillColor: '#10b981', color: '#fff', weight: 2.5, fillOpacity: 0.95 }).addTo(leafletMap);
        marker.bindPopup(
          '<div style="font-family:sans-serif;min-width:190px;"><strong>' + g.name + '</strong><br/>' +
          '<span style="font-size:12px;color:#475569;">' + g.sports.join(' • ') + '</span><br/>' +
          '<button onclick="window._pickGround(\'' + g.id + '\')" style="margin-top:6px;width:100%;padding:6px;border:none;border-radius:6px;background:#059669;color:#fff;font-weight:700;cursor:pointer;">Select Ground</button>' +
          '<a href="' + getDirectionsUrl(g) + '" target="_blank" rel="noopener" style="display:block;margin-top:5px;text-align:center;padding:6px;border-radius:6px;background:#0284c7;color:#fff;font-weight:700;font-size:12px;">📍 Get Directions</a></div>'
        );
      });
    } catch (e) { renderOfflineSvgMap(); }
  }

  window._pickGround = function (id) {
    selectedGroundId = id; releaseHold(false); renderAll();
    showToast('Selected ' + getGround(id).name);
  };

  function makeQrSvg(seedText) {
    let seed = seedText.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    let cells = '';
    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 13; c++) {
        const finder = (r < 4 && c < 4) || (r < 4 && c > 8) || (r > 8 && c < 4);
        seed = (seed * 31 + r * 17 + c * 13) % 997;
        if (finder || seed % 2 === 0) cells += '<rect x="' + (c * 11) + '" y="' + (r * 11) + '" width="10" height="10" fill="#07101d"/>';
      }
    }
    return '<svg viewBox="0 0 143 143" width="143" height="143">' + cells + '</svg>';
  }

  document.querySelectorAll('.role-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.role-btn, .role-view').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('view-' + btn.dataset.role).classList.add('active');
      if (btn.dataset.role === 'player' && leafletMap) setTimeout(() => leafletMap.invalidateSize(), 120);
      renderAll();
    });
  });

  document.getElementById('sportFilters').addEventListener('click', (e) => {
    if (!e.target.classList.contains('chip')) return;
    selectedSport = e.target.dataset.sport;
    document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    e.target.classList.add('active');
    renderGrounds();
  });

  function renderGrounds() {
    const grid = document.getElementById('groundsGrid');
    grid.innerHTML = '';
    GROUNDS.filter((g) => selectedSport === 'All' || g.sports.includes(selectedSport)).forEach((g) => {
      const card = document.createElement('div');
      card.className = 'ground-card' + (g.id === selectedGroundId ? ' active' : '');
      card.innerHTML =
        '<h3>' + g.name + '</h3>' +
        '<p>' + g.address + '</p>' +
        '<p><strong>Sports:</strong> ' + g.sports.join(', ') + '</p>' +
        '<div class="amen-row">' + g.amenities.map((a) => '<span class="amen-tag">' + a + '</span>').join('') + '</div>' +
        '<div class="btn-row" style="margin-top:6px;"><a class="btn btn-sm btn-primary" href="' + getDirectionsUrl(g) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">📍 Get Directions</a></div>';
      card.addEventListener('click', () => {
        selectedGroundId = g.id; releaseHold(false);
        if (leafletMap) leafletMap.setView([g.lat, g.lng], 15);
        else renderOfflineSvgMap();
        renderAll();
      });
      grid.appendChild(card);
    });
  }

  function renderSlots() {
    const ground = getGround(selectedGroundId);
    document.getElementById('selectedGroundTitle').textContent = ground.name + ' — Live Hourly Slots';
    const grid = document.getElementById('slotsGrid');
    grid.innerHTML = '';
    appState.slotsByGround[ground.id].forEach((slot, idx) => {
      const status = heldSlotIndex === idx ? 'held' : slot.status;
      const label = status === 'available' ? 'Available' : status === 'booked' ? 'Booked (Waitlist)' : status === 'held' ? 'Held (5m)' : 'Maintenance';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-btn slot-' + status;
      btn.innerHTML = slot.time + '<small>' + label + '</small>';
      btn.addEventListener('click', () => {
        if (slot.status === 'booked') return showToast('🔔 Joined Waitlist for ' + slot.time + '!');
        if (slot.status === 'maintenance') return showToast('Slot closed for Maintenance.');
        if (appState.weeklyUsedHrs >= appState.weeklyQuotaCap) return showToast('Weekly Quota Cap reached (' + appState.weeklyQuotaCap + ' hrs).');
        startHold(idx, ground.name, slot.time);
      });
      grid.appendChild(btn);
    });
  }

  function startHold(idx, gName, time) {
    releaseHold(false);
    heldSlotIndex = idx; holdSecondsLeft = 300;
    document.getElementById('checkoutCard').style.display = 'block';
    document.getElementById('checkoutSummary').textContent = '5-Minute Hold Active: ' + gName + ' • ' + time;
    updateHoldText();
    holdTimer = setInterval(() => {
      holdSecondsLeft--; updateHoldText();
      if (holdSecondsLeft <= 0) releaseHold(true);
    }, 1000);
    renderSlots();
  }

  function updateHoldText() {
    const el = document.getElementById('holdCountdown');
    if (heldSlotIndex === null) { el.textContent = 'None'; return; }
    el.textContent = Math.floor(holdSecondsLeft / 60) + ':' + String(holdSecondsLeft % 60).padStart(2, '0');
  }

  function releaseHold(expired) {
    clearInterval(holdTimer); heldSlotIndex = null; holdSecondsLeft = 0;
    document.getElementById('checkoutCard').style.display = 'none';
    updateHoldText();
    if (expired) showToast('5-Minute Hold expired — slot reopened.');
    renderSlots();
  }

  function updateSplitNote() {
    const mode = document.getElementById('paymentMode').value;
    document.getElementById('splitCountWrap').style.display = mode === 'upi' ? 'flex' : 'none';
    const count = Math.min(14, Math.max(2, parseInt(document.getElementById('splitCount').value, 10) || 8));
    document.getElementById('splitResult').textContent = mode === 'upi'
      ? 'UPI Split: ₹' + Math.ceil(400 / count) + ' per player (' + count + ' teammates)'
      : 'Free under Community Youth Quota (₹0)';
  }
  document.getElementById('paymentMode').addEventListener('change', updateSplitNote);
  document.getElementById('splitCount').addEventListener('input', updateSplitNote);

  document.getElementById('btnConfirmBooking').addEventListener('click', () => {
    if (heldSlotIndex === null) return;
    const g = getGround(selectedGroundId);
    const slot = appState.slotsByGround[g.id][heldSlotIndex];
    slot.status = 'booked'; appState.weeklyUsedHrs += 1;
    const b = {
      id: 'CSG-2026-' + Math.floor(200 + Math.random() * 799),
      groundId: g.id, time: slot.time,
      team: document.getElementById('teamNameInput').value.trim() || 'Community Team',
      payment: document.getElementById('splitResult').textContent, checkedIn: false
    };
    appState.bookings.unshift(b);
    releaseHold(false); saveState(); renderAll(); openQRModal(b);
    showToast('Confirmed! Digital QR Pass & Caretaker Contact unlocked.');
  });

  document.getElementById('btnReleaseHold').addEventListener('click', () => releaseHold(false));

  function openQRModal(b) {
    const g = getGround(b.groundId);
    document.getElementById('qrSvgWrap').innerHTML = makeQrSvg(b.id);
    document.getElementById('qrDetails').innerHTML =
      '<strong>' + b.id + '</strong> • ' + b.team + '<br/>' +
      '<strong>' + g.name + '</strong> (' + b.time + ')<br/>' +
      '🚪 Gate: ' + g.landmark + '<br/>' +
      '👷 Caretaker: <strong>' + g.caretaker.name + '</strong> (' + g.caretaker.shift + ')<br/>' +
      '🏛️ Backup Helpline: ' + g.caretaker.backupAdmin;
    const cleanWa = g.caretaker.phone.replace(/[^0-9]/g, '');
    const waText = encodeURIComponent('Hi ' + g.caretaker.name + ', booking ' + b.id + ' for ' + g.name + ' (' + b.time + ').');
    document.getElementById('qrActions').innerHTML =
      '<a class="btn btn-primary" href="' + getDirectionsUrl(g) + '" target="_blank" rel="noopener">📍 Get Directions in Google Maps</a>' +
      '<a class="btn btn-success" href="tel:' + g.caretaker.phone + '">📞 Call Caretaker (' + g.caretaker.name + ')</a>' +
      '<a class="btn btn-whatsapp" href="https://wa.me/' + cleanWa + '?text=' + waText + '" target="_blank" rel="noopener">💬 WhatsApp Caretaker</a>';
    document.getElementById('qrModal').classList.add('open');
  }
  document.getElementById('btnCloseQR').addEventListener('click', () => document.getElementById('qrModal').classList.remove('open'));

  function renderBookings() {
    const list = document.getElementById('myBookingsList');
    const cList = document.getElementById('caretakerScheduleList');
    const sel = document.getElementById('caretakerPassSelect');
    list.innerHTML = ''; cList.innerHTML = ''; sel.innerHTML = '';
    appState.bookings.forEach((b, i) => {
      const g = getGround(b.groundId);
      const o = document.createElement('option'); o.value = b.id; o.textContent = b.id + ' — ' + b.team; sel.appendChild(o);
      const item = document.createElement('div'); item.className = 'booking-item';
      item.innerHTML = '<div><strong>' + b.id + '</strong> • ' + g.name + ' (' + b.time + ')<br/><small class="muted">' + b.team + ' • ' + (b.checkedIn ? '✅ Checked In' : 'Pending Gate Entry') + '</small></div>' +
        '<div class="btn-row"><button class="btn btn-sm btn-primary" data-qr="' + i + '">🎟️ QR &amp; Caretaker</button><button class="btn btn-sm btn-outline" data-cancel="' + i + '">Cancel</button></div>';
      list.appendChild(item);

      const cItem = document.createElement('div'); cItem.className = 'booking-item';
      cItem.innerHTML = '<div><strong>' + b.id + '</strong> — ' + b.team + ' (' + b.time + ')<br/><small class="muted">' + g.name + ' • ' + (b.checkedIn ? '✅ Present' : 'Waiting') + '</small></div>' +
        '<div class="btn-row"><button class="btn btn-sm btn-success" data-in="' + i + '">✓ Check-In</button><button class="btn btn-sm btn-outline" data-ns="' + i + '">15m No-Show</button></div>';
      cList.appendChild(cItem);
    });
    list.querySelectorAll('[data-qr]').forEach((btn) => btn.addEventListener('click', () => openQRModal(appState.bookings[btn.dataset.qr])));
    list.querySelectorAll('[data-cancel]').forEach((btn) => btn.addEventListener('click', () => releaseBooking(parseInt(btn.dataset.cancel, 10), 'Cancelled under 2-Hour Rule!')));
    cList.querySelectorAll('[data-in]').forEach((btn) => btn.addEventListener('click', () => { appState.bookings[btn.dataset.in].checkedIn = true; saveState(); renderAll(); showToast('Marked Present!'); }));
    cList.querySelectorAll('[data-ns]').forEach((btn) => btn.addEventListener('click', () => releaseBooking(parseInt(btn.dataset.ns, 10), '15-Min No-Show released slot!')));
  }

  function releaseBooking(idx, msg) {
    const b = appState.bookings[idx]; if (!b) return;
    const s = (appState.slotsByGround[b.groundId] || []).find((x) => x.time === b.time);
    if (s) s.status = 'available';
    appState.bookings.splice(idx, 1); appState.weeklyUsedHrs = Math.max(0, appState.weeklyUsedHrs - 1);
    saveState(); renderAll(); showToast(msg);
  }

  document.getElementById('btnVerifyQR').addEventListener('click', () => {
    const code = (document.getElementById('caretakerScanInput').value.trim() || document.getElementById('caretakerPassSelect').value).toUpperCase();
    const m = appState.bookings.find((b) => b.id.toUpperCase() === code);
    const box = document.getElementById('verifyResult');
    if (m) { m.checkedIn = true; saveState(); renderAll(); box.innerHTML = '<strong style="color:#34d399">✅ VERIFIED:</strong> ' + m.team + ' (' + m.time + ') Marked Present!'; }
    else box.innerHTML = '<strong style="color:#f87171">❌ INVALID PASS:</strong> ' + code;
  });

  function renderAdmin() {
    document.getElementById('statTotalBookings').textContent = appState.bookings.length;
    const busy = Object.values(appState.slotsByGround).flat().filter((s) => s.status === 'booked').length + (heldSlotIndex !== null ? 1 : 0);
    document.getElementById('statBusySlots').textContent = busy;
    document.getElementById('statQuotaCap').textContent = appState.weeklyQuotaCap + ' hrs';
    const sel = document.getElementById('adminGroundSelect');
    if (!sel.options.length) {
      GROUNDS.forEach((g) => { const o = document.createElement('option'); o.value = g.id; o.textContent = g.name; sel.appendChild(o); });
      sel.addEventListener('change', () => { adminGroundId = sel.value; renderAdmin(); });
    }
    const grid = document.getElementById('adminMaintGrid'); grid.innerHTML = '';
    appState.slotsByGround[adminGroundId].forEach((slot) => {
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'slot-btn slot-' + slot.status;
      btn.innerHTML = slot.time + '<small>' + slot.status.toUpperCase() + '</small>';
      btn.addEventListener('click', () => {
        slot.status = slot.status === 'maintenance' ? 'available' : 'maintenance';
        saveState(); renderAll(); showToast(slot.time + ' -> ' + slot.status.toUpperCase());
      });
      grid.appendChild(btn);
    });
  }

  function renderVisitors() {
    const list = document.getElementById('visitorGroundsList'); list.innerHTML = '';
    GROUNDS.forEach((g) => {
      const item = document.createElement('div'); item.className = 'booking-item';
      item.innerHTML = '<div><strong>' + g.name + '</strong><br/><small class="muted">' + g.address + ' • 06:00 AM – 09:00 PM</small></div>' +
        '<a class="btn btn-sm btn-primary" href="' + getDirectionsUrl(g) + '" target="_blank" rel="noopener">📍 Get Directions</a>';
      list.appendChild(item);
    });
  }

  document.getElementById('btnSaveRules').addEventListener('click', () => {
    appState.weeklyQuotaCap = Math.min(8, Math.max(2, parseInt(document.getElementById('adminQuotaInput').value, 10) || 4));
    appState.cancelWindowHrs = parseInt(document.getElementById('adminCancelInput').value, 10) || 2;
    saveState(); renderAll(); showToast('Fair rules saved!');
  });
  document.getElementById('btnResetDemo').addEventListener('click', () => {
    appState = buildInitialState(); saveState(); releaseHold(false); renderAll(); showToast('Demo data reset!');
  });
  document.getElementById('btnOpenLogin').addEventListener('click', () => document.getElementById('loginModal').classList.add('open'));
  document.getElementById('btnCloseLogin').addEventListener('click', () => document.getElementById('loginModal').classList.remove('open'));
  document.getElementById('btnSubmitLogin').addEventListener('click', () => {
    if (document.getElementById('otpInput').value.trim() !== '1234') return showToast('Demo OTP is 1234');
    appState.loggedInPhone = document.getElementById('phoneInput').value.trim(); saveState(); renderAll();
    document.getElementById('loginModal').classList.remove('open'); showToast('Logged in via OTP!');
  });

  function renderAll() {
    document.getElementById('quotaReadout').textContent = appState.weeklyUsedHrs + ' / ' + appState.weeklyQuotaCap + ' hrs';
    document.getElementById('cancelRuleReadout').textContent = appState.cancelWindowHrs + ' Hours';
    const b = document.getElementById('loginStatusBadge');
    if (appState.loggedInPhone) { b.textContent = '✓ ' + appState.loggedInPhone; b.className = 'badge badge-green'; }
    updateSplitNote(); renderGrounds(); renderSlots(); renderBookings(); renderAdmin(); renderVisitors();
  }

  initMap(); renderAll();
})();
