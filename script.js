/**
 * ============================================================
 * TANK VOLUME ANALYZER — Newton-Raphson Industrial System
 * JavaScript Core Logic
 * ============================================================
 * Implements the Newton-Raphson method to find liquid height (h)
 * in a horizontal cylindrical tank given a known volume.
 *
 * Mathematical Background:
 *   Cross-sectional area of liquid at height h:
 *     A(h) = r² · arccos((r−h)/r) − (r−h)·√(2rh−h²)
 *   Volume of liquid:
 *     V(h) = A(h) × L
 *   Newton-Raphson iteration:
 *     h_new = h_old − f(h_old)/f'(h_old)
 *   Where:
 *     f(h)  = V(h) − V_target
 *     f'(h) = L × 2·√(r·h − h²)   (derivative of A w.r.t. h × L)
 * ============================================================
 */

'use strict';

// ---- Global State ----
let convergenceChart = null;
let errorChart = null;
let tankAnimationFrame = null;
let currentFillFraction = 0;
let targetFillFraction = 0;
let calculationCounter = 0;
let lastResult = null;

// ---- Liquid Configurations ----
const LIQUIDS = {
  air:      { name: 'Air',            color: '#4fc3f7', colorDark: '#0288d1', density: 1000, emoji: '💧', wave: '#29b6f6' },
  solar:    { name: 'Solar',          color: '#ffa726', colorDark: '#f57c00', density: 850,  emoji: '⛽', wave: '#fb8c00' },
  pertalite:{ name: 'Pertalite',      color: '#ef5350', colorDark: '#c62828', density: 740,  emoji: '🔴', wave: '#e53935' },
  pertamax: { name: 'Pertamax',       color: '#ff7043', colorDark: '#bf360c', density: 755,  emoji: '🟠', wave: '#f4511e' },
  industri: { name: 'Minyak Industri',color: '#78909c', colorDark: '#37474f', density: 900,  emoji: '🏭', wave: '#546e7a' },
  oli:      { name: 'Oli',            color: '#795548', colorDark: '#4e342e', density: 870,  emoji: '🟤', wave: '#6d4c41' },
  kimia:    { name: 'Cairan Kimia',   color: '#ab47bc', colorDark: '#6a1b9a', density: 1200, emoji: '🧪', wave: '#8e24aa' },
};

// ---- Theme Management ----
function toggleTheme() {
  const html = document.documentElement;
  const current = html.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  localStorage.setItem('tva-theme', next);
  updateChartsTheme();
  redrawTank();
  showToast(`Tema ${next === 'dark' ? 'Gelap' : 'Terang'} diaktifkan`, 'info');
}

