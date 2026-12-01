/* ============================================================
   TRANG TIN TỨC & TIN KHUYẾN MÃI - FRESH GARDEN
   Tách riêng 2 trang:
     - pages/news.html (data-page="news"): Tin tức & Sự kiện
     - pages/promotions.html (data-page="promotions"): Tin khuyến mãi
   Không ảnh hưởng đến bất kỳ trang nào khác.
   ============================================================ */

(() => {
  const PAGE_MODE = document.body.dataset.page === 'promotions' ? 'promotions' : 'news';

  const NEWS_FALLBACK_IMAGES = [
    '../assets/banner_banh_kem.jpg',
    '../assets/hero_banner.jpg',
    'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=900&h=560&fit=crop',
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=900&h=560&fit=crop',
    'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=900&h=560&fit=crop',
    'https://images.unsplash.com/photo-1587314168485-3236d6710814?w=900&h=560&fit=crop',
    'https://images.unsplash.com/photo-1535141192574-5d4897c12636?w=900&h=560&fit=crop',
    'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=900&h=560&fit=crop',
  ];

  const GOLDEN_HOUR_30_HTML = `
    <p>Fresh Garden trân trọng thông báo thay đổi chính sách <strong>Ưu đãi giảm giá giờ vàng</strong> như sau:</p>
    <h3>Chính sách mới (Áp dụng từ ngày 15/10/2026 đến khi có thông báo mới):</h3>
    <ul><li>Nội dung chương trình:</li></ul>
    <div class="news-policy-table-wrap">
      <table class="news-policy-table">
        <thead>
          <tr>
            <th colspan="2">Nhóm sản phẩm</th>
            <th>Chính sách khuyến mại</th>
            <th>Thời gian áp dụng</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="col-group">Bánh mì</td>
            <td class="col-sub">
              <ul class="sub-list">
                <li>Bánh mì tươi</li>
                <li>Bánh mì kẹp</li>
                <li>Bánh bao hấp</li>
                <li>Bánh mì gối</li>
              </ul>
            </td>
            <td class="col-policy">Giảm giá 30% ngày cuối hạn sử dụng</td>
            <td class="col-time">20:00 – đến hết giờ bán hàng</td>
          </tr>
          <tr>
            <td class="col-group" colspan="2">Bánh kem</td>
            <td class="col-policy">Giảm giá 30% ngày cuối hạn sử dụng</td>
            <td class="col-time">6:00 – đến hết giờ bán hàng</td>
          </tr>
          <tr>
            <td class="col-group" rowspan="2">
              Bánh ngọt<br><br>Bánh tráng miệng<br><br>Đồ uống
            </td>
            <td class="col-sub">Bánh có hạn sử dụng dưới 10 ngày</td>
            <td class="col-policy">Giảm giá 30% ngày cuối hạn sử dụng</td>
            <td class="col-time">20:00 – đến hết giờ bán hàng</td>
          </tr>
          <tr>
            <td class="col-sub">Bánh có hạn sử dụng trên 10 ngày</td>
            <td class="col-policy">Giảm giá 30% ngày cuối hạn sử dụng</td>
            <td class="col-time">6:00 – đến hết giờ bán hàng</td>
          </tr>
          <tr>
            <td class="col-group" colspan="2">Bánh khô<br><br>Bánh đông lạnh</td>
            <td class="col-policy">Giảm giá 30% ngày cuối hạn sử dụng</td>
            <td class="col-time">6:00 – đến hết giờ bán hàng</td>
          </tr>
        </tbody>
      </table>
    </div>
    <ul>
      <li>Phạm vi áp dụng:
        <ul>
          <li>Áp dụng tại toàn bộ hệ thống cửa hàng Fresh Garden, ngoại trừ các cửa hàng tại khu vực sân bay, Vinschool, Vinuni, Adelaide và Vinmec.</li>
          <li>Ưu đãi áp dụng cho khách hàng thân thiết và không áp dụng đồng thời cho các chương trình khác đang hiện hành.</li>
          <li>Áp dụng cho nhân viên trong hệ thống theo chính sách của khách hàng.</li>
        </ul>
      </li>
    </ul>
  `;

  const GOLDEN_HOUR_50_HTML = `
    <p>Fresh Garden trân trọng thông báo thay đổi chính sách <strong>Ưu đãi giảm giá giờ vàng</strong> áp dụng giảm 30% từ 17h–19h và giảm tới 50% từ 19h hàng ngày:</p>
    <h3>Chi tiết khung giờ ưu đãi:</h3>
    <div class="news-policy-table-wrap">
      <table class="news-policy-table">
        <thead>
          <tr>
            <th colspan="2">Nhóm sản phẩm áp dụng</th>
            <th>Mức ưu đãi</th>
            <th>Khung giờ vàng</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="col-group">Bánh mì &amp; Pastry</td>
            <td class="col-sub">
              <ul class="sub-list">
                <li>Bánh mì tươi trong ngày</li>
                <li>Croissant, Danish, Tart</li>
                <li>Bánh mì gối &amp; Sandwich</li>
              </ul>
            </td>
            <td class="col-policy">Giảm 30% giá niêm yết</td>
            <td class="col-time">17:00 – 19:00 hàng ngày</td>
          </tr>
          <tr>
            <td class="col-group">Bánh tươi cuối ngày</td>
            <td class="col-sub">
              <ul class="sub-list">
                <li>Các sản phẩm bánh tươi</li>
                <li>Hàng sản xuất ngắn ngày</li>
              </ul>
            </td>
            <td class="col-policy">Giảm tới 50% giá niêm yết</td>
            <td class="col-time">19:00 – đến hết giờ bán hàng</td>
          </tr>
        </tbody>
      </table>
    </div>
    <ul>
      <li>Phạm vi áp dụng:
        <ul>
          <li>Áp dụng trực tiếp tại hệ thống cửa hàng Fresh Garden trên toàn quốc.</li>
          <li>Không áp dụng đồng thời với các chương trình khuyến mãi khác hoặc voucher giảm giá.</li>
          <li>Số lượng bánh trong khung giờ vàng có hạn, ưu tiên khách hàng mua trực tiếp tại cửa hàng.</li>
        </ul>
      </li>
    </ul>
  `;

  const PROMO_SEED_ARTICLES = [
    {
      id: 'promo-golden-30',
      category: 'promo',
      categoryLabel: 'Tin khuyến mãi',
      title: 'THÔNG BÁO: THAY ĐỔI CHÍNH SÁCH ƯU ĐÃI GIẢM GIÁ GIỜ VÀNG',
      date: '2026-10-12T09:00:00',
      excerpt: 'Fresh Garden trân trọng thông báo thay đổi chính sách Ưu đãi giảm giá giờ vàng áp dụng giảm 30% cho sản phẩm bánh tươi và hàng sản xuất ngắn ngày...',
      image: '../assets/banner_banh_kem.jpg',
      detailHtml: GOLDEN_HOUR_30_HTML,
      featured: true,
    },
    {
      id: 'promo-golden-50',
      category: 'promo',
      categoryLabel: 'Tin khuyến mãi',
      title: 'THÔNG BÁO: THAY ĐỔI CHÍNH SÁCH ƯU ĐÃI GIẢM GIÁ GIỜ VÀNG',
      date: '2026-07-01T09:00:00',
      excerpt: 'Fresh Garden trân trọng thông báo thay đổi chính sách Ưu đãi giảm giá giờ vàng từ 17h–19h giảm 30% và từ 19h giảm tới 50%...',
      image: '../assets/hero_banner.jpg',
      detailHtml: GOLDEN_HOUR_50_HTML,
      featured: true,
    },
  ];

  const ITEMS_PER_PAGE = 6;

  const state = {
    allArticles: [],
    pageArticles: [],
    selectedId: null,
    currentPage: 1,
    interestOffset: 0,
    featuredOffset: 0,
  };

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    }[ch]));
  }

  function formatDate(dateInput) {
    if (!dateInput) return '12/10/2026';
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '12/10/2026';
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function resolveNewsImage(rawImage, index) {
    if (rawImage && !String(rawImage).startsWith('/images/demo/')) {
      return rawImage;
    }
    return NEWS_FALLBACK_IMAGES[index % NEWS_FALLBACK_IMAGES.length];
  }

  function isPromotionArticle(title = '', content = '') {
    return /(khuyến mãi|khuyến mại|ưu đãi|giảm giá|giờ vàng|mua 1 tặng 1|voucher|sale|tặng|combo)/i.test(`${title} ${content}`);
  }

  function buildRelatedIntroHtml(row, isPromo) {
    const title = row.TieuDe || 'Tin tức Fresh Garden';
    const baseText = row.NoiDung || 'Khám phá thông tin mới nhất từ Fresh Garden.';
    const lowerTitle = title.toLowerCase();

    if (lowerTitle.includes('giờ vàng') || lowerTitle.includes('giảm giá')) {
      return GOLDEN_HOUR_30_HTML;
    }

    if (isPromo || lowerTitle.includes('mua 1 tặng 1') || lowerTitle.includes('ưu đãi') || lowerTitle.includes('khuyến')) {
      return `
        <p>${esc(baseText)}</p>
        <h3>Thông tin chi tiết chương trình ưu đãi:</h3>
        <ul>
          <li><strong>Tên chương trình:</strong> ${esc(title)}</li>
          <li><strong>Thời gian áp dụng:</strong> Từ ngày ${esc(formatDate(row.NgayDang))} đến khi có thông báo mới hoặc hết số lượng ưu đãi.</li>
          <li><strong>Hình thức áp dụng:</strong> Áp dụng trực tiếp khi mua tại hệ thống cửa hàng Fresh Garden và đặt hàng online qua website chính thức.</li>
        </ul>
        <div class="news-promo-callout">
          <strong>Lưu ý dành cho khách hàng:</strong> Quý khách vui lòng kiểm tra mã ưu đãi bên dưới hoặc liên hệ Hotline <strong>1900 2075</strong> để được nhân viên tư vấn áp dụng khuyến mãi nhanh nhất.
        </div>
        <ul>
          <li>Phạm vi &amp; điều kiện áp dụng:
            <ul>
              <li>Áp dụng tại các cửa hàng Fresh Garden trong hệ thống (trừ một số điểm bán đặc biệt tại sân bay, bệnh viện, trường học).</li>
              <li>Không áp dụng cộng dồn cùng các chương trình giảm giá khác trong cùng một hóa đơn.</li>
            </ul>
          </li>
        </ul>
      `;
    }

    if (lowerTitle.includes('khai trương')) {
      return `
        <p>${esc(baseText)}</p>
        <h3>Không gian mới – Trải nghiệm bánh tươi mỗi ngày:</h3>
        <p>Nhân dịp ra mắt cửa hàng mới, Fresh Garden mang đến không gian thưởng thức bánh ngọt hiện đại, ấm cúng cùng hàng chục dòng bánh mì tươi, bánh kem và đồ uống pha chế chuẩn vị.</p>
        <ul>
          <li><strong>Ưu đãi tuần lễ khai trương:</strong> Giảm ngay 15% toàn bộ hóa đơn bánh tươi trong 3 ngày đầu mở bán.</li>
          <li><strong>Quà tặng check-in:</strong> Tặng voucher mua hàng cho khách hàng thân thiết ghé thăm cửa hàng mới.</li>
          <li><strong>Giờ mở cửa phục vụ:</strong> 06:30 – 22:00 tất cả các ngày trong tuần.</li>
        </ul>
      `;
    }

    if (lowerTitle.includes('bánh kem') || lowerTitle.includes('sinh nhật') || lowerTitle.includes('caramel') || lowerTitle.includes('mousse')) {
      return `
        <p>${esc(baseText)}</p>
        <h3>Điểm nổi bật của dòng bánh kem Fresh Garden:</h3>
        <ul>
          <li>Sử dụng nguồn nguyên liệu kem tươi hảo hạng, vị ngọt thanh nhẹ, phù hợp khẩu vị nhiều lứa tuổi.</li>
          <li>Bánh được làm mới liên tục trong ngày, đảm bảo độ mềm xốp của cốt bánh và độ mịn của lớp kem phủ.</li>
          <li>Hỗ trợ viết lời chúc miễn phí và tặng kèm bộ nến, dao cắt, đĩa thìa tiện lợi cho bữa tiệc.</li>
        </ul>
        <div class="news-promo-callout">
          <strong>Đặt bánh nhanh:</strong> Xem ngay bộ sưu tập bánh kem tại mục <a href="products.html?maLoaiCha=1">Bánh kem Fresh Garden</a> để lựa chọn mẫu bánh ưng ý nhất.
        </div>
      `;
    }

    if (lowerTitle.includes('trung thu')) {
      return `
        <p>${esc(baseText)}</p>
        <h3>Bộ sưu tập Bánh Trung Thu Fresh Garden 2026:</h3>
        <ul>
          <li>Đa dạng hương vị truyền thống (Thập cẩm gà quay, Hạt sen trà xanh) và hiện đại (Lava trứng chảy, Cốm non dừa tươi).</li>
          <li>Thiết kế hộp quà sang trọng, tinh tế — phù hợp làm quà biếu tặng gia đình, đối tác và doanh nghiệp.</li>
          <li>Hỗ trợ chiết khấu hấp dẫn cho đơn hàng số lượng lớn và xuất hóa đơn VAT theo yêu cầu.</li>
        </ul>
      `;
    }

    return `
      <p>${esc(baseText)}</p>
      <h3>Thông tin giới thiệu từ Fresh Garden:</h3>
      <p>Với mong muốn mang tới những chiếc bánh tươi ngon nhất mỗi ngày, Fresh Garden luôn chú trọng từ khâu tuyển chọn nguyên liệu tự nhiên, quy trình nướng bánh chuẩn vị đến trải nghiệm phục vụ tận tâm tại từng cửa hàng.</p>
      <ul>
        <li>Sản phẩm được sản xuất và kiểm soát chất lượng nghiêm ngặt trong ngày.</li>
        <li>Đa dạng lựa chọn từ bánh mì dinh dưỡng, bánh ngọt pastry đến bánh kem tiệc sinh nhật.</li>
        <li>Giao hàng hỏa tốc nội thành 30–60 phút hoặc nhận trực tiếp tại hơn 60 cửa hàng.</li>
      </ul>
      <div class="news-promo-callout">
        <strong>Cần hỗ trợ thêm?</strong> Quý khách có thể đặt bánh trực tiếp trên website hoặc liên hệ Hotline <strong>1900 2075</strong> để được tư vấn chi tiết.
      </div>
    `;
  }

  async function fetchAllArticles() {
    let apiRows = [];
    try {
      const response = await fetch('/api/products/news');
      const json = await response.json();
      if (response.ok && json.success && Array.isArray(json.data)) {
        apiRows = json.data;
      }
    } catch (error) {
      console.warn('[news.js] Không tải được API tin tức:', error.message);
    }

    const mappedApiRows = apiRows.map((row, index) => {
      const isPromo = isPromotionArticle(row.TieuDe, row.NoiDung);
      return {
        id: String(row.MaTinTuc),
        category: isPromo ? 'promo' : 'news',
        categoryLabel: isPromo ? 'Tin khuyến mãi' : 'Tin tức',
        title: String(row.TieuDe || 'Tin tức Fresh Garden').toUpperCase(),
        date: row.NgayDang || '2026-10-12T09:00:00',
        excerpt: row.NoiDung || 'Khám phá thông tin mới nhất từ Fresh Garden.',
        image: resolveNewsImage(row.HinhAnh, index),
        detailHtml: buildRelatedIntroHtml(row, isPromo),
        featured: index < 6 || isPromo,
      };
    });

    const hasGoldenHour = mappedApiRows.some((item) => item.title.includes('GIỜ VÀNG'));
    state.allArticles = hasGoldenHour ? mappedApiRows : [...PROMO_SEED_ARTICLES, ...mappedApiRows];

    if (PAGE_MODE === 'promotions') {
      state.pageArticles = state.allArticles.filter((item) => item.category === 'promo');
    } else {
      state.pageArticles = state.allArticles.filter((item) => item.category === 'news');
    }
  }

  function renderBreadcrumb(article = null) {
    const breadcrumbEl = document.getElementById('news-breadcrumb');
    if (!breadcrumbEl) return;

    const pageTitle = PAGE_MODE === 'promotions' ? 'Tin khuyến mãi' : 'Tin tức';
    const pageHref = PAGE_MODE === 'promotions' ? 'promotions.html' : 'news.html';

    if (!article) {
      breadcrumbEl.innerHTML = `
        <a href="../index.html">Trang chủ</a>
        <span>/</span>
        <span class="crumb-current">${esc(pageTitle)}</span>
      `;
      document.title = `${pageTitle} | Fresh Garden`;
      return;
    }

    breadcrumbEl.innerHTML = `
      <a href="../index.html">Trang chủ</a>
      <span>/</span>
      <a href="${pageHref}" id="news-crumb-list">${esc(pageTitle)}</a>
      <span>/</span>
      <span class="crumb-current">${esc(article.title)}</span>
    `;
    document.title = `${article.title} | Fresh Garden`;

    document.getElementById('news-crumb-list')?.addEventListener('click', (event) => {
      event.preventDefault();
      navigateToList();
    });
  }

  function toggleOffersSection() {
    const offersWrap = document.getElementById('promotion-offers-wrap');
    if (offersWrap) {
      offersWrap.hidden = true;
    }
  }

  function renderListView() {
    const root = document.getElementById('news-page-root');
    if (!root) return;

    renderBreadcrumb(null);
    toggleOffersSection(true);

    const items = state.pageArticles;
    const totalPages = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE));
    if (state.currentPage > totalPages) state.currentPage = totalPages;
    if (state.currentPage < 1) state.currentPage = 1;

    const startIdx = (state.currentPage - 1) * ITEMS_PER_PAGE;
    const pagedItems = items.slice(startIdx, startIdx + ITEMS_PER_PAGE);

    const cardsHtml = pagedItems.length
      ? pagedItems.map((item) => `
          <article class="news-list-card" tabindex="0" role="button" data-article-id="${esc(item.id)}" aria-label="${esc(item.title)}">
            <div class="news-list-thumb">
              <img src="${esc(item.image)}" alt="${esc(item.title)}" loading="lazy" />
            </div>
            <div class="news-list-body">
              <h2 class="news-list-title">${esc(item.title)}</h2>
              <p class="news-list-excerpt">${esc(item.excerpt)}</p>
            </div>
          </article>
        `).join('')
      : '<div class="news-empty-box">Chưa có bài viết mới.</div>';

    let paginationHtml = '';
    if (totalPages > 1) {
      const pageButtons = Array.from({ length: totalPages }, (_, idx) => {
        const pageNum = idx + 1;
        const isActive = pageNum === state.currentPage;
        return `<button type="button" class="news-page-num ${isActive ? 'is-active' : ''}" data-page="${pageNum}" aria-label="Trang ${pageNum}" ${isActive ? 'aria-current="page"' : ''}>${pageNum}</button>`;
      }).join('');
      paginationHtml = `<nav class="news-pagination" aria-label="Phân trang tin tức">${pageButtons}</nav>`;
    }

    root.innerHTML = `
      <div class="news-two-col-grid">
        ${cardsHtml}
      </div>
      ${paginationHtml}
    `;

    root.querySelectorAll('.news-page-num').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetPage = Number(btn.dataset.page);
        if (!targetPage || targetPage === state.currentPage) return;
        state.currentPage = targetPage;
        const url = new URL(location.href);
        if (targetPage > 1) url.searchParams.set('page', String(targetPage));
        else url.searchParams.delete('page');
        history.pushState({}, '', url.toString());
        renderListView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    root.querySelectorAll('.news-list-card').forEach((card) => {
      const open = () => navigateToArticle(card.dataset.articleId);
      card.addEventListener('click', open);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      });
    });
  }

  function buildCarouselSectionHtml(sectionKey, headingText, items, offset) {
    const visibleCount = 4;
    const maxOffset = Math.max(0, items.length - visibleCount);
    const safeOffset = Math.min(Math.max(0, offset), maxOffset);
    const visibleItems = items.slice(safeOffset, safeOffset + visibleCount);

    return `
      <section class="news-carousel-section" data-carousel="${esc(sectionKey)}">
        <h2 class="news-carousel-heading">
          <span class="news-heading-dots" aria-hidden="true">•••</span>
          <span>${esc(headingText)}</span>
          <span class="news-heading-dots" aria-hidden="true">•••</span>
        </h2>
        <div class="news-carousel-wrap">
          <button type="button" class="news-carousel-nav prev" data-nav="prev" data-target="${esc(sectionKey)}" aria-label="Xem bài trước" ${safeOffset === 0 ? 'disabled' : ''}>‹</button>
          <div class="news-related-grid">
            ${visibleItems.map((item) => `
              <article class="news-related-card" data-article-id="${esc(item.id)}" tabindex="0" role="button">
                <div class="news-related-thumb">
                  <img src="${esc(item.image)}" alt="${esc(item.title)}" loading="lazy" />
                </div>
                <h3 class="news-related-title">${esc(item.title)}</h3>
                <time class="news-related-date">${esc(formatDate(item.date))}</time>
              </article>
            `).join('')}
          </div>
          <button type="button" class="news-carousel-nav next" data-nav="next" data-target="${esc(sectionKey)}" aria-label="Xem bài tiếp theo" ${safeOffset >= maxOffset ? 'disabled' : ''}>›</button>
        </div>
        <div class="news-carousel-footer">
          <button type="button" class="news-view-all-btn" data-view-all="${esc(sectionKey)}">Xem tất cả</button>
        </div>
      </section>
    `;
  }

  function renderDetailView(article) {
    const root = document.getElementById('news-page-root');
    if (!root) return;

    renderBreadcrumb(article);
    toggleOffersSection(false);

    const relatedInterest = state.allArticles.filter((item) => item.id !== article.id);
    const featuredItems = state.allArticles.filter((item) => item.featured && item.id !== article.id);
    const featuredPool = featuredItems.length >= 4 ? featuredItems : relatedInterest;

    root.innerHTML = `
      <article class="news-article-box">
        <h1 class="news-article-title">${esc(article.title)}</h1>
        <time class="news-article-date">${esc(formatDate(article.date))}</time>
        <div class="news-article-content">
          ${article.detailHtml}
        </div>
      </article>

      ${buildCarouselSectionHtml('interest', 'Có thể bạn quan tâm', relatedInterest, state.interestOffset)}
      ${buildCarouselSectionHtml('featured', 'Bài viết nổi bật', featuredPool, state.featuredOffset)}
    `;

    root.querySelectorAll('.news-related-card').forEach((card) => {
      const open = () => navigateToArticle(card.dataset.articleId);
      card.addEventListener('click', open);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      });
    });

    root.querySelectorAll('.news-view-all-btn').forEach((btn) => {
      btn.addEventListener('click', () => navigateToList());
    });

    root.querySelectorAll('.news-carousel-nav').forEach((navBtn) => {
      navBtn.addEventListener('click', () => {
        const target = navBtn.dataset.target;
        const dir = navBtn.dataset.nav === 'next' ? 1 : -1;
        if (target === 'interest') {
          const max = Math.max(0, relatedInterest.length - 4);
          state.interestOffset = Math.min(Math.max(0, state.interestOffset + dir), max);
        } else {
          const max = Math.max(0, featuredPool.length - 4);
          state.featuredOffset = Math.min(Math.max(0, state.featuredOffset + dir), max);
        }
        renderDetailView(article);
      });
    });
  }

  function navigateToArticle(id) {
    const article = state.allArticles.find((item) => item.id === String(id));
    if (!article) {
      navigateToList();
      return;
    }
    state.selectedId = article.id;
    state.interestOffset = 0;
    state.featuredOffset = 0;
    const url = new URL(location.href);
    url.searchParams.set('id', article.id);
    history.pushState({ id: article.id }, '', url.toString());
    renderDetailView(article);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function navigateToList() {
    state.selectedId = null;
    state.currentPage = 1;
    const url = new URL(location.href);
    url.searchParams.delete('id');
    url.searchParams.delete('page');
    history.pushState({}, '', url.toString());
    renderListView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function syncViewFromUrl() {
    const params = new URLSearchParams(location.search);
    const id = params.get('id');
    const pageParam = Number(params.get('page'));
    state.currentPage = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
    if (id) {
      const found = state.allArticles.find((item) => item.id === String(id));
      if (found) {
        state.selectedId = found.id;
        renderDetailView(found);
        return;
      }
    }
    state.selectedId = null;
    renderListView();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    await fetchAllArticles();
    syncViewFromUrl();
    window.addEventListener('popstate', syncViewFromUrl);
  });
})();
