const API = '/api';
const $ = (selector, root = document) => root.querySelector(selector);
const money = (value) => `${Number(value || 0).toLocaleString('vi-VN')}₫`;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
function resolveProductImage(raw) {
  const source = String(raw ?? '').trim();
  if (!source) return '';
  if (/^https?:\/\//i.test(source)) return source;
  const origin = API.replace(/\/api\/?$/i, '');
  try { return new URL(source.replace(/^\/+/, ''), `${origin}/`).href; }
  catch { return ''; }
}
function productImageList(value) {
  return String(value ?? '').split('|').map((s) => s.trim()).filter(Boolean).map(resolveProductImage).filter(Boolean);
}
function productImageUrl(value) {
  return resolveProductImage(String(value ?? '').split('|')[0]);
}
function productImageMarkup(value, alt, variant = 'thumb') {
  const source = productImageUrl(value);
  return `<div class="admin-image-widget admin-image-${variant}">${source ? `<img src="${esc(source)}" alt="${esc(alt || 'Ảnh sản phẩm')}" loading="lazy" data-admin-product-image>` : ''}<span class="admin-image-fallback" ${source ? 'hidden' : ''}>${source ? 'Không tải được ảnh' : 'Chưa có ảnh'}</span></div>`;
}
function bindProductImageFallbacks(root) {
  root.querySelectorAll('[data-admin-product-image]').forEach((img) => img.addEventListener('error', () => {
    img.hidden = true;
    const fallback = img.parentElement.querySelector('.admin-image-fallback');
    if (fallback) fallback.hidden = false;
  }, { once: true }));
}
let activeView = 'overview';
let productSearchSequence = 0;
let cachedCategories = [];
let adminCategoryTree = [];
let adminCategorySearch = '';
let activeAdminCategorySuggestion = -1;
let adminCategorySuggestionsOpen = false;
let adminCategorySearchApplied = false;
const expandedAdminCategories = new Set();
let adminProfile = null;
let selectedMonth = '';
let toastTimer;

function token() { return localStorage.getItem('fg_token') || ''; }
async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token()}`, ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) throw new Error(body.message || 'Không thể tải dữ liệu.');
  return body.data;
}
function toast(message) { window.alert(String(message ?? '')); }
function setAuthState(isAdmin, name = '') {
  $('#admin-shell').hidden = !isAdmin;
  if (name) $('#admin-user-name').textContent = name;
}
function fmtDate(value) { return value ? new Date(value).toLocaleDateString('vi-VN') : '—'; }
function statusClass(status) { return status === 'Đã hủy' ? 'cancel' : ['Đang xử lý','Chờ xác nhận'].includes(status) ? 'pending' : ''; }
function table(headers, rows, empty = 'Chưa có dữ liệu.') { return `<div class="table-wrap"><table class="admin-table"><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${headers.length}" class="empty">${empty}</td></tr>`}</tbody></table></div>`; }
function openModal(title, content) {
  let modal = $('#admin-modal');
  if (!modal) { modal = document.createElement('div'); modal.id = 'admin-modal'; modal.className = 'admin-modal'; modal.hidden = true; document.body.append(modal); }
  modal.innerHTML = `<section class="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title"><div class="admin-modal-head"><h2 id="admin-modal-title">${title}</h2><button type="button" data-close-modal aria-label="Đóng">×</button></div>${content}</section>`;
  modal.hidden = false;
  modal.onclick = (event) => { if (event.target === modal || event.target.closest('[data-close-modal]')) modal.hidden = true; };
  modal.querySelector('input')?.focus();
  return modal;
}
function setView(view) {
  activeView = view;
  const names = { overview:'Tổng quan',products:'Sản phẩm',categories:'Danh mục',orders:'Đơn hàng',customers:'Khách hàng',coupons:'Mã giảm giá',errors:'Nhật ký lỗi',settings:'Cài đặt' };
  $('#admin-title').textContent = names[view] || names.overview;
  $('#admin-nav').querySelectorAll('[data-view]').forEach((button) => button.classList.toggle('is-active', button.dataset.view === view));
  loadView(view);
}
async function renderOverview(month = selectedMonth) {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const queryMonth = month || currentMonth;
  const data = await api(`/admin/summary?month=${encodeURIComponent(queryMonth)}`);
  const activeMonth = data.selectedMonth || queryMonth;
  selectedMonth = activeMonth;
  const [mYear, mNum] = activeMonth.split('-');
  const monthLabel = `${mNum}/${mYear}`;
  const isCurrentMonth = activeMonth === currentMonth;
  const monthSub = isCurrentMonth ? `Tính đến hiện tại (${fmtDate(now)})` : `Dữ liệu tháng ${monthLabel}`;
  const emptyChartMsg = `<div class="empty">Chưa có dữ liệu doanh thu trong tháng ${monthLabel}.</div>`;
  const labels = data.doanhThuTheoNgay || [];
  const max = Math.max(1, ...labels.map((x) => Number(x.DoanhThu)));
  const total14 = labels.reduce((sum, x) => sum + Number(x.DoanhThu || 0), 0);
  const peakValue = labels.reduce((m, x) => Math.max(m, Number(x.DoanhThu || 0)), 0);
  const shortMoney = (v) => {
    const n = Number(v || 0);
    if (n >= 1000000) return `${(n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1)}tr`;
    if (n >= 1000) return `${Math.round(n / 1000)}k`;
    return `${n}₫`;
  };
  const yTicks = [1, 0.75, 0.5, 0.25, 0].map((r) => `<span>${shortMoney(Math.round(max * r))}</span>`).join('');
  const barStep = labels.length > 10 ? Math.ceil(labels.length / 6) : 1;
  const bars = labels.map((x, idx) => {
    const val = Number(x.DoanhThu || 0);
    const pct = Math.max(4, (val / max) * 100);
    const isPeak = peakValue > 0 && val === peakValue;
    const showLabel = idx === 0 || idx === labels.length - 1 || (idx % barStep === 0 && labels.length - 1 - idx >= Math.ceil(barStep / 2));
    const dateLabel = showLabel ? new Date(x.Ngay).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit'}) : '&nbsp;';
    return `<div class="chart-day${isPeak ? ' is-peak' : ''}"><div class="chart-bar-wrap"><span class="chart-tooltip"><b>${fmtDate(x.Ngay)}</b><small>${money(val)}</small></span><i style="height:${pct}%"></i></div><small>${dateLabel}</small></div>`;
  }).join('');
  const wW = 880, wH = 220, padX = 24, padTop = 22, padBot = 16, plotW = wW - padX * 2, plotH = wH - padTop - padBot;
  const wavePts = labels.map((x, idx) => {
    const val = Number(x.DoanhThu || 0);
    const px = labels.length <= 1 ? wW / 2 : padX + (idx / (labels.length - 1)) * plotW;
    const py = padTop + (1 - val / max) * plotH;
    return { x: px, y: py, val, ngay: x.Ngay, isPeak: peakValue > 0 && val === peakValue };
  });
  let waveLine = '';
  let waveArea = '';
  if (wavePts.length) {
    waveLine = `M ${wavePts[0].x.toFixed(1)} ${wavePts[0].y.toFixed(1)}`;
    for (let i = 1; i < wavePts.length; i += 1) {
      const prev = wavePts[i - 1], curr = wavePts[i], cx = ((prev.x + curr.x) / 2).toFixed(1);
      waveLine += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    const baseLine = (padTop + plotH).toFixed(1);
    waveArea = `${waveLine} L ${wavePts[wavePts.length - 1].x.toFixed(1)} ${baseLine} L ${wavePts[0].x.toFixed(1)} ${baseLine} Z`;
  }
  const avg14 = labels.length ? Math.round(total14 / labels.length) : 0;
  const avgY = (padTop + (1 - avg14 / max) * plotH).toFixed(1);
  const waveGrid = [0, 0.25, 0.5, 0.75, 1].map((r) => {
    const gy = (padTop + r * plotH).toFixed(1);
    return `<line x1="${padX}" y1="${gy}" x2="${wW - padX}" y2="${gy}" class="wave-grid-line" />`;
  }).join('');
  const waveAvgLine = labels.length ? `<line x1="${padX}" y1="${avgY}" x2="${wW - padX}" y2="${avgY}" class="wave-avg-line"/><text x="${wW - padX - 4}" y="${Math.max(14, Number(avgY) - 6)}" text-anchor="end" class="wave-avg-label">TB: ${shortMoney(avg14)}</text>` : '';
  const waveDots = wavePts.map((pt) => `<g class="wave-point${pt.isPeak ? ' is-peak' : ''}" data-wave-date="${fmtDate(pt.ngay)}" data-wave-val="${money(pt.val)}" data-wave-x="${((pt.x / wW) * 100).toFixed(2)}" data-wave-y="${((pt.y / wH) * 100).toFixed(2)}"><line x1="${pt.x.toFixed(1)}" y1="${padTop}" x2="${pt.x.toFixed(1)}" y2="${padTop + plotH}" class="wave-guide"/><circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="15" class="wave-hit"/><circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${pt.isPeak ? 5.5 : 4}" class="wave-dot"/></g>`).join('');
  const waveStep = labels.length > 12 ? Math.ceil(labels.length / 8) : 1;
  const waveDates = labels
    .filter((_, idx) => idx === 0 || idx === labels.length - 1 || (idx % waveStep === 0 && labels.length - 1 - idx >= Math.ceil(waveStep / 2)))
    .map((x) => `<span>${new Date(x.Ngay).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit'})}</span>`)
    .join('');
  const orders = await api('/admin/orders');
  const statusPalette = { 'Đã giao': '#1f4433', 'Đang giao': '#c29b53', 'Đang xử lý': '#5a8f6d', 'Đã xác nhận': '#7c9a87', 'Chờ xác nhận': '#d6b46f', 'Đã hủy': '#b04439' };
  const breakdownRows = Array.isArray(data.coCauDonHang) ? data.coCauDonHang : [];
  const totalOrdersSample = breakdownRows.reduce((sum, item) => sum + Number(item.SoLuong || 0), 0);
  const pieItems = breakdownRows.map((item) => {
    const count = Number(item.SoLuong || 0);
    const label = item.TrangThai || 'Khác';
    return {
      label,
      count,
      pct: totalOrdersSample ? Math.round((count / totalOrdersSample) * 100) : 0,
      color: statusPalette[label] || '#7c8b82'
    };
  });
  const pieR = 76, pieInnerR = 50;
  let pieAngle = -Math.PI / 2;
  const pieSegments = pieItems.length === 1
    ? `<circle cx="90" cy="90" r="63" fill="none" stroke="${pieItems[0].color}" stroke-width="26" class="pie-segment"><title>${esc(pieItems[0].label)}: ${pieItems[0].count} đơn (100%)</title></circle>`
    : pieItems.map((item) => {
        const slice = totalOrdersSample ? (item.count / totalOrdersSample) * Math.PI * 2 : 0;
        const a0 = pieAngle;
        const a1 = pieAngle + slice;
        pieAngle = a1;
        const largeArc = slice > Math.PI ? 1 : 0;
        const x1 = (90 + pieR * Math.cos(a0)).toFixed(2), y1 = (90 + pieR * Math.sin(a0)).toFixed(2);
        const x2 = (90 + pieR * Math.cos(a1)).toFixed(2), y2 = (90 + pieR * Math.sin(a1)).toFixed(2);
        const x3 = (90 + pieInnerR * Math.cos(a1)).toFixed(2), y3 = (90 + pieInnerR * Math.sin(a1)).toFixed(2);
        const x4 = (90 + pieInnerR * Math.cos(a0)).toFixed(2), y4 = (90 + pieInnerR * Math.sin(a0)).toFixed(2);
        const d = `M ${x1} ${y1} A ${pieR} ${pieR} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${pieInnerR} ${pieInnerR} 0 ${largeArc} 0 ${x4} ${y4} Z`;
        return `<path d="${d}" fill="${item.color}" stroke="#ffffff" stroke-width="2" stroke-linejoin="round" class="pie-segment"><title>${esc(item.label)}: ${item.count} đơn (${item.pct}%)</title></path>`;
      }).join('');
  const pieLegend = pieItems.map((item) => `<div class="pie-legend-item"><span class="pie-swatch" style="background:${item.color}"></span><span class="pie-label">${esc(item.label)}</span><strong class="pie-count">${item.count}</strong><small class="pie-pct">${item.pct}%</small></div>`).join('');
  const recent = orders.slice(0, 6).map((order) => `<tr><td><b>#${order.MaDH}</b><small>${fmtDate(order.ThoiGianDat)}</small></td><td>${esc(order.TenKhachHang)}</td><td>${money(order.TongTien)}</td><td><span class="status-pill ${statusClass(order.TT_GiaoHang)}">${esc(order.TT_GiaoHang)}</span></td></tr>`).join('');
  $('#admin-content').innerHTML = `<div class="stats-grid"><button type="button" class="stat-card stat-card-link" data-go="orders" title="Xem chi tiết doanh thu &amp; đơn hàng"><div class="stat-card-top"><span>Doanh thu · Tháng ${monthLabel}</span><span class="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></span></div><strong>${money(data.DoanhThuThang ?? data.DoanhThu30Ngay)}</strong><div class="stat-card-foot"><small>${monthSub}</small><span class="stat-arrow" aria-hidden="true">→</span></div></button><button type="button" class="stat-card stat-card-link" data-go="orders" title="Đi tới quản lý đơn hàng"><div class="stat-card-top"><span>Đơn hàng</span><span class="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg></span></div><strong>${Number(data.TongDonHang).toLocaleString('vi-VN')}</strong><div class="stat-card-foot"><small>${Number(data.DonChoXuLy).toLocaleString('vi-VN')} đơn cần xử lý</small><span class="stat-arrow" aria-hidden="true">→</span></div></button><button type="button" class="stat-card stat-card-link" data-go="products" title="Đi tới quản lý sản phẩm"><div class="stat-card-top"><span>Sản phẩm</span><span class="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg></span></div><strong>${Number(data.TongSanPham).toLocaleString('vi-VN')}</strong><div class="stat-card-foot"><small>Trong danh mục cửa hàng</small><span class="stat-arrow" aria-hidden="true">→</span></div></button><button type="button" class="stat-card stat-card-link" data-go="customers" title="Đi tới quản lý khách hàng"><div class="stat-card-top"><span>Khách hàng</span><span class="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span></div><strong>${Number(data.TongKhachHang).toLocaleString('vi-VN')}</strong><div class="stat-card-foot"><small>Tài khoản khách đã đăng ký</small><span class="stat-arrow" aria-hidden="true">→</span></div></button></div><div class="dashboard-grid"><section class="panel"><div class="panel-head"><div><h2>Doanh thu tháng ${monthLabel}</h2><p>${monthSub}</p></div><div class="chart-head-tools"><label class="month-picker-wrap" aria-label="Chọn tháng xem doanh thu"><input type="month" id="overview-month-picker" class="month-picker" value="${esc(activeMonth)}" max="${esc(currentMonth)}"></label><div class="chart-summary"><span>Tổng tháng: <b>${money(total14)}</b></span><span>Cao nhất: <b>${money(peakValue)}</b></span></div></div></div>${labels.length ? `<div class="chart-shell"><div class="chart-yaxis" aria-hidden="true">${yTicks}</div><div class="chart-plot"><div class="chart-bars">${bars}</div></div></div>` : emptyChartMsg}</section><section class="panel"><div class="panel-head"><div><h2>Cơ cấu đơn · Tháng ${monthLabel}</h2><p>Phân bổ theo trạng thái giao hàng</p></div><button class="button" data-go="orders">Chi tiết</button></div>${totalOrdersSample ? `<div class="pie-layout"><div class="pie-wrap"><svg viewBox="0 0 180 180" class="pie-svg" role="img" aria-label="Biểu đồ quạt cơ cấu đơn hàng tháng ${monthLabel}"><circle cx="90" cy="90" r="63" fill="none" stroke="#f0ece3" stroke-width="26"/>${pieSegments}</svg><div class="pie-center"><strong>${totalOrdersSample}</strong><small>Đơn hàng</small></div></div><div class="pie-legend">${pieLegend}</div></div>` : `<div class="empty">Chưa có đơn hàng trong tháng ${monthLabel}.</div>`}</section><section class="panel panel-wide"><div class="panel-head"><div><h2>Xu hướng doanh thu · Tháng ${monthLabel}</h2><p>${isCurrentMonth ? 'Biến động doanh thu từ đầu tháng đến hiện tại' : `Biến động doanh thu trong tháng ${monthLabel}`}</p></div><div class="chart-summary"><span>Trung bình/ngày có đơn: <b>${money(avg14)}</b></span><span>Đỉnh sóng: <b>${money(peakValue)}</b></span></div></div>${labels.length ? `<div class="wave-shell"><div class="chart-yaxis" aria-hidden="true">${yTicks}</div><div class="wave-plot"><div class="wave-stage"><div class="wave-hover-tip" id="wave-hover-tip" hidden></div><svg viewBox="0 0 ${wW} ${wH}" class="wave-svg" role="img" aria-label="Biểu đồ sóng doanh thu tháng ${monthLabel}"><defs><linearGradient id="fgWaveFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1f4433" stop-opacity="0.26"/><stop offset="55%" stop-color="#c29b53" stop-opacity="0.11"/><stop offset="100%" stop-color="#c29b53" stop-opacity="0.01"/></linearGradient></defs>${waveGrid}${waveAvgLine}<path d="${waveArea}" fill="url(#fgWaveFill)"/><path d="${waveLine}" fill="none" class="wave-stroke"/>${waveDots}</svg></div><div class="wave-xlabels">${waveDates}</div></div></div>` : emptyChartMsg}</section><section class="panel panel-wide"><div class="panel-head"><div><h2>Đơn mới nhất</h2><p>Cập nhật trực tiếp từ hệ thống</p></div><button class="button" data-go="orders">Xem đơn hàng</button></div>${table(['Mã đơn','Khách hàng','Tổng tiền','Trạng thái'],recent)}</section></div>`;
  $('#overview-month-picker')?.addEventListener('change', (event) => {
    selectedMonth = event.target.value || currentMonth;
    renderOverview(selectedMonth).catch((error) => toast(error.message));
  });
  const waveTip = $('#wave-hover-tip');
  if (waveTip) {
    $('#admin-content').querySelectorAll('.wave-point').forEach((pt) => {
      pt.addEventListener('mouseenter', () => {
        waveTip.innerHTML = `<b>${esc(pt.dataset.waveDate)}</b><span>${esc(pt.dataset.waveVal)}</span>`;
        waveTip.style.left = `${pt.dataset.waveX}%`;
        waveTip.style.top = `${pt.dataset.waveY}%`;
        waveTip.hidden = false;
      });
      pt.addEventListener('mouseleave', () => { waveTip.hidden = true; });
    });
  }
}
async function getCategories() { if (!cachedCategories.length) cachedCategories = await api('/products/categories'); return cachedCategories; }
async function renderCategories() {
  adminCategoryTree = await api('/admin/categories');
  renderAdminCategoryRows();
}
function renderAdminCategoryRows() {
  const normalize = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi-VN');
  const query = normalize(adminCategorySearch.trim());
  const filterQuery = adminCategorySearchApplied ? query : '';
  const parents = adminCategoryTree;
  const rows = parents.flatMap((parent) => {
    const parentText = normalize(`${parent.TenLoaiCha} ${parent.MaLoaiCha}`);
    const parentMatches = !filterQuery || parentText.includes(filterQuery);
    const matchingChildren = parent.subCategories.filter((child) => normalize(`${child.TenLoai} ${child.MaLoai}`).includes(filterQuery));
    if (!parentMatches && !matchingChildren.length) return [];
    const expanded = expandedAdminCategories.has(parent.MaLoaiCha) || Boolean(filterQuery && matchingChildren.length);
    const parentRow = `<tr class="admin-category-parent-row"><td><button type="button" class="admin-category-parent-trigger" data-toggle-category="${parent.MaLoaiCha}" aria-expanded="${expanded}" aria-label="${expanded ? 'Thu gọn' : 'Mở'} danh mục con của ${esc(parent.TenLoaiCha)}"><b>${esc(parent.TenLoaiCha)}</b><small>#${parent.MaLoaiCha} · Danh mục cha</small></button></td><td>Danh mục cha</td><td>${parent.subCategories.length} danh mục con</td><td><div class="admin-row-actions"><button class="button" data-add-child="${parent.MaLoaiCha}">＋ Danh mục con</button><button class="button" data-edit-parent="${parent.MaLoaiCha}">Sửa</button><button class="button button-danger" data-delete-parent="${parent.MaLoaiCha}">Xóa</button></div></td></tr>`;
    const visibleChildren = parentMatches && !filterQuery ? parent.subCategories : (parentMatches ? parent.subCategories : matchingChildren);
    const childRows = expanded ? visibleChildren.map((child) => `<tr class="admin-category-child-row"><td><b>${esc(child.TenLoai)}</b><small>#${child.MaLoai} · ${esc(parent.TenLoaiCha)}</small></td><td>Danh mục con</td><td>${Number(child.SoSanPham)} sản phẩm</td><td><div class="admin-row-actions"><button class="button" data-view-child="${child.MaLoai}">Xem</button><button class="button" data-edit-child="${child.MaLoai}">Sửa</button><button class="button button-danger" data-delete-child="${child.MaLoai}" ${Number(child.SoSanPham) ? 'title="Không thể xóa khi còn sản phẩm thuộc danh mục"' : ''}>Xóa</button></div></td></tr>`) : [];
    return [parentRow, ...childRows];
  }).join('');
  const suggestions = query ? parents.flatMap((parent) => {
    const parentMatch = normalize(`${parent.TenLoaiCha} ${parent.MaLoaiCha}`).includes(query);
    const parentSuggestion = parentMatch ? [{ kind: 'parent', id: parent.MaLoaiCha, name: parent.TenLoaiCha, detail: `Danh mục cha · #${parent.MaLoaiCha}` }] : [];
    const childSuggestions = parent.subCategories
      .filter((child) => normalize(`${child.TenLoai} ${child.MaLoai}`).includes(query))
      .map((child) => ({ kind: 'child', id: child.MaLoai, name: child.TenLoai, detail: `${parent.TenLoaiCha} · #${child.MaLoai}` }));
    return [...parentSuggestion, ...childSuggestions];
  }).slice(0, 8) : [];
  const showSuggestions = Boolean(query && adminCategorySuggestionsOpen);
  const suggestionMarkup = showSuggestions
    ? (suggestions.length
      ? suggestions.map((item, index) => `<button type="button" class="admin-product-suggestion" id="admin-category-option-${index}" role="option" aria-selected="${index === activeAdminCategorySuggestion}" data-category-suggestion="${item.kind}" data-category-id="${item.id}"><span class="admin-product-suggestion-name">${esc(item.name)}</span><span class="admin-product-suggestion-meta">${esc(item.detail)}</span></button>`).join('')
      : '<p class="admin-product-suggestions-empty">Không tìm thấy danh mục phù hợp.</p>')
    : '';
  $('#admin-content').innerHTML = `<div class="toolbar admin-category-toolbar"><div class="admin-category-search-wrap"><label class="admin-category-search-label" for="admin-category-search">Tìm danh mục</label><div class="admin-category-search-control"><input id="admin-category-search" type="search" role="combobox" aria-autocomplete="list" aria-expanded="${showSuggestions}" aria-controls="admin-category-suggestions" placeholder="Nhập tên hoặc mã danh mục…" value="${esc(adminCategorySearch)}"><div class="admin-product-suggestions admin-category-suggestions" id="admin-category-suggestions" role="listbox" aria-label="Gợi ý danh mục" ${showSuggestions ? '' : 'hidden'}>${suggestionMarkup}</div></div></div><button class="button button-primary" id="add-category-parent">＋ Thêm danh mục cha</button></div>${table(['Danh mục','Cấp','Liên kết','Thao tác'], rows, filterQuery ? 'Không tìm thấy danh mục phù hợp.' : 'Chưa có danh mục.')}`;
  $('#admin-category-search').addEventListener('input', (event) => { const cursor = event.target.selectionStart; adminCategorySearch = event.target.value; activeAdminCategorySuggestion = -1; adminCategorySuggestionsOpen = Boolean(adminCategorySearch.trim()); adminCategorySearchApplied = false; renderAdminCategoryRows(); const next = $('#admin-category-search'); next.focus({ preventScroll: true }); next.setSelectionRange(cursor, cursor); });
  $('#admin-category-search').addEventListener('keydown', (event) => {
    const options = [...$('#admin-category-suggestions').querySelectorAll('[data-category-suggestion]')];
    if (!options.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      activeAdminCategorySuggestion = activeAdminCategorySuggestion < 0
        ? (event.key === 'ArrowDown' ? 0 : options.length - 1)
        : (activeAdminCategorySuggestion + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      options.forEach((option, index) => option.setAttribute('aria-selected', String(index === activeAdminCategorySuggestion)));
      event.currentTarget.setAttribute('aria-activedescendant', options[activeAdminCategorySuggestion].id);
    } else if (event.key === 'Enter' && activeAdminCategorySuggestion >= 0) {
      event.preventDefault();
      options[activeAdminCategorySuggestion].click();
    } else if (event.key === 'Escape') {
      adminCategorySuggestionsOpen = false;
      $('#admin-category-suggestions').hidden = true;
      event.currentTarget.setAttribute('aria-expanded', 'false');
      event.currentTarget.removeAttribute('aria-activedescendant');
    }
  });
  $('#admin-content').querySelectorAll('[data-category-suggestion]').forEach((button) => button.onclick = () => {
    const id = Number(button.dataset.categoryId);
    const kind = button.dataset.categorySuggestion;
    const parent = parents.find((item) => kind === 'parent' ? Number(item.MaLoaiCha) === id : item.subCategories.some((child) => Number(child.MaLoai) === id));
    const category = kind === 'parent' ? parent : parent?.subCategories.find((child) => Number(child.MaLoai) === id);
    if (!category) return;
    adminCategorySearch = kind === 'parent' ? category.TenLoaiCha : category.TenLoai;
    activeAdminCategorySuggestion = -1;
    adminCategorySuggestionsOpen = false;
    adminCategorySearchApplied = true;
    renderAdminCategoryRows();
    const next = $('#admin-category-search');
    next.focus({ preventScroll: true });
    next.setSelectionRange(next.value.length, next.value.length);
  });
  $('#add-category-parent').onclick = () => editAdminCategory('parent', null, parents);
  $('#admin-content').querySelectorAll('[data-toggle-category]').forEach((button) => button.onclick = () => {
    const id = Number(button.dataset.toggleCategory);
    if (expandedAdminCategories.has(id)) expandedAdminCategories.delete(id); else expandedAdminCategories.add(id);
    renderAdminCategoryRows();
  });
  $('#admin-content').querySelectorAll('[data-add-child]').forEach((button) => button.onclick = () => editAdminCategory('child', null, parents, Number(button.dataset.addChild)));
  $('#admin-content').querySelectorAll('[data-edit-parent]').forEach((button) => button.onclick = () => editAdminCategory('parent', parents.find((item) => Number(item.MaLoaiCha) === Number(button.dataset.editParent)), parents));
  $('#admin-content').querySelectorAll('[data-edit-child]').forEach((button) => {
    const child = parents.flatMap((parent) => parent.subCategories).find((item) => Number(item.MaLoai) === Number(button.dataset.editChild));
    button.onclick = () => editAdminCategory('child', child, parents);
  });
  $('#admin-content').querySelectorAll('[data-view-child]').forEach((button) => button.onclick = () => {
    const child = parents.flatMap((parent) => parent.subCategories).find((item) => Number(item.MaLoai) === Number(button.dataset.viewChild));
    const parent = parents.find((item) => Number(item.MaLoaiCha) === Number(child?.MaLoaiCha));
    if (child && parent) viewAdminCategory(child, parent);
  });
  $('#admin-content').querySelectorAll('[data-delete-parent]').forEach((button) => button.onclick = async () => {
    if (!confirm('Xóa danh mục cha này? Danh mục cha chỉ xóa được khi không còn danh mục con.')) return;
    try { await api(`/admin/categories/parents/${button.dataset.deleteParent}`, { method: 'DELETE' }); cachedCategories = []; toast('Đã xóa danh mục cha.'); renderCategories(); }
    catch (error) { toast(error.message); }
  });
  $('#admin-content').querySelectorAll('[data-delete-child]').forEach((button) => button.onclick = async () => {
    if (!confirm('Xóa danh mục con này? Danh mục đang được sản phẩm sử dụng sẽ không thể xóa.')) return;
    try { await api(`/admin/categories/children/${button.dataset.deleteChild}`, { method: 'DELETE' }); cachedCategories = []; toast('Đã xóa danh mục con.'); renderCategories(); }
    catch (error) { toast(error.message); }
  });
}
async function viewAdminCategory(child, parent) {
  try {
    const products = await api(`/admin/categories/children/${child.MaLoai}/products`);
    openModal('Chi tiết danh mục con', `<div class="admin-category-detail"><p><b>${esc(child.TenLoai)}</b> <span>#${child.MaLoai}</span></p><p>Danh mục cha: ${esc(parent.TenLoaiCha)}</p><h3>Sản phẩm thuộc danh mục (${products.length})</h3>${table(['Mã sản phẩm','Tên sản phẩm','Giá bán'], products.map((product) => `<tr><td>#${product.MaSP}</td><td>${esc(product.TenSP)}</td><td>${money(product.DonGia)}</td></tr>`).join(''), 'Danh mục chưa có sản phẩm.')}</div>`);
  } catch (error) { toast(error.message); }
}
function editAdminCategory(kind, category, parents, defaultParentId = null) {
  const isParent = kind === 'parent';
  const title = category ? (isParent ? 'Sửa danh mục cha' : 'Sửa danh mục con') : (isParent ? 'Thêm danh mục cha' : 'Thêm danh mục con');
  const parentOptions = parents.map((parent) => `<option value="${parent.MaLoaiCha}" ${(Number(category?.MaLoaiCha || defaultParentId) === Number(parent.MaLoaiCha)) ? 'selected' : ''}>${esc(parent.TenLoaiCha)}</option>`).join('');
  const modal = openModal(title, `<form id="admin-category-form" class="admin-form">${isParent ? '' : `<label class="wide">Danh mục cha<select name="parentId" required><option value="">Chọn danh mục cha</option>${parentOptions}</select></label>`}<label class="wide">Tên danh mục<input name="name" maxlength="150" value="${esc(isParent ? category?.TenLoaiCha || '' : category?.TenLoai || '')}" required></label><div class="form-error wide" id="admin-category-error"></div><div class="admin-form-footer"><button class="button" type="button" data-close-modal>Hủy</button><button class="button button-primary" type="submit">Lưu danh mục</button></div></form>`);
  modal.querySelector('#admin-category-form').onsubmit = async (event) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    const endpoint = isParent ? 'parents' : 'children';
    const path = `/admin/categories/${endpoint}${category ? `/${isParent ? category.MaLoaiCha : category.MaLoai}` : ''}`;
    try {
      await api(path, { method: category ? 'PUT' : 'POST', body: JSON.stringify(form) });
      cachedCategories = [];
      modal.hidden = true;
      toast('Đã lưu danh mục.');
      renderCategories();
    } catch (error) { window.alert(error.message); }
  };
}
async function renderProducts(query = '') {
  const requestId = ++productSearchSequence;
  const previousInput = $('#admin-product-search');
  const restoreFocus = document.activeElement === previousInput;
  const selectionStart = restoreFocus ? previousInput.selectionStart : null;
  const selectionEnd = restoreFocus ? previousInput.selectionEnd : null;
  const [rows, categories] = await Promise.all([api(`/admin/products?q=${encodeURIComponent(query)}`), getCategories()]);
  if (requestId !== productSearchSequence) return;
  const lines = rows.map((p) => `<tr><td><b>${esc(p.TenSP)}</b><small>#${p.MaSP} · ${esc(p.TenLoai || '')}</small></td><td>${money(p.DonGia)}</td><td>${Number(p.TongTon)}</td><td>${productImageMarkup(p.HinhAnh, p.TenSP, 'thumb')}</td><td><div class="admin-row-actions"><button class="button button-icon" data-view-product="${p.MaSP}" title="Xem chi tiết sản phẩm" aria-label="Xem chi tiết sản phẩm"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg></button><button class="button" data-edit-product="${p.MaSP}">Sửa</button><button class="button button-danger" data-delete-product="${p.MaSP}">Xóa</button></div></td></tr>`).join('');
  $('#admin-content').innerHTML = `<div class="toolbar"><div class="admin-product-search-wrap"><label class="admin-product-search-label" for="admin-product-search">Tìm sản phẩm</label><input id="admin-product-search" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="admin-product-suggestions" placeholder="Nhập tên hoặc mã sản phẩm…" value="${esc(query)}"><div class="admin-product-suggestions" id="admin-product-suggestions" role="listbox" aria-label="Gợi ý sản phẩm" hidden></div></div><div class="toolbar-actions"><button class="button button-primary" id="add-product">＋ Thêm sản phẩm</button></div></div>${table(['Sản phẩm','Giá bán','Tồn kho','Ảnh đại diện','Thao tác'],lines,'Không tìm thấy sản phẩm phù hợp.')}`;
  bindProductImageFallbacks($('#admin-content'));
  const input = $('#admin-product-search');
  const suggestionBox = $('#admin-product-suggestions');
  let suggestionRows = [];
  let suggestionRequestId = 0;
  let activeSuggestion = -1;
  const applyProductSearch = (value) => {
    clearTimeout(window.adminSearchTimer);
    suggestionRequestId += 1;
    const searchQuery = String(value || '').trim();
    suggestionBox.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    renderProducts(searchQuery).then(() => {
      const nextInput = $('#admin-product-search');
      nextInput?.focus();
      nextInput?.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }).catch((e) => toast(e.message));
  };
  if (restoreFocus) {
    input.focus();
    if (selectionStart !== null && selectionEnd !== null) input.setSelectionRange(selectionStart, selectionEnd);
  }
  input.oninput = (event) => {
    const query = event.target.value.trim();
    activeSuggestion = -1;
    input.removeAttribute('aria-activedescendant');
    clearTimeout(window.adminSearchTimer);
    const requestId = ++suggestionRequestId;
    if (!query) {
      suggestionRows = [];
      suggestionBox.replaceChildren();
      suggestionBox.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      return;
    }
    window.adminSearchTimer = setTimeout(async () => {
      try {
        const results = await api(`/admin/products?q=${encodeURIComponent(query)}`);
        if (requestId !== suggestionRequestId || !input.isConnected || input.value.trim() !== query) return;
        suggestionRows = results.slice(0, 7);
        suggestionBox.innerHTML = suggestionRows.length
          ? suggestionRows.map((product, index) => `<button type="button" class="admin-product-suggestion" id="admin-product-option-${index}" role="option" aria-selected="false" data-suggestion-id="${product.MaSP}"><span class="admin-product-suggestion-name">${esc(product.TenSP)}</span><span class="admin-product-suggestion-meta">#${product.MaSP} · ${esc(product.TenLoai || 'Chưa phân loại')} · ${money(product.DonGia)}</span></button>`).join('')
          : '<p class="admin-product-suggestions-empty">Không tìm thấy sản phẩm phù hợp.</p>';
        suggestionBox.hidden = false;
        input.setAttribute('aria-expanded', 'true');
      } catch (e) {
        if (requestId === suggestionRequestId) toast(e.message);
      }
    }, 220);
  };
  input.onblur = () => setTimeout(() => {
    suggestionRequestId += 1;
    suggestionBox.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  }, 120);
  input.onkeydown = (event) => {
    const options = [...suggestionBox.querySelectorAll('[data-suggestion-id]')];
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && options.length) {
      event.preventDefault();
      activeSuggestion = (activeSuggestion + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      options.forEach((option, index) => option.setAttribute('aria-selected', String(index === activeSuggestion)));
      input.setAttribute('aria-activedescendant', options[activeSuggestion].id || '');
      return;
    }
    if (event.key === 'Escape') { suggestionRequestId += 1; suggestionBox.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (activeSuggestion >= 0 && options[activeSuggestion]) options[activeSuggestion].click();
      else applyProductSearch(input.value);
    }
  };
  suggestionBox.onpointerdown = (event) => { if (event.target.closest('[data-suggestion-id]')) event.preventDefault(); };
  suggestionBox.onclick = (event) => {
    const option = event.target.closest('[data-suggestion-id]');
    const product = suggestionRows.find((item) => Number(item.MaSP) === Number(option?.dataset.suggestionId));
    if (!product) return;
    applyProductSearch(product.TenSP);
  };
  $('#add-product').onclick = () => editProduct(null, categories);
  $('#admin-content').querySelectorAll('[data-view-product]').forEach((button) => button.onclick = () => viewProduct(rows.find((item) => Number(item.MaSP) === Number(button.dataset.viewProduct))));
  $('#admin-content').querySelectorAll('[data-edit-product]').forEach((button) => button.onclick = () => editProduct(rows.find((item) => Number(item.MaSP) === Number(button.dataset.editProduct)), categories));
  $('#admin-content').querySelectorAll('[data-delete-product]').forEach((button) => button.onclick = async () => { clearTimeout(toastTimer); const activeToast = $('#admin-toast'); activeToast?.classList.remove('show'); if (!confirm('Bạn có chắc muốn xóa sản phẩm này?')) return; try { await api(`/admin/products/${button.dataset.deleteProduct}`,{method:'DELETE'}); toast('Đã xóa sản phẩm.'); renderProducts($('#admin-product-search')?.value || ''); } catch (e) { toast(e.message); } });
}
async function viewProduct(product) {
  if (!product) return;
  const fallbackImages = productImageList(product.HinhAnh);
  const renderGallery = (imgs) => {
    if (!imgs.length) return '';
    return `<button type="button" class="rail-nav" data-rail-prev aria-label="Cuộn lên"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg></button><div class="product-thumb-list">${imgs.map((src, index) => `<button type="button" class="product-gallery-thumb${index === 0 ? ' is-active' : ''}" data-gallery-index="${index}" data-gallery-src="${esc(src)}" aria-label="Xem ảnh ${index + 1}"><img src="${esc(src)}" alt="${esc(product.TenSP)} - ảnh ${index + 1}" loading="lazy"></button>`).join('')}</div><button type="button" class="rail-nav" data-rail-next aria-label="Cuộn xuống"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>`;
  };
  const modal = openModal('Chi tiết sản phẩm', `<div class="product-detail-modal"><div class="product-gallery-layout"><div class="product-thumb-rail" id="product-thumb-rail">${renderGallery(fallbackImages)}</div><div class="product-detail-stage"><span class="product-stage-badge" id="product-gallery-counter">1 / ${Math.max(1, fallbackImages.length)}</span>${productImageMarkup(fallbackImages[0] || '', product.TenSP, 'detail')}</div></div><div class="product-detail-info"><div class="product-detail-tags"><span class="status-pill">${esc(product.TenLoai || 'Chưa phân loại')}</span><span class="product-detail-code">Mã #${product.MaSP}</span></div><h3>${esc(product.TenSP)}</h3><div class="product-detail-price">${money(product.DonGia)} <small>/ ${esc(product.DonViTinh || 'cái')}</small></div><dl class="product-detail-specs"><div><dt>Tồn kho</dt><dd>${Number(product.TongTon).toLocaleString('vi-VN')} ${esc(product.DonViTinh || 'cái')}</dd></div><div><dt>Khối lượng</dt><dd>${product.KhoiLuong ? `${Number(product.KhoiLuong).toLocaleString('vi-VN')} g` : '—'}</dd></div><div><dt>Kích thước</dt><dd>${esc(product.KichThuoc || '—')}</dd></div></dl><div class="product-detail-desc"><span>Mô tả sản phẩm</span><p>${esc(product.MoTa || 'Chưa có mô tả cho sản phẩm này.')}</p></div></div></div><div class="admin-form-footer"><a class="button" href="product.html?id=${encodeURIComponent(product.MaSP)}" target="_blank" rel="noopener">Mở trang cửa hàng</a><button class="button button-primary" type="button" data-close-modal>Đóng</button></div>`);
  const bindGallery = (imgs) => {
    const stage = modal.querySelector('.product-detail-stage');
    const rail = modal.querySelector('#product-thumb-rail');
    const list = modal.querySelector('.product-thumb-list');
    const counter = modal.querySelector('#product-gallery-counter');
    if (counter) counter.textContent = `1 / ${Math.max(1, imgs.length)}`;
    bindProductImageFallbacks(stage);
    modal.querySelectorAll('[data-gallery-src]').forEach((thumb) => {
      thumb.addEventListener('click', () => {
        modal.querySelectorAll('.product-gallery-thumb').forEach((item) => item.classList.remove('is-active'));
        thumb.classList.add('is-active');
        const oldWidget = stage.querySelector('.admin-image-widget');
        if (oldWidget) {
          oldWidget.outerHTML = productImageMarkup(thumb.dataset.gallerySrc, product.TenSP, 'detail');
          bindProductImageFallbacks(stage);
        }
        if (counter) counter.textContent = `${Number(thumb.dataset.galleryIndex) + 1} / ${imgs.length}`;
      });
    });
    if (rail && list) {
      rail.querySelector('[data-rail-prev]')?.addEventListener('click', () => list.scrollBy({ top: -160, behavior: 'smooth' }));
      rail.querySelector('[data-rail-next]')?.addEventListener('click', () => list.scrollBy({ top: 160, behavior: 'smooth' }));
    }
  };
  bindGallery(fallbackImages);
  try {
    const detail = await api(`/products/${product.MaSP}`);
    const fullImages = Array.isArray(detail?.hinhAnh) && detail.hinhAnh.length
      ? detail.hinhAnh.map(resolveProductImage).filter(Boolean)
      : fallbackImages;
    if (fullImages.length > 1) {
      const rail = modal.querySelector('#product-thumb-rail');
      if (rail) {
        rail.innerHTML = renderGallery(fullImages);
        bindGallery(fullImages);
      }
    }
  } catch { /* keep fallback image if detail fetch fails */ }
}
async function editProduct(product, categories) {
  let productImages = String(product?.HinhAnh || '').split('|').map((image) => image.trim()).filter(Boolean);
  if (product) {
    try {
      const images = await api(`/admin/products/${product.MaSP}/images`);
      if (Array.isArray(images)) productImages = images.filter(Boolean);
    } catch { /* use the primary image already available in the product row */ }
  }
  const categoryOptions = categories.flatMap((parent) => (parent.subCategories || []).map((child) => `<option value="${child.MaLoai}" ${Number(product?.MaLoai) === Number(child.MaLoai) ? 'selected' : ''}>${esc(parent.TenLoaiCha)} · ${esc(child.TenLoai)}</option>`)).join('');
  const imageMarkup = (value, index) => `<div class="product-image-chip"><div class="product-image-preview">${productImageMarkup(value, `${product?.TenSP || 'Ảnh sản phẩm'} - ảnh ${index + 1}`, 'preview')}</div><button type="button" data-remove-product-image="${index}" aria-label="Xóa ảnh ${index + 1}" title="Xóa ảnh">×</button></div>`;
  const modal = openModal(product ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm', `<form id="product-admin-form" class="admin-form"><label class="wide">Tên sản phẩm<input name="tenSP" maxlength="200" value="${esc(product?.TenSP || '')}" required></label><label>Danh mục<select name="maLoai" required><option value="">Chọn danh mục</option>${categoryOptions}</select></label><label>Giá bán (₫)<input name="donGia" type="number" min="0" step="1000" value="${Number(product?.DonGia || 0)}" required></label><label>Đơn vị<input name="donViTinh" maxlength="50" value="${esc(product?.DonViTinh || 'cái')}"></label><label>Tồn kho tổng<input name="tonKho" type="number" min="0" step="1" value="${Number(product?.TongTon ?? 100)}"><small class="admin-field-hint">Sản phẩm mới mặc định có 100 cái, được phân vào cửa hàng mã nhỏ nhất.</small></label><div class="wide product-image-field"><label for="product-image-url">Ảnh sản phẩm</label><div class="product-image-entry"><input id="product-image-url" maxlength="500" placeholder="https://… hoặc đường dẫn tương đối"><button type="button" class="button button-primary" id="add-product-image">＋ Thêm ảnh</button></div><span class="admin-field-hint">Dán đường dẫn rồi bấm thêm. Ảnh đầu tiên sẽ làm ảnh đại diện.</span><div id="product-image-inputs" class="product-image-gallery" aria-live="polite"></div></div><label>Mô tả<textarea name="moTa" maxlength="500">${esc(product?.MoTa || '')}</textarea></label><div><label>Khối lượng (g)<input name="khoiLuong" type="number" min="0" step="1" value="${Number(product?.KhoiLuong || '')}"></label><label style="margin-top:12px">Kích thước<input name="kichThuoc" maxlength="100" value="${esc(product?.KichThuoc || '')}"></label></div><div class="form-error wide" id="product-form-error"></div><div class="admin-form-footer"><button class="button" type="button" data-close-modal>Hủy</button><button class="button button-primary" type="submit">Lưu sản phẩm</button></div></form>`);
  const imageInputs = modal.querySelector('#product-image-inputs');
  const imageUrlInput = modal.querySelector('#product-image-url');
  const renderImages = () => {
    imageInputs.innerHTML = productImages.map(imageMarkup).join('');
    imageInputs.querySelectorAll('[data-remove-product-image]').forEach((button) => button.addEventListener('click', () => {
      productImages.splice(Number(button.dataset.removeProductImage), 1);
      renderImages();
    }));
    bindProductImageFallbacks(imageInputs);
  };
  const addImage = () => {
    const url = imageUrlInput.value.trim();
    if (!url) { imageUrlInput.focus(); return; }
    if (url.length > 500) { $('#product-form-error', modal).textContent = 'Đường dẫn ảnh tối đa 500 ký tự.'; return; }
    if (productImages.includes(url)) { $('#product-form-error', modal).textContent = 'Ảnh này đã có trong danh sách.'; return; }
    productImages.push(url);
    imageUrlInput.value = '';
    $('#product-form-error', modal).textContent = '';
    renderImages();
    imageUrlInput.focus();
  };
  renderImages();
  modal.querySelector('#add-product-image').onclick = addImage;
  imageUrlInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); addImage(); } });
  modal.querySelector('#product-admin-form').onsubmit = async (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); const body = Object.fromEntries(form.entries()); body.hinhAnh = [...productImages]; try { await api(product ? `/admin/products/${product.MaSP}` : '/admin/products',{method:product?'PUT':'POST',body:JSON.stringify(body)}); modal.hidden=true; toast('Đã lưu sản phẩm.'); renderProducts(); } catch(error) { window.alert(error.message); } };
}
async function renderOrders() {
  const orders = await api('/admin/orders');
  const lines = orders.map((o) => `<tr><td><b>#${o.MaDH}</b><small>${fmtDate(o.ThoiGianDat)}</small></td><td><div class="admin-order-schedule"><div><span>Ngày nhận</span><strong>${o.NgayNhanHang ? fmtDate(o.NgayNhanHang) : 'Chưa cập nhật'}</strong></div><span class="admin-order-slot">${esc(o.KhungGioNhan || 'Chưa cập nhật')}</span></div></td><td><b>${esc(o.TenKhachHang)}</b><small>${esc(o.NguoiNhan || '')} · ${esc(o.SoDT || '')}</small></td><td>${esc(o.DiaChi || '')}</td><td>${money(o.TongTien)}</td><td><select class="inline-select" data-order-status="${o.MaDH}" data-previous="${esc(o.TT_GiaoHang)}" ${['Đã giao','Đã hủy'].includes(o.TT_GiaoHang)?'disabled':''}>${['Đang xử lý','Đang giao','Đã giao','Đã hủy'].map((s)=>`<option ${s===o.TT_GiaoHang?'selected':''}>${s}</option>`).join('')}</select></td><td><select class="inline-select" data-payment-status="${o.MaDH}" data-previous="${esc(o.TrangThaiThanhToan || '')}" ${!o.MaThanhToan?'disabled':''}>${['Chờ thanh toán','Chờ chuyển khoản','Đã thanh toán','Thanh toán thất bại','Đã hoàn tiền'].map((s)=>`<option ${s===o.TrangThaiThanhToan?'selected':''}>${s}</option>`).join('')}</select><small>${esc(o.HT_ThanhToan || '')}</small></td></tr>`).join('');
  $('#admin-content').innerHTML = `<div class="toolbar"><span>${orders.length} đơn hàng gần nhất</span><button class="button" id="orders-refresh">Tải lại</button></div>${table(['Đơn hàng','Lịch nhận','Người nhận','Địa chỉ giao','Tổng tiền','Giao hàng','Thanh toán'],lines,'Chưa có đơn hàng.')}`;
  $('#orders-refresh').onclick = renderOrders;
  $('#admin-content').querySelectorAll('[data-order-status]').forEach((select) => select.onchange = async () => { const previous = select.dataset.previous || 'Đang xử lý'; try { await api(`/admin/orders/${select.dataset.orderStatus}/status`,{method:'PATCH',body:JSON.stringify({status:select.value})}); select.dataset.previous=select.value; toast('Đã cập nhật trạng thái đơn.'); } catch(e) { select.value=previous; toast(e.message); } });
  $('#admin-content').querySelectorAll('[data-payment-status]').forEach((select)=>select.onchange=async()=>{const previous=select.dataset.previous;try{await api(`/admin/orders/${select.dataset.paymentStatus}/payment`,{method:'PATCH',body:JSON.stringify({status:select.value})});select.dataset.previous=select.value;toast('Đã cập nhật thanh toán.')}catch(error){select.value=previous;toast(error.message)}});
}
async function renderCustomers() {
  const customers = await api('/admin/customers');
  $('#admin-content').innerHTML = `<div class="toolbar"><span>${customers.length} khách hàng</span></div>${table(['Khách hàng','Liên hệ','Tên đăng nhập','Đơn hàng','Tổng chi','Tài khoản'],customers.map((c)=>`<tr><td><b>${esc(c.TenKhachHang)}</b><small>#${c.MaKhachHang}</small></td><td>${esc(c.Gmail || '—')}<small>${esc(c.SoDT || 'Chưa có số điện thoại')}</small></td><td>${esc(c.User || '—')}</td><td>${Number(c.SoDon)}</td><td>${money(c.TongChi)}</td><td>${c.User&&c.VaiTro!=='QuanTri'?`<button class="button ${c.TrangThaiTaiKhoan==='Hoạt động'?'button-danger':''}" data-customer-id="${c.MaKhachHang}" data-next-status="${c.TrangThaiTaiKhoan==='Hoạt động'?'Bị khóa':'Hoạt động'}">${c.TrangThaiTaiKhoan==='Hoạt động'?'Khóa':'Mở khóa'}</button>`:c.VaiTro==='QuanTri'?'Quản trị':'—'}</td></tr>`).join(''),'Chưa có khách hàng.')}`;
  $('#admin-content').querySelectorAll('[data-customer-id]').forEach((button)=>button.onclick=async()=>{const action=button.dataset.nextStatus;if(!confirm(`${action} tài khoản khách hàng này?`))return;try{await api(`/admin/customers/${button.dataset.customerId}/status`,{method:'PATCH',body:JSON.stringify({status:action})});toast('Đã cập nhật trạng thái khách hàng.');renderCustomers()}catch(error){toast(error.message)}});
}
async function renderErrors() {
  const rows=await api('/admin/errors');
  $('#admin-content').innerHTML=`<div class="toolbar"><span>${rows.length} lỗi gần nhất đã ghi nhận</span></div>${table(['Thời gian','API','Mã khách','Thông tin lỗi'],rows.map((e)=>`<tr><td>${new Date(e.ThoiGian).toLocaleString('vi-VN')}</td><td><b>${esc(e.PhuongThuc)} ${esc(e.DuongDan)}</b></td><td>${e.MaKhachHang||'—'}</td><td>${esc(e.ThongBao)}</td></tr>`).join(''),'Chưa ghi nhận lỗi nào.')}`;
}
async function renderCoupons() {
  const rows = await api('/admin/coupons');
  const lines = rows.map((c)=>`<tr><td><b>${esc(c.TenMaGG)}</b><small>${esc(c.MoTa || '')}</small></td><td>${c.LoaiGiam==='PHAN_TRAM'?`${Number(c.GiaTriGiam)}%`:money(c.GiaTriGiam)}</td><td>${Number(c.SoLuong)}</td><td>${fmtDate(c.NgayBatDau)} – ${fmtDate(c.NgayKetThuc)}</td><td><span class="status-pill ${c.TrangThai==='Đang áp dụng'?'':'pending'}">${esc(c.TrangThai)}</span></td><td><button class="button" data-edit-coupon="${c.MaGiamGia}">Sửa</button> <button class="button button-danger" data-delete-coupon="${c.MaGiamGia}">Ngừng</button></td></tr>`).join('');
  $('#admin-content').innerHTML = `<div class="toolbar"><span>Mã khuyến mãi và điều kiện áp dụng</span><button class="button button-primary" id="add-coupon">＋ Tạo mã</button></div>${table(['Mã ưu đãi','Mức giảm','Lượt còn','Thời hạn','Trạng thái','Thao tác'],lines,'Chưa có mã giảm giá.')}`;
  $('#add-coupon').onclick=()=>editCoupon(null);
  $('#admin-content').querySelectorAll('[data-edit-coupon]').forEach((b)=>b.onclick=()=>editCoupon(rows.find((x)=>Number(x.MaGiamGia)===Number(b.dataset.editCoupon))));
  $('#admin-content').querySelectorAll('[data-delete-coupon]').forEach((b)=>b.onclick=async()=>{if(!confirm('Ngừng hoặc xóa mã này?'))return;try{await api(`/admin/coupons/${b.dataset.deleteCoupon}`,{method:'DELETE'});toast('Đã ngừng mã giảm giá.');renderCoupons()}catch(e){toast(e.message)}});
}
function editCoupon(coupon) {
  const date = (v) => v ? new Date(v).toISOString().slice(0,10) : '';
  const modal=openModal(coupon?'Cập nhật mã giảm giá':'Tạo mã giảm giá',`<form id="coupon-form" class="admin-form"><label>Mã ưu đãi<input name="tenMaGG" maxlength="100" value="${esc(coupon?.TenMaGG||'')}" required></label><label>Kiểu giảm<select name="loaiGiam"><option value="TIEN" ${coupon?.LoaiGiam!=='PHAN_TRAM'?'selected':''}>Số tiền (₫)</option><option value="PHAN_TRAM" ${coupon?.LoaiGiam==='PHAN_TRAM'?'selected':''}>Phần trăm (%)</option></select></label><label>Mức giảm<input name="giaTriGiam" type="number" min="0" step="1" value="${Number(coupon?.GiaTriGiam||30000)}" required></label><label>Số lượt sử dụng<input name="soLuong" type="number" min="0" value="${Number(coupon?.SoLuong||0)}" required></label><label>Ngày bắt đầu<input name="ngayBatDau" type="date" value="${date(coupon?.NgayBatDau)}" required></label><label>Ngày kết thúc<input name="ngayKetThuc" type="date" value="${date(coupon?.NgayKetThuc)}" required></label><label>Đơn tối thiểu (₫)<input name="donToiThieu" type="number" min="0" value="${Number(coupon?.DonToiThieu||0)}"></label><label>Trạng thái<select name="trangThai"><option ${coupon?.TrangThai!=='Tạm dừng'?'selected':''}>Đang áp dụng</option><option ${coupon?.TrangThai==='Tạm dừng'?'selected':''}>Tạm dừng</option></select></label><label class="wide">Mô tả<textarea name="moTa" maxlength="300">${esc(coupon?.MoTa||'')}</textarea></label><div class="form-error wide" id="coupon-form-error"></div><div class="admin-form-footer"><button class="button" type="button" data-close-modal>Hủy</button><button class="button button-primary" type="submit">Lưu mã</button></div></form>`);
  modal.querySelector('#coupon-form').onsubmit=async(event)=>{event.preventDefault();const body=Object.fromEntries(new FormData(event.currentTarget).entries());try{await api(coupon?`/admin/coupons/${coupon.MaGiamGia}`:'/admin/coupons',{method:coupon?'PUT':'POST',body:JSON.stringify(body)});modal.hidden=true;toast('Đã lưu mã giảm giá.');renderCoupons()}catch(e){window.alert(e.message)}};
}
const UI_PREFS_KEY = 'fg_admin_ui_prefs';
function loadUiPrefs() {
  try { return { density: 'comfortable', sidebarCollapsed: false, reduceMotion: false, ...JSON.parse(localStorage.getItem(UI_PREFS_KEY) || '{}') }; }
  catch { return { density: 'comfortable', sidebarCollapsed: false, reduceMotion: false }; }
}
function applyUiPrefs(prefs = loadUiPrefs()) {
  document.body.classList.toggle('admin-compact-table', prefs.density === 'compact');
  document.body.classList.toggle('admin-sidebar-collapsed', Boolean(prefs.sidebarCollapsed));
  document.body.classList.toggle('admin-reduce-motion', Boolean(prefs.reduceMotion));
}
function saveUiPrefs(patch) {
  const next = { ...loadUiPrefs(), ...patch };
  localStorage.setItem(UI_PREFS_KEY, JSON.stringify(next));
  applyUiPrefs(next);
  return next;
}
function renderSettings() {
  const p = adminProfile || {};
  const prefs = loadUiPrefs();
  const initials = String(p.TenKhachHang || p.User || 'FG').trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase() || 'FG';
  $('#admin-content').innerHTML = `<div class="settings-grid">
    <section class="panel settings-profile-card">
      <div class="settings-hero">
        <div class="settings-avatar">${esc(initials)}</div>
        <div class="settings-hero-meta">
          <span class="status-pill">${p.VaiTro === 'QuanTri' ? 'Quản trị viên (Admin)' : esc(p.VaiTro || 'Quản trị viên')}</span>
          <h2>${esc(p.TenKhachHang || 'Quản trị viên')}</h2>
          <p>@${esc(p.User || 'admin')} · Mã tài khoản #${esc(p.MaKhachHang || '—')}</p>
        </div>
        <button class="button button-primary" type="button" id="edit-admin-info">Chỉnh sửa</button>
      </div>
      <dl class="settings-info-list">
        <div><dt>Họ và tên</dt><dd>${esc(p.TenKhachHang || '—')}</dd></div>
        <div><dt>Tên đăng nhập</dt><dd>${esc(p.User || '—')}</dd></div>
        <div><dt>Email liên hệ</dt><dd>${esc(p.Gmail || '—')}</dd></div>
        <div><dt>Số điện thoại</dt><dd>${esc(p.SoDT || 'Chưa cập nhật')}</dd></div>
        <div><dt>Giới tính</dt><dd>${esc(p.GioiTinh || 'Chưa cập nhật')}</dd></div>
        <div><dt>Ngày sinh</dt><dd>${p.NgaySinh ? fmtDate(p.NgaySinh) : 'Chưa cập nhật'}</dd></div>
      </dl>
    </section>

    <section class="panel settings-prefs-card">
      <div class="panel-head">
        <div><h2>Tùy chỉnh giao diện</h2><p>Lưu tự động trên trình duyệt hiện tại</p></div>
        <button class="button" type="button" id="reset-ui-prefs">Mặc định</button>
      </div>
      <div class="settings-pref-list">
        <div class="settings-pref-row">
          <div><b>Mật độ bảng dữ liệu</b><small>Chọn khoảng cách hiển thị các dòng trong bảng</small></div>
          <div class="segmented-control" role="group" aria-label="Mật độ bảng">
            <button type="button" class="${prefs.density !== 'compact' ? 'is-active' : ''}" data-pref-density="comfortable">Thoáng</button>
            <button type="button" class="${prefs.density === 'compact' ? 'is-active' : ''}" data-pref-density="compact">Gọn</button>
          </div>
        </div>
        <label class="settings-pref-row">
          <div><b>Thu gọn thanh điều hướng</b><small>Chỉ hiển thị biểu tượng ở thanh bên trên màn hình lớn</small></div>
          <input type="checkbox" class="toggle-switch" id="pref-sidebar-collapsed" ${prefs.sidebarCollapsed ? 'checked' : ''}>
        </label>
        <label class="settings-pref-row">
          <div><b>Giảm hiệu ứng chuyển động</b><small>Tắt các hiệu ứng phóng to, trượt và nhịp trạng thái</small></div>
          <input type="checkbox" class="toggle-switch" id="pref-reduce-motion" ${prefs.reduceMotion ? 'checked' : ''}>
        </label>
      </div>
    </section>

    <section class="panel settings-system-card">
      <div class="panel-head">
        <div><h2>Phiên làm việc &amp; Hệ thống</h2><p>Thông tin môi trường vận hành hiện tại</p></div>
      </div>
      <dl class="settings-info-list">
        <div><dt>Trạng thái phiên</dt><dd><span class="status-pill">Đang hoạt động</span></dd></div>
        <div><dt>Phân quyền</dt><dd>Toàn quyền quản trị Fresh Garden</dd></div>
        <div><dt>Cổng API</dt><dd><code>${esc(API)}</code></dd></div>
        <div><dt>Đồng bộ gần nhất</dt><dd>${new Date().toLocaleTimeString('vi-VN')}</dd></div>
      </dl>
      <div class="settings-actions">
        <button class="button" type="button" id="clear-admin-cache">Làm mới bộ nhớ đệm</button>
        <button class="button button-danger" type="button" id="settings-logout-btn">Đăng xuất phiên này</button>
      </div>
    </section>

    <section class="panel settings-shortcuts-card">
      <div class="panel-head">
        <div><h2>Lối tắt cửa hàng</h2><p>Mở nhanh các trang hiển thị phía khách hàng</p></div>
      </div>
      <div class="quick-links-grid">
        <a class="quick-link-card" href="../index.html" target="_blank" rel="noopener"><b>Trang chủ</b><small>Giao diện chính Fresh Garden</small></a>
        <a class="quick-link-card" href="products.html" target="_blank" rel="noopener"><b>Sản phẩm</b><small>Danh mục bánh &amp; phụ kiện</small></a>
        <a class="quick-link-card" href="promotions.html" target="_blank" rel="noopener"><b>Khuyến mãi</b><small>Ưu đãi &amp; mã giảm giá</small></a>
        <a class="quick-link-card" href="news.html" target="_blank" rel="noopener"><b>Tin tức</b><small>Bài viết &amp; sự kiện thương hiệu</small></a>
      </div>
    </section>
  </div>`;

  $('#edit-admin-info')?.addEventListener('click', () => editAdminProfile());
  $('#admin-content').querySelectorAll('[data-pref-density]').forEach((btn) => {
    btn.addEventListener('click', () => {
      saveUiPrefs({ density: btn.dataset.prefDensity });
      renderSettings();
      toast('Đã cập nhật mật độ bảng.');
    });
  });
  $('#pref-sidebar-collapsed')?.addEventListener('change', (e) => {
    saveUiPrefs({ sidebarCollapsed: e.target.checked });
    toast(e.target.checked ? 'Đã thu gọn thanh điều hướng.' : 'Đã mở rộng thanh điều hướng.');
  });
  $('#pref-reduce-motion')?.addEventListener('change', (e) => {
    saveUiPrefs({ reduceMotion: e.target.checked });
    toast(e.target.checked ? 'Đã bật chế độ giảm chuyển động.' : 'Đã bật lại hiệu ứng chuyển động.');
  });
  $('#reset-ui-prefs')?.addEventListener('click', () => {
    localStorage.removeItem(UI_PREFS_KEY);
    applyUiPrefs();
    renderSettings();
    toast('Đã khôi phục giao diện mặc định.');
  });
  $('#clear-admin-cache')?.addEventListener('click', () => {
    cachedCategories = [];
    toast('Đã làm mới bộ nhớ đệm danh mục.');
  });
  $('#settings-logout-btn')?.addEventListener('click', () => $('#admin-logout')?.click());
}
function editAdminProfile() {
  const p = adminProfile || {};
  const birthValue = p.NgaySinh ? new Date(p.NgaySinh).toISOString().slice(0, 10) : '';
  const modal = openModal('Cập nhật thông tin quản trị viên', `<form id="admin-profile-form" class="admin-form">
    <label class="wide">Họ và tên<input name="tenKhachHang" maxlength="150" value="${esc(p.TenKhachHang || '')}" required></label>
    <label>Tên đăng nhập<input value="${esc(p.User || '')}" disabled></label>
    <label>Email liên hệ<input name="gmail" type="email" maxlength="254" value="${esc(p.Gmail || '')}" required></label>
    <label>Số điện thoại<input name="soDT" maxlength="20" placeholder="Ví dụ: 0912345678" value="${esc(p.SoDT || '')}"></label>
    <label>Giới tính<select name="gioiTinh"><option value="">Chưa chọn</option><option value="Nam" ${p.GioiTinh === 'Nam' ? 'selected' : ''}>Nam</option><option value="Nữ" ${p.GioiTinh === 'Nữ' ? 'selected' : ''}>Nữ</option><option value="Khác" ${p.GioiTinh === 'Khác' ? 'selected' : ''}>Khác</option></select></label>
    <label class="wide">Ngày sinh<input name="ngaySinh" type="date" value="${birthValue}"></label>
    <div class="form-error wide" id="admin-profile-error"></div>
    <div class="admin-form-footer"><button class="button" type="button" data-close-modal>Hủy</button><button class="button button-primary" type="submit">Lưu thay đổi</button></div>
  </form>`);
  modal.querySelector('#admin-profile-form').onsubmit = async (event) => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const updated = await api('/auth/me', { method: 'PUT', body: JSON.stringify(body) });
      adminProfile = updated;
      setAuthState(true, updated.TenKhachHang || updated.User);
      modal.hidden = true;
      renderSettings();
      toast('Đã lưu thông tin quản trị viên vào hệ thống.');
    } catch (error) {
      window.alert(error.message);
    }
  };
}
async function loadView(view) {
  $('#admin-content').innerHTML='<div class="loading">Đang tải dữ liệu…</div>';
  try { if(view==='overview') await renderOverview(); else if(view==='products') await renderProducts(); else if(view==='categories') await renderCategories(); else if(view==='orders') await renderOrders(); else if(view==='customers') await renderCustomers(); else if(view==='coupons') await renderCoupons(); else if(view==='errors') await renderErrors(); else if(view==='settings') renderSettings(); }
  catch(error) { window.alert(error.message); $('#admin-content').innerHTML=`<div class="panel empty">Không thể tải dữ liệu.<br><button class="button" id="retry-view" style="margin-top:14px">Thử lại</button></div>`; $('#retry-view').onclick=()=>loadView(view); }
}
async function checkAdmin() {
  if (!token()) {
    setAuthState(false);
    window.location.replace('login.html?mode=admin');
    return;
  }
  try {
    const profile = await api('/auth/me');
    adminProfile = profile;
    await api('/admin/summary');
    setAuthState(true, profile.TenKhachHang || profile.User);
    setView(activeView);
  } catch {
    localStorage.removeItem('fg_token');
    localStorage.removeItem('fg_user');
    setAuthState(false);
    window.location.replace('login.html?mode=admin');
  }
}
$('#admin-nav').addEventListener('click',(event)=>{const button=event.target.closest('[data-view]');if(button)setView(button.dataset.view)});
$('#admin-content').addEventListener('click',(event)=>{const button=event.target.closest('[data-go]');if(button)setView(button.dataset.go)});
$('#admin-refresh').addEventListener('click', async () => {
  const btn = $('#admin-refresh');
  if (btn.classList.contains('is-refreshing')) return;
  btn.classList.add('is-refreshing');
  btn.disabled = true;
  try {
    await loadView(activeView);
    toast('Đã làm mới dữ liệu.');
  } finally {
    btn.classList.remove('is-refreshing');
    btn.disabled = false;
  }
});
$('#admin-logout').addEventListener('click',()=>{localStorage.removeItem('fg_token');localStorage.removeItem('fg_user');setAuthState(false);window.location.replace('login.html?mode=admin')});
applyUiPrefs();
checkAdmin();
window.addEventListener('pageshow', (event) => { if (event.persisted) checkAdmin(); });