function initTheme() {
  const saved = localStorage.getItem('tva-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
}

// ---- Navigation ----
function navigateTo(section) {
  // Deactivate all sections and nav items
  document.querySelectorAll('.content-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));

  // Activate target
  const targetSection = document.getElementById(`section-${section}`);
  const targetNavItem = document.querySelector(`.nav-item[data-section="${section}"]`);

  if (targetSection) targetSection.classList.add('active');
  if (targetNavItem) targetNavItem.classList.add('active');

  // Close mobile sidebar
  document.getElementById('sidebar').classList.remove('mobile-open');

  // Load history data when navigating to history
  if (section === 'history') loadHistoryTable();
}

function toggleMobileMenu() {
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('mobile-open');
}

// ---- Liquid Color Indicator ----
function updateLiquidColor(value) {
  const indicator = document.getElementById('liquid-indicator');
  const label = document.getElementById('liquid-type-label');
  const liquid = LIQUIDS[value];
  if (liquid) {
    indicator.style.background = liquid.color;
    indicator.style.boxShadow = `0 0 6px ${liquid.color}`;
    if (label) label.textContent = liquid.name;
  }
  redrawTank();
}

// ---- Volume Slider Sync ----
function updateVolumeFromSlider(percentage) {
  const L = parseFloat(document.getElementById('tank-length').value) || 5;
  const D = parseFloat(document.getElementById('tank-diameter').value) || 2;
  const r = D / 2;
  const maxVolM3 = Math.PI * r * r * L;
  const targetVolLiters = (percentage / 100) * maxVolM3 * 1000;
  document.getElementById('liquid-volume').value = Math.max(0, targetVolLiters).toFixed(2);

  // Update slider gradient
  const slider = document.getElementById('volume-slider');
  slider.style.background = `linear-gradient(to right, var(--accent-cyan) 0%, var(--accent-cyan) ${percentage}%, rgba(0, 212, 255, 0.2) ${percentage}%)`;
}

// Also sync slider when volume input changes
document.addEventListener('DOMContentLoaded', () => {
  const volInput = document.getElementById('liquid-volume');
  if (volInput) {
    volInput.addEventListener('input', syncSliderFromVolume);
  }
  // Update slider on dimension change too
  ['tank-length', 'tank-diameter'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', syncSliderFromVolume);
  });
});

function syncSliderFromVolume() {
  const L = parseFloat(document.getElementById('tank-length').value) || 5;
  const D = parseFloat(document.getElementById('tank-diameter').value) || 2;
  const r = D / 2;
  const vol = parseFloat(document.getElementById('liquid-volume').value) || 0;
  const maxVolM3 = Math.PI * r * r * L;
  const percentage = Math.min(100, Math.max(0, (vol / 1000 / maxVolM3) * 100));
  const slider = document.getElementById('volume-slider');
  slider.value = percentage;
  slider.style.background = `linear-gradient(to right, var(--accent-cyan) 0%, var(--accent-cyan) ${percentage}%, rgba(0, 212, 255, 0.2) ${percentage}%)`;
}

// ---- Reset Form ----
function resetForm() {
  document.getElementById('calculator-form').reset();
  document.getElementById('results-section').classList.add('hidden');
  document.getElementById('volume-slider').value = 50;
  document.getElementById('volume-slider').style.background = `linear-gradient(to right, var(--accent-cyan) 0%, var(--accent-cyan) 50%, rgba(0, 212, 255, 0.2) 50%)`;
  document.getElementById('liquid-indicator').style.background = LIQUIDS.air.color;
  document.getElementById('liquid-type-label').textContent = 'Air';
  updateLiquidColor('air');
  targetFillFraction = 0;
  animateTankFill();
  lastResult = null;

  // Reset vis stats
  document.getElementById('vis-height').textContent = '-- m';
  document.getElementById('vis-volume').textContent = '-- L';
  document.getElementById('vis-remaining').textContent = '-- L';
  document.getElementById('fill-percentage-badge').textContent = '0%';

  showToast('Form berhasil direset', 'info');
}

// ============================================================
// NEWTON-RAPHSON IMPLEMENTATION
// ============================================================

/**
 * Computes the cross-sectional area of liquid in a circle
 * at height h (from the bottom) in a circle of radius r.
 *
 * Formula: A(h) = r²·arccos((r-h)/r) − (r-h)·√(2rh − h²)
 *
 * @param {number} h - Liquid height (meters), 0 ≤ h ≤ 2r
 * @param {number} r - Tank radius (meters)
 * @returns {number} Cross-sectional area (m²)
 */
function liquidArea(h, r) {
  // Clamp h to valid range to avoid numerical issues
  h = Math.max(0, Math.min(2 * r, h));

  const ratio = (r - h) / r;
  // Clamp ratio to [-1, 1] for arccos safety
  const clampedRatio = Math.max(-1, Math.min(1, ratio));

  const arccosTerm = r * r * Math.acos(clampedRatio);
  const sqrtTerm = (r - h) * Math.sqrt(Math.max(0, 2 * r * h - h * h));

  return arccosTerm - sqrtTerm;
}

/**
 * Computes the liquid volume in a horizontal cylindrical tank
 * at height h.
 *
 * Formula: V(h) = A(h) × L
 *
 * @param {number} h - Liquid height (meters)
 * @param {number} r - Tank radius (meters)
 * @param {number} L - Tank length (meters)
 * @returns {number} Volume (m³)
 */
function liquidVolume(h, r, L) {
  return liquidArea(h, r) * L;
}

/**
 * Computes f(h) = V(h) − V_target
 * This is the equation whose root we seek.
 *
 * @param {number} h - Liquid height (meters)
 * @param {number} r - Tank radius (meters)
 * @param {number} L - Tank length (meters)
 * @param {number} Vtarget - Target volume (m³)
 * @returns {number} f(h)
 */
function f(h, r, L, Vtarget) {
  return liquidVolume(h, r, L) - Vtarget;
}

/**
 * Computes f'(h) = derivative of V(h) with respect to h
 *
 * Derivation:
 *   dA/dh = 2·√(r·h − h²)
 *   dV/dh = L × dA/dh = L × 2·√(r·h − h²)
 *
 * Geometrically, f'(h) is the chord length (width at height h)
 * times the tank length.
 *
 * @param {number} h - Liquid height (meters)
 * @param {number} r - Tank radius (meters)
 * @param {number} L - Tank length (meters)
 * @returns {number} f'(h)
 */
function fPrime(h, r, L) {
  // Rumus benar: dV/dh = L × 2√(2rh − h²)
  // Sebelumnya salah: r*h → seharusnya 2*r*h
  const inner = Math.max(0, 2 * r * h - h * h);
  return L * 2 * Math.sqrt(inner);
}

/**
 * Newton-Raphson method to find h such that V(h) = V_target
 *
 * Algorithm:
 *   1. Start with initial guess h0
 *   2. Iterate: h_new = h_old − f(h_old) / f'(h_old)
 *   3. Stop when |h_new − h_old| / |h_new| × 100% < tolerance
 *      or when max iterations reached
 *
 * @param {number} r          - Tank radius (m)
 * @param {number} L          - Tank length (m)
 * @param {number} Vtarget    - Target volume (m³)
 * @param {number} h0         - Initial guess (m), default = r
 * @param {number} tolerance  - Convergence tolerance (%)
 * @param {number} maxIter    - Maximum number of iterations
 * @returns {Object}          - Result object with iterations array and solution
 */
function newtonRaphson(r, L, Vtarget, h0, tolerance, maxIter) {
  const iterations = [];

  // Validate inputs
  if (r <= 0 || L <= 0) throw new Error('Radius dan panjang tangki harus positif.');

  const Vmax = Math.PI * r * r * L;
  if (Vtarget < 0) throw new Error('Volume tidak boleh negatif.');
  if (Vtarget > Vmax * 1.0001) {
    throw new Error(`Volume (${(Vtarget * 1000).toFixed(2)} L) melebihi kapasitas tangki (${(Vmax * 1000).toFixed(2)} L).`);
  }

  // Handle edge cases
  if (Vtarget <= 0) {
    return { h: 0, converged: true, iterations: [{ n: 0, h: 0, fh: 0, fprimeh: 0, hNew: 0, error: 0, status: 'Konvergen' }], Vmax };
  }
  if (Math.abs(Vtarget - Vmax) < 1e-10) {
    return { h: 2 * r, converged: true, iterations: [{ n: 0, h: 2 * r, fh: 0, fprimeh: 0, hNew: 2 * r, error: 0, status: 'Konvergen' }], Vmax };
  }

  // Initial guess: use provided h0 or default to r (center)
  let h = (h0 !== null && h0 !== undefined && !isNaN(h0)) ? h0 : r;
  // Clamp initial guess to valid range
  h = Math.max(1e-6, Math.min(2 * r - 1e-6, h));

  let converged = false;

  for (let n = 1; n <= maxIter; n++) {
    const fh = f(h, r, L, Vtarget);
    const fprimeh = fPrime(h, r, L);

    // Avoid division by near-zero derivative
    if (Math.abs(fprimeh) < 1e-12) {
      // Perturb h slightly and continue
      h = h + 0.001 * r;
      continue;
    }

    // Newton-Raphson update step
    const hNew = h - fh / fprimeh;

    // Clamp to physically valid range [0, 2r]
    const hNewClamped = Math.max(0, Math.min(2 * r, hNew));

    // Relative error in percent
    let error = 0;
    if (Math.abs(hNewClamped) > 1e-12) {
      error = Math.abs((hNewClamped - h) / hNewClamped) * 100;
    }

    iterations.push({
      n,
      h: h,
      fh: fh,
      fprimeh: fprimeh,
      hNew: hNewClamped,
      error: error,
      status: error < tolerance ? 'Konvergen' : 'Iterasi'
    });

    h = hNewClamped;

    // Check convergence
    if (error < tolerance && n >= 1) {
      converged = true;
      break;
    }
  }

  return {
    h: h,
    converged: converged,
    iterations: iterations,
    Vmax: Vmax
  };
}

// ---- Handle Calculate ----
function handleCalculate(event) {
  event.preventDefault();

  const form = event.target;

  // Gather inputs
  const liquidType = document.getElementById('liquid-type').value;
  const L = parseFloat(document.getElementById('tank-length').value);
  const D = parseFloat(document.getElementById('tank-diameter').value);
  const volLiters = parseFloat(document.getElementById('liquid-volume').value);
  const h0Input = document.getElementById('initial-guess').value.trim();
  const tolerance = parseFloat(document.getElementById('tolerance').value);
  const maxIter = parseInt(document.getElementById('max-iter').value);

  // Validation
  if (!L || L <= 0) { showToast('Panjang tangki harus lebih besar dari 0', 'error'); return; }
  if (!D || D <= 0) { showToast('Diameter tangki harus lebih besar dari 0', 'error'); return; }
  if (isNaN(volLiters) || volLiters < 0) { showToast('Volume cairan tidak valid', 'error'); return; }
  if (!tolerance || tolerance <= 0) { showToast('Toleransi harus lebih besar dari 0', 'error'); return; }
  if (!maxIter || maxIter < 1) { showToast('Maksimum iterasi harus minimal 1', 'error'); return; }

  const r = D / 2;
  const Vtarget = volLiters / 1000; // Convert liters to m³
  const h0 = h0Input !== '' ? parseFloat(h0Input) : null;

  // Show loading
  showLoading();

  // Use setTimeout to allow UI to update before heavy computation
  setTimeout(() => {
    try {
      // Run Newton-Raphson
      const result = newtonRaphson(r, L, Vtarget, h0, tolerance, maxIter);

      hideLoading();

      // Store result
      lastResult = {
        liquidType,
        L, D, r,
        volLiters,
        Vtarget,
        h: result.h,
        converged: result.converged,
        iterations: result.iterations,
        Vmax: result.Vmax,
        timestamp: new Date().toISOString()
      };

      // Display results
      displayResults(lastResult);

      // Save to history
      saveToHistory(lastResult);

      // Update calculation counter
      calculationCounter++;
      document.getElementById('stat-calcs').textContent = calculationCounter;

      if (result.converged) {
        showToast(`✅ Konvergen dalam ${result.iterations.length} iterasi! h = ${result.h.toFixed(4)} m`, 'success');
      } else {
        showToast(`⚠️ Belum konvergen setelah ${maxIter} iterasi`, 'warning');
      }

    } catch (err) {
      hideLoading();
      showToast(err.message || 'Terjadi kesalahan dalam perhitungan', 'error');
    }
  }, 300);
}

// ---- Display Results ----
function displayResults(result) {
  const { h, Vmax, volLiters, L, r, converged, iterations } = result;

  // Show results section
  const resultsSection = document.getElementById('results-section');
  resultsSection.classList.remove('hidden');

  // Scroll to results
  setTimeout(() => {
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 100);

  // Volume calculations
  const fillPercent = Math.min(100, (volLiters / (Vmax * 1000)) * 100);
  const remainingLiters = Math.max(0, Vmax * 1000 - volLiters);
  const finalError = iterations.length > 0 ? iterations[iterations.length - 1].error : 0;

  // Animate result values
  animateCounter('res-height', 0, h, 4, ' m');
  animateCounter('res-volume', 0, volLiters, 2, '');
  animateCounter('res-percentage', 0, fillPercent, 2, '');
  animateCounter('res-remaining', 0, remainingLiters, 2, '');
  animateCounter('res-iterations', 0, iterations.length, 0, '');
  animateCounter('res-error', 0, finalError, 6, '');

  // Update tank visualization
  targetFillFraction = fillPercent / 100;
  animateTankFill();

  // Update vis stats
  document.getElementById('vis-height').textContent = `${h.toFixed(3)} m`;
  document.getElementById('vis-volume').textContent = `${volLiters.toFixed(1)} L`;
  document.getElementById('vis-remaining').textContent = `${remainingLiters.toFixed(1)} L`;

  // Update fill percentage badge
  const badge = document.getElementById('fill-percentage-badge');
  badge.textContent = `${fillPercent.toFixed(1)}%`;

  // Build iteration table
  buildIterationTable(iterations);

  // ── CHART FIX: Chart.js membaca dimensi canvas dari parent yang
  //    sebelumnya display:none. Meski hidden class sudah dihapus,
  //    browser perlu beberapa frame untuk menyelesaikan reflow dan
  //    memberikan dimensi nyata ke canvas. Delay 300ms memastikan
  //    canvas sudah punya offsetWidth/Height > 0 sebelum Chart.js
  //    menginisialisasi. Setelah chart dibuat, panggil resize() untuk
  //    memastikan ukuran final sudah benar.
  setTimeout(() => {
    buildConvergenceChart(iterations);
    buildErrorChart(iterations);
  }, 300);
}

// ---- Animate Counter ----
function animateCounter(id, from, to, decimals, suffix) {
  const el = document.getElementById(id);
  if (!el) return;

  const duration = 1000;
  const start = performance.now();

  function update(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    // Ease out
    const ease = 1 - Math.pow(1 - progress, 3);
    const current = from + (to - from) * ease;
    el.textContent = current.toFixed(decimals) + suffix;

    if (progress < 1) {
      requestAnimationFrame(update);
    } else {
      el.textContent = to.toFixed(decimals) + suffix;
    }
  }

  requestAnimationFrame(update);
}

// ---- Build Iteration Table ----
// Catatan: animasi staggered opacity sebelumnya menyebabkan baris
// tidak muncul karena transition-delay (idx*50ms) lebih besar dari
// setTimeout (50ms) untuk baris-baris di tengah/akhir. Solusi:
// gunakan class CSS sederhana yang ditambahkan langsung saat append.
function buildIterationTable(iterations) {
  const tbody = document.getElementById('iteration-tbody');
  tbody.innerHTML = '';

  iterations.forEach((iter, idx) => {
    const row = document.createElement('tr');
    const isLast = idx === iterations.length - 1;
    const statusClass = isLast ? 'status-conv' : 'status-iter';
    const statusText = iter.status;

    row.innerHTML = `
      <td><strong style="color:var(--accent-cyan)">${iter.n}</strong></td>
      <td>${iter.h.toFixed(6)}</td>
      <td>${formatScientific(iter.fh)}</td>
      <td>${formatScientific(iter.fprimeh)}</td>
      <td><strong>${iter.hNew.toFixed(6)}</strong></td>
      <td>${iter.n === 1 ? '—' : iter.error.toFixed(6) + ' %'}</td>
      <td><span class="status-badge ${statusClass}">${statusText}</span></td>
    `;

    // Tambahkan class fade-in langsung — CSS menangani animasi
    // tanpa bergantung pada timing JavaScript
    row.classList.add('row-fadein');
    tbody.appendChild(row);
  });
}

function formatScientific(num) {
  if (Math.abs(num) < 0.0001 && num !== 0) {
    return num.toExponential(4);
  }
  return num.toFixed(6);
}

// ---- Build Convergence Chart ----
function buildConvergenceChart(iterations) {
  const ctx = document.getElementById('convergence-chart').getContext('2d');
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  const labels = iterations.map(i => `Iter ${i.n}`);
  const data = iterations.map(i => parseFloat(i.hNew.toFixed(6)));

  if (convergenceChart) {
    convergenceChart.destroy();
  }

  convergenceChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Tinggi Cairan h (m)',
        data: data,
        borderColor: '#00d4ff',
        backgroundColor: 'rgba(0, 212, 255, 0.08)',
        borderWidth: 2.5,
        pointRadius: 5,
        pointBackgroundColor: '#00d4ff',
        pointBorderColor: isDark ? '#060d1a' : '#ffffff',
        pointBorderWidth: 2,
        pointHoverRadius: 8,
        pointHoverBackgroundColor: '#ffffff',
        pointHoverBorderColor: '#00d4ff',
        pointHoverBorderWidth: 2,
        fill: true,
        tension: 0.4,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 1000,
        easing: 'easeOutCubic',
      },
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: {
          display: true,
          labels: {
            color: isDark ? '#8aa8c8' : '#3a5472',
            font: { family: 'Inter', size: 11, weight: '600' },
            boxWidth: 12,
            padding: 16,
          }
        },
        tooltip: {
          backgroundColor: isDark ? 'rgba(10,22,40,0.95)' : 'rgba(255,255,255,0.95)',
          borderColor: 'rgba(0, 212, 255, 0.3)',
          borderWidth: 1,
          titleColor: isDark ? '#e8f4fd' : '#0f1e35',
          bodyColor: isDark ? '#8aa8c8' : '#3a5472',
          padding: 12,
          cornerRadius: 10,
          displayColors: false,
          callbacks: {
            title: (items) => items[0].label,
            label: (item) => ` h = ${item.raw.toFixed(6)} m`
          }
        }
      },
      scales: {
        x: {
          grid: {
            color: isDark ? 'rgba(0, 212, 255, 0.05)' : 'rgba(0, 100, 200, 0.08)',
            drawBorder: false,
          },
          ticks: {
            color: isDark ? '#4d6a8a' : '#7a94b0',
            font: { family: 'Inter', size: 10 }
          }
        },
        y: {
          grid: {
            color: isDark ? 'rgba(0, 212, 255, 0.05)' : 'rgba(0, 100, 200, 0.08)',
            drawBorder: false,
          },
          ticks: {
            color: isDark ? '#4d6a8a' : '#7a94b0',
            font: { family: 'JetBrains Mono', size: 10 },
            callback: (v) => v.toFixed(4)
          },
          title: {
            display: true,
            text: 'h (meter)',
            color: isDark ? '#4d6a8a' : '#7a94b0',
            font: { family: 'Inter', size: 10, weight: '600' }
          }
        }
      }
    }
  });

  // Paksa Chart.js membaca ulang dimensi container setelah render
  // untuk memastikan grafik mengisi area yang tersedia dengan tepat
  convergenceChart.resize();
}

// ---- Build Error Chart ----
function buildErrorChart(iterations) {
  const ctx = document.getElementById('error-chart').getContext('2d');
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  // Skip first iteration (no error defined)
  const validIters = iterations.filter((_, i) => i > 0);
  const labels = validIters.map(i => `Iter ${i.n}`);
  const data = validIters.map(i => parseFloat(i.error.toFixed(8)));

  if (errorChart) {
    errorChart.destroy();
  }

  errorChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Error (%)',
        data: data,
        backgroundColor: data.map((v, i) =>
          i === data.length - 1
            ? 'rgba(0, 245, 160, 0.6)'
            : 'rgba(0, 128, 255, 0.4)'
        ),
        borderColor: data.map((v, i) =>
          i === data.length - 1
            ? 'rgba(0, 245, 160, 0.9)'
            : 'rgba(0, 128, 255, 0.8)'
        ),
        borderWidth: 1.5,
        borderRadius: 4,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 1000,
        easing: 'easeOutCubic',
      },
      plugins: {
        legend: {
          display: true,
          labels: {
            color: isDark ? '#8aa8c8' : '#3a5472',
            font: { family: 'Inter', size: 11, weight: '600' },
            boxWidth: 12,
            padding: 16,
          }
        },
        tooltip: {
          backgroundColor: isDark ? 'rgba(10,22,40,0.95)' : 'rgba(255,255,255,0.95)',
          borderColor: 'rgba(0, 212, 255, 0.3)',
          borderWidth: 1,
          titleColor: isDark ? '#e8f4fd' : '#0f1e35',
          bodyColor: isDark ? '#8aa8c8' : '#3a5472',
          padding: 12,
          cornerRadius: 10,
          displayColors: false,
          callbacks: {
            label: (item) => ` Error: ${item.raw.toFixed(6)} %`
          }
        }
      },
      scales: {
        x: {
          grid: { color: isDark ? 'rgba(0,212,255,0.05)' : 'rgba(0,100,200,0.08)', drawBorder: false },
          ticks: { color: isDark ? '#4d6a8a' : '#7a94b0', font: { family: 'Inter', size: 10 } }
        },
        y: {
          grid: { color: isDark ? 'rgba(0,212,255,0.05)' : 'rgba(0,100,200,0.08)', drawBorder: false },
          ticks: {
            color: isDark ? '#4d6a8a' : '#7a94b0',
            font: { family: 'JetBrains Mono', size: 10 },
            callback: (v) => v.toExponential(2)
          },
          title: {
            display: true,
            text: 'Error (%)',
            color: isDark ? '#4d6a8a' : '#7a94b0',
            font: { family: 'Inter', size: 10, weight: '600' }
          }
        }
      }
    }
  });

  // Paksa resize agar dimensi final terbaca dengan benar
  errorChart.resize();
}

function updateChartsTheme() {
  if (lastResult) {
    requestAnimationFrame(() => {
      buildConvergenceChart(lastResult.iterations);
      buildErrorChart(lastResult.iterations);
    });
  }
}

// ============================================================
// TANK CANVAS VISUALIZATION
// ============================================================

/**
 * Draws a realistic horizontal cylindrical tank on the canvas.
 * Uses 2D canvas with gradients and wave effect.
 *
 * @param {number} fillFraction - 0 to 1 representing fill level
 */
function drawTank(fillFraction) {
  const canvas = document.getElementById('tank-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);

  // Get current liquid color
  const liquidTypeEl = document.getElementById('liquid-type');
  const liquidKey = liquidTypeEl ? liquidTypeEl.value : 'air';
  const liquid = LIQUIDS[liquidKey] || LIQUIDS.air;
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  // Tank dimensions (in canvas pixels)
  const padding = 30;
  const endCapW = 48;
  const tankX = padding + endCapW;
  const tankY = padding;
  const tankW = W - 2 * (padding + endCapW);
  const tankH = H - 2 * padding;
  const capR = tankH / 2;

  // Calculate liquid height in canvas pixels
  const liquidH = fillFraction * tankH;
  const liquidY = tankY + tankH - liquidH;

  // ---- Draw tank body background ----
  const bodyGrad = ctx.createLinearGradient(tankX, tankY, tankX, tankY + tankH);
  if (isDark) {
    bodyGrad.addColorStop(0, 'rgba(5, 15, 30, 0.9)');
    bodyGrad.addColorStop(0.5, 'rgba(10, 25, 50, 0.9)');
    bodyGrad.addColorStop(1, 'rgba(5, 10, 25, 0.95)');
  } else {
    bodyGrad.addColorStop(0, 'rgba(220, 230, 245, 0.9)');
    bodyGrad.addColorStop(0.5, 'rgba(240, 248, 255, 0.9)');
    bodyGrad.addColorStop(1, 'rgba(200, 220, 240, 0.95)');
  }

  // Draw main body rectangle
  ctx.beginPath();
  ctx.rect(tankX, tankY, tankW, tankH);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // ---- Clip to tank body for liquid ----
  if (liquidH > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(tankX, tankY, tankW, tankH);
    ctx.clip();

    // Draw liquid body
    const liqGrad = ctx.createLinearGradient(tankX, liquidY, tankX, tankY + tankH);
    liqGrad.addColorStop(0, hexToRgba(liquid.color, 0.7));
    liqGrad.addColorStop(0.4, hexToRgba(liquid.color, 0.8));
    liqGrad.addColorStop(1, hexToRgba(liquid.colorDark, 0.9));

    ctx.fillStyle = liqGrad;
    ctx.fillRect(tankX, liquidY, tankW, liquidH);

    // Wave effect on liquid surface
    if (fillFraction > 0.02 && fillFraction < 0.99) {
      const waveAmp = Math.min(4, liquidH * 0.03);
      const time = Date.now() / 1000;

      ctx.beginPath();
      ctx.moveTo(tankX, liquidY + waveAmp * Math.sin(time));

      for (let x = tankX; x <= tankX + tankW; x += 4) {
        const relX = (x - tankX) / tankW;
        const y = liquidY
          + waveAmp * Math.sin(relX * Math.PI * 4 + time * 2)
          + waveAmp * 0.5 * Math.sin(relX * Math.PI * 6 - time * 1.5);
        ctx.lineTo(x, y);
      }

      ctx.lineTo(tankX + tankW, tankY + tankH);
      ctx.lineTo(tankX, tankY + tankH);
      ctx.closePath();

      const waveGrad = ctx.createLinearGradient(tankX, liquidY - waveAmp * 2, tankX, liquidY + waveAmp * 2);
      waveGrad.addColorStop(0, hexToRgba(liquid.wave, 0.3));
      waveGrad.addColorStop(0.5, hexToRgba(liquid.color, 0.85));
      waveGrad.addColorStop(1, hexToRgba(liquid.colorDark, 0.9));
      ctx.fillStyle = waveGrad;
      ctx.fill();

      // Wave highlight line
      ctx.beginPath();
      ctx.moveTo(tankX, liquidY);
      for (let x = tankX; x <= tankX + tankW; x += 3) {
        const relX = (x - tankX) / tankW;
        const y = liquidY
          + waveAmp * Math.sin(relX * Math.PI * 4 + time * 2)
          + waveAmp * 0.5 * Math.sin(relX * Math.PI * 6 - time * 1.5);
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = hexToRgba(liquid.color, 0.9);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Foam/shimmer effect
      ctx.beginPath();
      ctx.moveTo(tankX, liquidY + waveAmp * 0.3);
      for (let x = tankX; x <= tankX + tankW; x += 4) {
        const relX = (x - tankX) / tankW;
        const y = liquidY
          + waveAmp * 0.3 * Math.sin(relX * Math.PI * 6 + time * 2.5);
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = hexToRgba('#ffffff', 0.2);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Tank interior shine
    const shineGrad = ctx.createLinearGradient(tankX, tankY, tankX + tankW * 0.3, tankY);
    shineGrad.addColorStop(0, 'rgba(255,255,255,0.04)');
    shineGrad.addColorStop(0.5, 'rgba(255,255,255,0.01)');
    shineGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shineGrad;
    ctx.fillRect(tankX, tankY, tankW, tankH);

    ctx.restore();
  }

  // ---- Scale markings ----
  const scaleX = tankX + tankW + 8;
  const numMarks = 5;
  ctx.font = '10px JetBrains Mono, monospace';
  ctx.textAlign = 'left';
  for (let i = 0; i <= numMarks; i++) {
    const pct = (numMarks - i) / numMarks;
    const y = tankY + i * (tankH / numMarks);
    ctx.strokeStyle = isDark ? 'rgba(0,212,255,0.2)' : 'rgba(0,100,200,0.2)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(tankX - 5, y);
    ctx.lineTo(tankX, y);
    ctx.stroke();
    ctx.fillStyle = isDark ? 'rgba(77,106,138,0.7)' : 'rgba(58,84,114,0.7)';
    ctx.fillText(`${(pct * 100).toFixed(0)}%`, tankX - 28, y + 4);
  }

  // ---- Draw tank border ----
  ctx.strokeStyle = isDark ? 'rgba(0, 212, 255, 0.3)' : 'rgba(0, 100, 200, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(tankX, tankY, tankW, tankH);

  // Inner shadow top
  const topShadow = ctx.createLinearGradient(tankX, tankY, tankX, tankY + 20);
  topShadow.addColorStop(0, 'rgba(0,0,0,0.3)');
  topShadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(tankX, tankY, tankW, 20);

  // ---- Draw elliptical end caps ----
  drawEndCap(ctx, tankX, tankY + capR, capR, tankH, liquid, fillFraction, isDark, 'left');
  drawEndCap(ctx, tankX + tankW, tankY + capR, capR, tankH, liquid, fillFraction, isDark, 'right');

  // ---- Height indicator line ----
  if (fillFraction > 0.02 && fillFraction < 0.99) {
    const indicatorY = tankY + tankH - fillFraction * tankH;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = isDark ? 'rgba(0, 212, 255, 0.4)' : 'rgba(0, 100, 200, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tankX - 15, indicatorY);
    ctx.lineTo(tankX, indicatorY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Height label
    ctx.fillStyle = isDark ? 'rgba(0,212,255,0.8)' : 'rgba(0,100,200,0.8)';
    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('h', tankX - 18, indicatorY + 4);
    ctx.textAlign = 'left';
  }

  // ---- Fill percentage text in center ----
  const pctText = `${(fillFraction * 100).toFixed(1)}%`;
  const cx = tankX + tankW / 2;
  const cy = tankY + tankH / 2;
  ctx.font = 'bold 28px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fillFraction > 0.5
    ? 'rgba(255,255,255,0.9)'
    : (isDark ? 'rgba(232,244,253,0.6)' : 'rgba(15,30,53,0.5)');
  ctx.fillText(pctText, cx, cy);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
}

function drawEndCap(ctx, centerX, centerY, ry, tankH, liquid, fillFraction, isDark, side) {
  const rx = 34;

  // Draw full end cap background
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, rx, ry, 0, 0, 2 * Math.PI);

  const capBg = isDark
    ? 'rgba(8, 18, 36, 0.95)'
    : 'rgba(200, 220, 240, 0.95)';
  ctx.fillStyle = capBg;
  ctx.fill();

  // Draw liquid portion
  if (fillFraction > 0) {
    const liquidTop = centerY - ry + (1 - fillFraction) * tankH;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(centerX, centerY, rx, ry, 0, 0, 2 * Math.PI);
    ctx.clip();

    const liqGrad = ctx.createLinearGradient(centerX - rx, liquidTop, centerX - rx, centerY + ry);
    liqGrad.addColorStop(0, hexToRgba(liquid.color, 0.7));
    liqGrad.addColorStop(1, hexToRgba(liquid.colorDark, 0.9));

    ctx.fillStyle = liqGrad;
    ctx.fillRect(centerX - rx, liquidTop, rx * 2, (centerY + ry) - liquidTop + 2);
    ctx.restore();
  }

  // Cap border
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, rx, ry, 0, 0, 2 * Math.PI);
  ctx.strokeStyle = isDark ? 'rgba(0, 212, 255, 0.35)' : 'rgba(0, 100, 200, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cap shine
  const shineGrad = ctx.createRadialGradient(
    centerX - rx * 0.3, centerY - ry * 0.3, 0,
    centerX, centerY, rx
  );
  shineGrad.addColorStop(0, 'rgba(255,255,255,0.1)');
  shineGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, rx, ry, 0, 0, 2 * Math.PI);
  ctx.fillStyle = shineGrad;
  ctx.fill();
}

// ---- Hex to RGBA ----
function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ---- Animate Tank Fill ----
let tankWaveTimer = null;

function animateTankFill() {
  if (tankAnimationFrame) {
    cancelAnimationFrame(tankAnimationFrame);
    tankAnimationFrame = null;
  }

  function step() {
    const diff = targetFillFraction - currentFillFraction;
    if (Math.abs(diff) > 0.001) {
      currentFillFraction += diff * 0.08;
      drawTank(currentFillFraction);
      tankAnimationFrame = requestAnimationFrame(step);
    } else {
      currentFillFraction = targetFillFraction;
      drawTank(currentFillFraction);
      // Continue wave animation if there's liquid
      startWaveAnimation();
    }
  }

  tankAnimationFrame = requestAnimationFrame(step);
}

function startWaveAnimation() {
  if (tankWaveTimer) clearInterval(tankWaveTimer);
  if (currentFillFraction > 0.02 && currentFillFraction < 0.99) {
    tankWaveTimer = setInterval(() => {
      drawTank(currentFillFraction);
    }, 50);
  }
}

function redrawTank() {
  drawTank(currentFillFraction);
}

// ============================================================
// LOCAL STORAGE — HISTORY
// ============================================================

const HISTORY_KEY = 'tva-history';

function saveToHistory(result) {
  const history = getHistory();
  const entry = {
    id: Date.now(),
    timestamp: result.timestamp,
    liquidType: result.liquidType,
    liquidName: LIQUIDS[result.liquidType]?.name || result.liquidType,
    L: result.L,
    D: result.D,
    volLiters: result.volLiters,
    h: result.h,
    fillPercent: Math.min(100, (result.volLiters / (result.Vmax * 1000)) * 100),
    iterations: result.iterations.length,
    converged: result.converged,
  };
  history.unshift(entry); // newest first
  // Keep max 100 entries
  if (history.length > 100) history.pop();
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

function loadHistoryTable() {
  const history = getHistory();
  renderHistoryTable(history);
}

function renderHistoryTable(history) {
  const tbody = document.getElementById('history-tbody');
  const emptyState = document.getElementById('history-empty');

  if (!tbody) return;
  tbody.innerHTML = '';

  if (history.length === 0) {
    emptyState?.classList.remove('hidden');
    return;
  }

  emptyState?.classList.add('hidden');

  history.forEach((entry, idx) => {
    const row = document.createElement('tr');
    const date = new Date(entry.timestamp);
    const dateStr = date.toLocaleString('id-ID', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit'
    });
    const liquid = LIQUIDS[entry.liquidType] || {};
    const fillColor = entry.fillPercent > 80
      ? 'var(--accent-green)' : entry.fillPercent > 40
      ? 'var(--accent-cyan)' : 'var(--accent-amber)';

    row.innerHTML = `
      <td><span style="color:var(--text-muted)">${idx + 1}</span></td>
      <td style="color:var(--text-secondary)">${dateStr}</td>
      <td>
        <span style="display:flex;align-items:center;gap:6px">
          <span style="width:10px;height:10px;border-radius:50%;background:${liquid.color || '#aaa'};flex-shrink:0"></span>
          ${entry.liquidName || entry.liquidType}
        </span>
      </td>
      <td>${entry.L.toFixed(2)}</td>
      <td>${entry.D.toFixed(2)}</td>
      <td>${entry.volLiters.toFixed(2)}</td>
      <td style="color:var(--accent-cyan);font-weight:700">${entry.h.toFixed(4)}</td>
      <td>
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="width:60px;height:6px;background:rgba(0,212,255,0.1);border-radius:3px;overflow:hidden;">
            <div style="width:${Math.min(100, entry.fillPercent).toFixed(1)}%;height:100%;background:${fillColor};border-radius:3px;transition:width 0.5s ease"></div>
          </div>
          <span style="font-size:0.78rem;color:${fillColor}">${entry.fillPercent.toFixed(1)}%</span>
        </div>
      </td>
      <td>${entry.iterations}</td>
      <td>
        <button class="history-action-btn" onclick="reloadEntry(${entry.id})" title="Muat ulang">↩</button>
        <button class="history-action-btn delete" onclick="deleteEntry(${entry.id})" title="Hapus">✕</button>
      </td>
    `;
    tbody.appendChild(row);
  });
}

function filterHistory() {
  const search = (document.getElementById('history-search')?.value || '').toLowerCase();
  const filter = document.getElementById('history-filter')?.value || '';
  let history = getHistory();

  if (filter) {
    history = history.filter(e => e.liquidType === filter);
  }

  if (search) {
    history = history.filter(e =>
      (e.liquidName || '').toLowerCase().includes(search) ||
      String(e.L).includes(search) ||
      String(e.D).includes(search) ||
      String(e.volLiters).includes(search) ||
      String(e.h).includes(search)
    );
  }

  renderHistoryTable(history);
}

function deleteEntry(id) {
  let history = getHistory();
  history = history.filter(e => e.id !== id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  loadHistoryTable();
  showToast('Entri dihapus', 'info');
}

function reloadEntry(id) {
  const history = getHistory();
  const entry = history.find(e => e.id === id);
  if (!entry) return;

  // Populate form
  document.getElementById('liquid-type').value = entry.liquidType;
  document.getElementById('tank-length').value = entry.L;
  document.getElementById('tank-diameter').value = entry.D;
  document.getElementById('liquid-volume').value = entry.volLiters;
  updateLiquidColor(entry.liquidType);
  syncSliderFromVolume();

  // Navigate to calculator
  navigateTo('calculator');
  showToast('Data berhasil dimuat ke kalkulator', 'info');
}

function clearHistory() {
  if (confirm('Hapus semua riwayat perhitungan?')) {
    localStorage.removeItem(HISTORY_KEY);
    loadHistoryTable();
    showToast('Semua riwayat dihapus', 'warning');
  }
}

function exportCSV() {
  const history = getHistory();
  if (history.length === 0) {
    showToast('Tidak ada data untuk diekspor', 'warning');
    return;
  }

  const headers = ['No', 'Tanggal', 'Jenis Cairan', 'Panjang (m)', 'Diameter (m)', 'Volume (L)', 'Tinggi (m)', 'Pengisian (%)', 'Iterasi', 'Konvergen'];
  const rows = history.map((e, i) => {
    const date = new Date(e.timestamp).toLocaleString('id-ID');
    return [
      i + 1, `"${date}"`, `"${e.liquidName}"`,
      e.L.toFixed(4), e.D.toFixed(4),
      e.volLiters.toFixed(4), e.h.toFixed(6),
      e.fillPercent.toFixed(2), e.iterations,
      e.converged ? 'Ya' : 'Tidak'
    ].join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `tank-volume-analyzer-${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast('Data berhasil diekspor ke CSV', 'success');
}

// ---- Load Case Study ----
function loadCaseStudy() {
  document.getElementById('liquid-type').value = 'solar';
  document.getElementById('tank-length').value = '6';
  document.getElementById('tank-diameter').value = '2';
  document.getElementById('liquid-volume').value = '8000';
  document.getElementById('tolerance').value = '0.0001';
  document.getElementById('max-iter').value = '50';
  updateLiquidColor('solar');
  syncSliderFromVolume();
  navigateTo('calculator');
  showToast('Studi kasus telah dimuat! Klik "Hitung Sekarang"', 'info');
}

// ============================================================
// TOAST NOTIFICATIONS
// ============================================================

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const icons = {
    success: '✅',
    error: '❌',
    warning: '⚠️',
    info: 'ℹ️',
  };

  toast.innerHTML = `
    <span style="font-size:1.1em">${icons[type] || '🔔'}</span>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  // Auto remove
  setTimeout(() => {
    toast.classList.add('toast-exit');
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 300);
  }, 3500);
}

// ---- Loading ----
function showLoading() {
  document.getElementById('loading-overlay').classList.remove('hidden');
  document.getElementById('calculate-btn').disabled = true;
}

function hideLoading() {
  document.getElementById('loading-overlay').classList.add('hidden');
  document.getElementById('calculate-btn').disabled = false;
}

// ============================================================
// INITIALIZATION
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  // Init theme
  initTheme();

  // Load calculation counter from storage
  calculationCounter = parseInt(localStorage.getItem('tva-calc-count') || '0');
  const statCalcs = document.getElementById('stat-calcs');
  if (statCalcs) statCalcs.textContent = calculationCounter;

  // Initial tank draw
  drawTank(0);
  startWaveAnimation();

  // Set initial liquid indicator
  updateLiquidColor('air');

  // Load history count
  const history = getHistory();
  if (history.length > 0) {
    calculationCounter = Math.max(calculationCounter, history.length);
    if (statCalcs) statCalcs.textContent = calculationCounter;
  }

  // Canvas resize handler
  window.addEventListener('resize', () => {
    resizeCanvas();
    redrawTank();
  });
  resizeCanvas();

  // Close mobile sidebar when clicking outside
  document.addEventListener('click', (e) => {
    const sidebar = document.getElementById('sidebar');
    const menuBtn = document.getElementById('mobile-menu-btn');
    if (
      sidebar.classList.contains('mobile-open') &&
      !sidebar.contains(e.target) &&
      !menuBtn.contains(e.target)
    ) {
      sidebar.classList.remove('mobile-open');
    }
  });

  // Welcome toast
  setTimeout(() => {
    showToast('Selamat datang di Tank Volume Analyzer!', 'info');
  }, 800);

  // Save calc counter on unload
  window.addEventListener('beforeunload', () => {
    localStorage.setItem('tva-calc-count', calculationCounter);
  });
});

function resizeCanvas() {
  const canvas = document.getElementById('tank-canvas');
  if (!canvas) return;
  const container = canvas.parentElement;
  if (!container) return;

  const containerW = container.clientWidth - 48;
  const aspect = 600 / 320;
  canvas.width = Math.max(300, containerW);
  canvas.height = Math.max(160, containerW / aspect);
}
