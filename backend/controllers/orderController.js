/**
 * ============================================================
 *  BÁNH FG – CONTROLLER THANH TOÁN & ĐƠN HÀNG
 *  Phụ trách: Đàm Quang Trung (Module 3)
 *  File: controllers/orderController.js
 * ============================================================
 */
const { sql, getPool } = require('../config/database');

async function deductOrderStock(transaction, items) {
  for (const item of items) {
    let remaining = Number(item.SoLuong);
    const stocks = await new sql.Request(transaction)
      .input('productId', sql.Int, item.MaSP)
      .query(`
        SELECT MaCuaHang, SoLuongCo
        FROM dbo.CUAHANG_SANPHAM WITH (UPDLOCK, HOLDLOCK)
        WHERE MaSP = @productId AND SoLuongCo > 0
        ORDER BY MaCuaHang
      `);

    for (const stock of stocks.recordset) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, Number(stock.SoLuongCo));
      await new sql.Request(transaction)
        .input('productId', sql.Int, item.MaSP)
        .input('storeId', sql.Int, stock.MaCuaHang)
        .input('take', sql.Int, take)
        .query(`
          UPDATE dbo.CUAHANG_SANPHAM
          SET SoLuongCo = SoLuongCo - @take
          WHERE MaSP = @productId AND MaCuaHang = @storeId AND SoLuongCo >= @take
        `);
      remaining -= take;
    }

    if (remaining > 0) {
      const error = new Error(`Sản phẩm #${item.MaSP} không đủ tồn kho để đặt số lượng này.`);
      error.status = 409;
      throw error;
    }
  }
}

// 1. LẤY DANH SÁCH ĐỊA CHỈ GIAO HÀNG (GET /api/orders/addresses)
exports.getAddresses = async (req, res) => {
  try {
    const maKhachHang = req.user.maKhachHang;
    const pool = await getPool();

    const result = await pool
      .request()
      .input('maKh', sql.Int, maKhachHang)
      .query(`
        SELECT MaDiaChi, NguoiNhan, SoDT, DiaChi, MacDinh 
        FROM dbo.DIA_CHI 
        WHERE MaKhachHang = @maKh
        ORDER BY MacDinh DESC, MaDiaChi DESC
      `);

    return res.json({
      success: true,
      data: result.recordset,
      message: 'Lấy danh sách địa chỉ thành công',
    });
  } catch (err) {
    console.error('[orderController.getAddresses] Lỗi:', err);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi khi lấy danh sách địa chỉ: ' + err.message,
    });
  }
};

// 2. THÊM ĐỊA CHỈ MỚI (POST /api/orders/addresses)
exports.addAddress = async (req, res) => {
  try {
    const maKhachHang = req.user.maKhachHang;
    const { nguoiNhan, soDT, diaChi, macDinh = 0 } = req.body;

    if (!nguoiNhan || !soDT || !diaChi) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Vui lòng cung cấp đầy đủ: Tên người nhận, Số điện thoại và Địa chỉ',
      });
    }

    const pool = await getPool();

    // Nếu đặt là mặc định, reset các địa chỉ cũ
    if (macDinh) {
      await pool
        .request()
        .input('maKh', sql.Int, maKhachHang)
        .query(`UPDATE dbo.DIA_CHI SET MacDinh = 0 WHERE MaKhachHang = @maKh`);
    }

    const nextIdRes = await pool.query(`SELECT ISNULL(MAX(MaDiaChi), 0) + 1 AS nextId FROM dbo.DIA_CHI`);
    const nextDiaChiId = nextIdRes.recordset[0].nextId;

    await pool
      .request()
      .input('maDc', sql.Int, nextDiaChiId)
      .input('nguoiNhan', sql.NVarChar(150), nguoiNhan.trim())
      .input('soDT', sql.VarChar(20), soDT.trim())
      .input('diaChi', sql.NVarChar(300), diaChi.trim())
      .input('macDinh', sql.Bit, macDinh ? 1 : 0)
      .input('maKh', sql.Int, maKhachHang)
      .query(`
        INSERT INTO dbo.DIA_CHI (MaDiaChi, NguoiNhan, SoDT, DiaChi, MacDinh, MaKhachHang)
        VALUES (@maDc, @nguoiNhan, @soDT, @diaChi, @macDinh, @maKh)
      `);

    return res.status(201).json({
      success: true,
      data: { maDiaChi: nextDiaChiId },
      message: 'Thêm địa chỉ giao hàng thành công',
    });
  } catch (err) {
    console.error('[orderController.addAddress] Lỗi:', err);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi khi thêm địa chỉ: ' + err.message,
    });
  }
};

async function getCustomerCartItemsForCoupon(pool, maKhachHang) {
  const result = await pool.request().input('maKh', sql.Int, maKhachHang).query(`
    SELECT
      sgh.MaSP,
      sgh.SoLuong,
      sp.TenSP,
      sp.DonGia,
      lc.TenLoai,
      lcha.TenLoaiCha
    FROM dbo.GIO_HANG gh
    JOIN dbo.SP_GH sgh ON sgh.MaGioHang = gh.MaGioHang
    JOIN dbo.SAN_PHAM sp ON sp.MaSP = sgh.MaSP
    LEFT JOIN dbo.LOAI_CON lc ON sp.MaLoai = lc.MaLoai
    LEFT JOIN dbo.LOAI_CHA lcha ON lc.MaLoaiCha = lcha.MaLoaiCha
    WHERE gh.MaKhachHang = @maKh
  `);
  return result.recordset || [];
}

function itemMatchesCakeType(item, typeKey) {
  const haystack = `${item.TenLoaiCha || ''} ${item.TenLoai || ''} ${item.TenSP || ''}`.toLocaleLowerCase('vi-VN');
  if (typeKey === 'banh_kem') {
    return haystack.includes('bánh kem') || haystack.includes('sinh nhật');
  }
  if (typeKey === 'banh_ngot') {
    return haystack.includes('bánh ngọt') || haystack.includes('tráng miệng') || haystack.includes('bánh tươi ngọt')
      || haystack.includes('mousse') || haystack.includes('tiramisu') || haystack.includes('chiffon')
      || haystack.includes('opera') || haystack.includes('madeleine') || haystack.includes('bánh cuộn')
      || haystack.includes('donut');
  }
  if (typeKey === 'banh_mi') {
    return haystack.includes('bánh mì') || haystack.includes('sandwich') || haystack.includes('croissant')
      || haystack.includes('burger') || haystack.includes('hotdog') || haystack.includes('pizza');
  }
  if (typeKey === 'banh_tuoi') {
    return haystack.includes('bánh tươi') || haystack.includes('bánh mì');
  }
  return true;
}

function evaluateCouponForCart(coupon, cartItems, subtotal) {
  const now = new Date();
  if (!coupon || coupon.TrangThai !== 'Đang áp dụng' || Number(coupon.SoLuong) <= 0) {
    return { eligible: false, discount: 0, reason: 'Mã giảm giá đã hết lượt hoặc ngừng áp dụng.' };
  }

  const startDate = new Date(coupon.NgayBatDau);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(coupon.NgayKetThuc);
  endDate.setHours(23, 59, 59, 999);
  if (now < startDate || now > endDate) {
    return { eligible: false, discount: 0, reason: 'Mã giảm giá chưa tới thời gian hoặc đã hết hạn.' };
  }

  const moTaLower = String(coupon.MoTa || '').toLocaleLowerCase('vi-VN');
  const minMatch = moTaLower.match(/từ\s+([\d.]+)\s*vnđ/);
  const minOrder = Number(coupon.DonToiThieu ?? (minMatch ? minMatch[1].replace(/\./g, '') : 0));
  if (subtotal < minOrder) {
    return {
      eligible: false,
      discount: 0,
      reason: `Đơn hàng cần đạt tối thiểu ${minOrder.toLocaleString('vi-VN')}đ để dùng mã này.`,
    };
  }

  // Kiểm tra điều kiện số lượng sản phẩm (ví dụ: "từ 3 sản phẩm")
  const qtyMatch = moTaLower.match(/từ\s+(\d+)\s+sản phẩm/);
  if (qtyMatch) {
    const requiredQty = Number(qtyMatch[1]);
    const totalQty = cartItems.reduce((sum, item) => sum + Number(item.SoLuong || 0), 0);
    if (totalQty < requiredQty) {
      return {
        eligible: false,
        discount: 0,
        reason: `Cần tối thiểu ${requiredQty} sản phẩm trong giỏ hàng (hiện có ${totalQty}).`,
      };
    }
  }

  // Kiểm tra điều kiện loại bánh áp dụng trong mô tả
  const typeRules = [
    { key: 'banh_kem', label: 'Bánh kem', regex: /bánh kem/ },
    { key: 'banh_ngot', label: 'Bánh ngọt', regex: /bánh ngọt/ },
    { key: 'banh_mi', label: 'Bánh mì', regex: /bánh mì/ },
    { key: 'banh_tuoi', label: 'Bánh tươi', regex: /bánh tươi/ },
  ];
  const requiredTypes = typeRules.filter((rule) => rule.regex.test(moTaLower));
  if (requiredTypes.length > 0) {
    const hasMatchingItem = cartItems.some((item) =>
      requiredTypes.some((rule) => itemMatchesCakeType(item, rule.key))
    );
    if (!hasMatchingItem) {
      return {
        eligible: false,
        discount: 0,
        reason: `Chỉ áp dụng cho đơn có ${requiredTypes.map((r) => r.label).join(' hoặc ')}.`,
      };
    }
  }

  let discount = 0;
  const pctMatch = moTaLower.match(/giảm\s+(\d+)%/);
  const amtMatch = moTaLower.match(/giảm\s+([\d.]+)\s*vnđ/);
  if (coupon.LoaiGiam === 'PHAN_TRAM' || (!coupon.LoaiGiam && pctMatch)) {
    const pct = Number(coupon.GiaTriGiam ?? (pctMatch ? pctMatch[1] : 0));
    discount = (subtotal * pct) / 100;
  } else if (coupon.GiaTriGiam != null || amtMatch) {
    discount = Number(coupon.GiaTriGiam ?? (amtMatch ? amtMatch[1].replace(/\./g, '') : 0));
  }
  if (coupon.GiamToiDa) discount = Math.min(discount, Number(coupon.GiamToiDa));
  discount = Math.round(Math.min(subtotal, Math.max(0, discount)));

  return { eligible: true, discount, reason: '' };
}

// LẤY DANH SÁCH MÃ GIẢM GIÁ CÒN HIỆU LỰC CHO GIỎ HÀNG (GET /api/orders/available-discounts)
exports.getAvailableDiscounts = async (req, res) => {
  try {
    const pool = await getPool();
    const [couponsRes, cartItems] = await Promise.all([
      pool.request().query(`
        SELECT
          MaGiamGia,
          TenMaGG,
          MoTa,
          SoLuong,
          TrangThai,
          NgayBatDau,
          NgayKetThuc
        FROM dbo.GIAM_GIA
        WHERE TrangThai = N'Đang áp dụng'
          AND SoLuong > 0
          AND CONVERT(date, SYSDATETIME()) BETWEEN NgayBatDau AND NgayKetThuc
        ORDER BY NgayKetThuc ASC, MaGiamGia ASC
      `),
      getCustomerCartItemsForCoupon(pool, req.user.maKhachHang),
    ]);

    const subtotal = cartItems.reduce((sum, item) => sum + Number(item.DonGia) * Number(item.SoLuong), 0);

    const evaluated = (couponsRes.recordset || []).map((coupon) => {
      const check = evaluateCouponForCart(coupon, cartItems, subtotal);
      return {
        maGiamGia: coupon.MaGiamGia,
        tenMaGG: coupon.TenMaGG,
        moTa: coupon.MoTa,
        soLuong: coupon.SoLuong,
        ngayBatDau: coupon.NgayBatDau,
        ngayKetThuc: coupon.NgayKetThuc,
        eligible: check.eligible,
        estimatedDiscount: check.discount,
        reason: check.reason,
      };
    })
      .filter((item) => item.eligible)
      .sort((a, b) => b.estimatedDiscount - a.estimatedDiscount);

    return res.json({
      success: true,
      data: evaluated,
      message: 'Lấy danh sách mã giảm giá còn hiệu lực thành công',
    });
  } catch (err) {
    console.error('[orderController.getAvailableDiscounts] Lỗi:', err);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi khi tải danh sách mã giảm giá: ' + err.message,
    });
  }
};

// 3. KIỂM TRA MÃ GIẢM GIÁ (POST /api/orders/validate-discount)
exports.validateDiscount = async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Vui lòng nhập mã giảm giá',
      });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('code', sql.NVarChar(100), code.trim().toUpperCase())
      .query(`
        SELECT 
          MaGiamGia, 
          TenMaGG, 
          MoTa, 
          SoLuong, 
          TrangThai, 
          NgayBatDau, 
          NgayKetThuc
        FROM dbo.GIAM_GIA
        WHERE UPPER(TenMaGG) = @code
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Mã giảm giá không tồn tại',
      });
    }

    const coupon = result.recordset[0];
    const cartItems = await getCustomerCartItemsForCoupon(pool, req.user.maKhachHang);
    const subtotal = cartItems.reduce((sum, item) => sum + Number(item.DonGia) * Number(item.SoLuong), 0);
    const check = evaluateCouponForCart(coupon, cartItems, subtotal);

    if (!check.eligible) {
      return res.status(400).json({
        success: false,
        data: null,
        message: check.reason || 'Mã giảm giá không đủ điều kiện áp dụng',
      });
    }

    return res.json({
      success: true,
      data: {
        maGiamGia: coupon.MaGiamGia,
        tenMaGG: coupon.TenMaGG,
        moTa: coupon.MoTa,
        giamGiaTien: check.discount,
      },
      message: `Áp dụng thành công mã ưu đãi: ${coupon.TenMaGG}`,
    });
  } catch (err) {
    console.error('[orderController.validateDiscount] Lỗi:', err);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi khi kiểm tra mã giảm giá: ' + err.message,
    });
  }
};

// 4. TIẾN HÀNH ĐẶT HÀNG & TẠO ĐƠN (POST /api/orders)
exports.createOrder = async (req, res) => {
  try {
    const maKhachHang = req.user.maKhachHang;
    const { maDiaChi, maGiamGia, phuongThucThanhToan, ngayNhanHang, khungGioNhan, ghiChu, htVanChuyen = 'Giao hàng tiêu chuẩn' } = req.body;

    if (!maDiaChi) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Vui lòng chọn hoặc thêm địa chỉ nhận hàng',
      });
    }

    const pool = await getPool();

    // 1. Lấy giỏ hàng hiện tại
    const cartRes = await pool
      .request()
      .input('maKh', sql.Int, maKhachHang)
      .query(`SELECT MaGioHang FROM dbo.GIO_HANG WHERE MaKhachHang = @maKh`);

    if (cartRes.recordset.length === 0) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Giỏ hàng của bạn đang trống',
      });
    }

    const maGioHang = cartRes.recordset[0].MaGioHang;

    const itemsRes = await pool
      .request()
      .input('maGh', sql.Int, maGioHang)
      .query(`SELECT sp.MaSP, sgh.SoLuong, sp.DonGia FROM dbo.SP_GH sgh JOIN dbo.SAN_PHAM sp ON sp.MaSP=sgh.MaSP WHERE sgh.MaGioHang = @maGh`);

    const items = itemsRes.recordset;
    if (items.length === 0) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Giỏ hàng của bạn chưa có sản phẩm nào để đặt hàng',
      });
    }

    // 2. Tính tổng tiền
    let tongTien = items.reduce((sum, it) => sum + Number(it.DonGia) * it.SoLuong, 0);
    const tamTinh = tongTien;
    let tienGiam = 0;

    // 3. Thực thi Transaction tạo DON_HANG + DH_SP + THANH_TOAN + xóa SP_GH
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      // Kiểm tra tồn kho khi lập đơn; hàng chỉ bị trừ khi đơn được xác nhận đã thanh toán.
      const txAddress = await new sql.Request(transaction).input('addressId', sql.Int, Number(maDiaChi)).input('customerId', sql.Int, maKhachHang).query('SELECT MaDiaChi FROM dbo.DIA_CHI WHERE MaDiaChi=@addressId AND MaKhachHang=@customerId');
      if (!txAddress.recordset.length) { const error = new Error('Địa chỉ nhận hàng không hợp lệ.'); error.status = 400; throw error; }
      for (const item of items) {
        const stocks = await new sql.Request(transaction).input('productId', sql.Int, item.MaSP).query(`SELECT MaCuaHang,SoLuongCo FROM dbo.CUAHANG_SANPHAM WITH (UPDLOCK,HOLDLOCK) WHERE MaSP=@productId AND SoLuongCo>0 ORDER BY MaCuaHang`);
        const available = stocks.recordset.reduce((sum, stock) => sum + Math.max(0, Number(stock.SoLuongCo) || 0), 0);
        if (available < Number(item.SoLuong)) { const error = new Error(`Sản phẩm #${item.MaSP} không đủ tồn kho để đặt số lượng này. Hiện còn ${available} cái.`); error.status = 409; throw error; }
      }

      // Khóa lượt mã trong giao dịch để tránh hai đơn dùng mất cùng lượt cuối.
      if (maGiamGia) {
        const couponResult = await new sql.Request(transaction).input('couponId', sql.Int, Number(maGiamGia)).query(`SELECT MaGiamGia,TenMaGG,MoTa,SoLuong,TrangThai,NgayBatDau,NgayKetThuc FROM dbo.GIAM_GIA WITH (UPDLOCK,HOLDLOCK) WHERE MaGiamGia=@couponId`);
        const coupon = couponResult.recordset[0];
        const cartItemsForCheck = await getCustomerCartItemsForCoupon(pool, maKhachHang);
        const check = evaluateCouponForCart(coupon, cartItemsForCheck.length ? cartItemsForCheck : items, tamTinh);
        if (!check.eligible) { const error = new Error(check.reason || 'Mã giảm giá không còn hiệu lực hoặc không đủ điều kiện.'); error.status = 400; throw error; }
        tienGiam = check.discount;
        tongTien = Math.max(0, tamTinh - tienGiam);
        await new sql.Request(transaction).input('couponId', sql.Int, Number(maGiamGia)).query('UPDATE dbo.GIAM_GIA SET SoLuong=SoLuong-1 WHERE MaGiamGia=@couponId AND SoLuong>0');
      }
      // Mã đơn hàng tiếp theo
      const reqMaxDh = new sql.Request(transaction);
      const resMaxDh = await reqMaxDh.query(`SELECT ISNULL(MAX(MaDH), 0) + 1 AS nextId FROM dbo.DON_HANG`);
      const nextDhId = resMaxDh.recordset[0].nextId;

      const phuongThuc = phuongThucThanhToan === 'Chuyển khoản' ? 'Chuyển khoản' : 'COD';
      const bankConfigured = Boolean(process.env.BANK_NAME && process.env.BANK_ACCOUNT && process.env.BANK_HOLDER);

      // Insert DON_HANG
      const reqDh = new sql.Request(transaction);
      reqDh.input('maDh', sql.Int, nextDhId);
      reqDh.input('maDc', sql.Int, parseInt(maDiaChi, 10));
      reqDh.input('maGg', sql.Int, maGiamGia ? parseInt(maGiamGia, 10) : null);
      reqDh.input('maKh', sql.Int, maKhachHang);
      reqDh.input('ttGiao', sql.NVarChar(50), 'Đang xử lý');
      reqDh.input('tongTien', sql.Decimal(18, 2), tongTien);
      reqDh.input('htVc', sql.NVarChar(100), htVanChuyen);
      reqDh.input('htTt', sql.NVarChar(100), phuongThuc);
      reqDh.input('ngayNhanHang', sql.Date, ngayNhanHang || null);
      reqDh.input('khungGioNhan', sql.NVarChar(50), khungGioNhan || null);
      reqDh.input('ghiChu', sql.NVarChar(300), ghiChu || 'Đặt qua website');

      await reqDh.query(`
        INSERT INTO dbo.DON_HANG (MaDH, MaDiaChi, MaGiamGia, MaKhachHang, TT_GiaoHang, TongTien, HT_VanChuyen, HT_ThanhToan, ThoiGianDat, NgayNhanHang, KhungGioNhan, GhiChu)
        VALUES (@maDh, @maDc, @maGg, @maKh, @ttGiao, @tongTien, @htVc, @htTt, SYSDATETIME(), @ngayNhanHang, @khungGioNhan, @ghiChu)
      `);

      // Insert DH_SP (Chi tiết từng món trong đơn)
      for (const item of items) {
        const reqDhSp = new sql.Request(transaction);
        const thanhTien = Number(item.DonGia) * item.SoLuong;
        reqDhSp.input('maSp', sql.Int, item.MaSP);
        reqDhSp.input('maDh', sql.Int, nextDhId);
        reqDhSp.input('soLuong', sql.Int, item.SoLuong);
        reqDhSp.input('donGia', sql.Decimal(18, 2), item.DonGia);
        reqDhSp.input('thanhTien', sql.Decimal(18, 2), thanhTien);

        await reqDhSp.query(`
          INSERT INTO dbo.DH_SP (MaSP, MaDH, SoLuong, DonGia, ThanhTien)
          VALUES (@maSp, @maDh, @soLuong, @donGia, @thanhTien)
        `);
      }

      // Hoàn tất đơn hàng: trừ tồn kho ngay trong cùng transaction tạo đơn.
      await deductOrderStock(transaction, items);

      // Insert THANH_TOAN
      const reqMaxTt = new sql.Request(transaction);
      const resMaxTt = await reqMaxTt.query(`SELECT ISNULL(MAX(MaThanhToan), 0) + 1 AS nextId FROM dbo.THANH_TOAN`);
      const nextTtId = resMaxTt.recordset[0].nextId;

      const reqTt = new sql.Request(transaction);
      reqTt.input('maTt', sql.Int, nextTtId);
      reqTt.input('phuongThuc', sql.NVarChar(100), phuongThuc);
      reqTt.input('soTien', sql.Decimal(18, 2), tongTien);
      reqTt.input('trangThai', sql.NVarChar(50), phuongThuc === 'COD' ? 'Chờ thanh toán' : 'Chờ chuyển khoản');
      reqTt.input('maGd', sql.NVarChar(100), `FG-ORDER-${Date.now()}`);
      reqTt.input('maDh', sql.Int, nextDhId);

      await reqTt.query(`
        INSERT INTO dbo.THANH_TOAN (MaThanhToan, PhuongThuc, SoTien, ThoiGian, TrangThai, MaGiaoDich, MaDH)
        VALUES (@maTt, @phuongThuc, @soTien, SYSDATETIME(), @trangThai, @maGd, @maDh)
      `);

      // Xóa các mặt hàng trong giỏ sau khi đặt đơn thành công
      const reqClear = new sql.Request(transaction);
      reqClear.input('maGh', sql.Int, maGioHang);
      await reqClear.query(`DELETE FROM dbo.SP_GH WHERE MaGioHang = @maGh`);

      await transaction.commit();

      return res.status(201).json({
        success: true,
        data: {
          maDH: nextDhId,
          tongTien,
          phuongThuc,
          thongTinChuyenKhoan:
            phuongThuc === 'Chuyển khoản' && bankConfigured
              ? {
                  soTaiKhoan: process.env.BANK_ACCOUNT,
                  nganHang: process.env.BANK_NAME,
                  chuTaiKhoan: process.env.BANK_HOLDER,
                  soTien: tongTien,
                  noiDung: `FG ${nextDhId}`,
                }
              : null,
          ghiChuThanhToan: phuongThuc === 'Chuyển khoản' && !bankConfigured ? 'Đơn hàng đã được ghi nhận. Cửa hàng sẽ liên hệ để xác nhận thông tin chuyển khoản.' : null,
        },
        message: 'Đặt hàng thành công! Cảm ơn bạn đã lựa chọn Bánh Fresh Garden.',
      });
    } catch (innerErr) {
      await transaction.rollback();
      throw innerErr;
    }
  } catch (err) {
    console.error('[orderController.createOrder] Lỗi:', err);
    return res.status(err.status || 500).json({
      success: false,
      data: null,
      message: 'Lỗi khi tạo đơn hàng: ' + err.message,
    });
  }
};

// 5. XEM LỊCH SỬ ĐƠN HÀNG CỦA TÔI (GET /api/orders)
exports.getMyOrders = async (req, res) => {
  try {
    const maKhachHang = req.user.maKhachHang;
    const pool = await getPool();

    const result = await pool
      .request()
      .input('maKh', sql.Int, maKhachHang)
      .query(`
        SELECT 
          dh.MaDH,
          dh.TongTien,
          dh.TT_GiaoHang,
          dh.HT_ThanhToan,
          CONVERT(char(10), dh.ThoiGianDat, 23) AS ThoiGianDat,
          CONVERT(char(10), dh.NgayNhanHang, 23) AS NgayNhanHang,
          dh.KhungGioNhan,
          MAX(CASE WHEN dh.TT_GiaoHang = N'Đang xử lý' AND DATEADD(MINUTE, 2, dh.ThoiGianDat) > SYSDATETIME()
            THEN DATEDIFF(SECOND, SYSDATETIME(), DATEADD(MINUTE, 2, dh.ThoiGianDat)) ELSE 0 END) AS SoGiayHuyConLai,
          dc.DiaChi,
          dc.NguoiNhan,
          dc.SoDT,
          COUNT(dhsp.MaSP) AS TongLoaiSanPham
        FROM dbo.DON_HANG dh
        INNER JOIN dbo.DIA_CHI dc ON dh.MaDiaChi = dc.MaDiaChi
        LEFT JOIN dbo.DH_SP dhsp ON dh.MaDH = dhsp.MaDH
        WHERE dh.MaKhachHang = @maKh
        GROUP BY 
          dh.MaDH, dh.TongTien, dh.TT_GiaoHang, dh.HT_ThanhToan, 
          dh.ThoiGianDat, dh.NgayNhanHang, dh.KhungGioNhan,
          dc.DiaChi, dc.NguoiNhan, dc.SoDT
        ORDER BY dh.ThoiGianDat DESC
      `);

    return res.json({
      success: true,
      data: result.recordset,
      message: 'Lấy lịch sử đơn hàng thành công',
    });
  } catch (err) {
    console.error('[orderController.getMyOrders] Lỗi:', err);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi khi lấy danh sách đơn hàng: ' + err.message,
    });
  }
};

// Khách chỉ được hủy đơn đang xử lý trong vòng 2 phút tính theo giờ máy chủ.
exports.cancelMyOrder = async (req, res) => {
  const orderId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(orderId) || orderId < 1) {
    return res.status(400).json({ success: false, message: 'Mã đơn hàng không hợp lệ.' });
  }

  let transaction;
  try {
    const pool = await getPool();
    transaction = new sql.Transaction(pool);
    await transaction.begin();
    const orderResult = await new sql.Request(transaction)
      .input('orderId', sql.Int, orderId)
      .input('customerId', sql.Int, req.user.maKhachHang)
      .query(`
        SELECT dh.MaDH, dh.TT_GiaoHang, dh.MaGiamGia, tt.TrangThai AS TrangThaiThanhToan
        FROM dbo.DON_HANG dh WITH (UPDLOCK, HOLDLOCK)
        LEFT JOIN dbo.THANH_TOAN tt WITH (UPDLOCK, HOLDLOCK) ON tt.MaDH = dh.MaDH
        WHERE dh.MaDH = @orderId AND dh.MaKhachHang = @customerId
      `);
    const order = orderResult.recordset[0];
    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng.' });
    }
    if (order.TT_GiaoHang !== 'Đang xử lý') {
      await transaction.rollback();
      return res.status(409).json({ success: false, message: 'Đơn hàng không còn ở trạng thái có thể hủy.' });
    }

    const deadline = await new sql.Request(transaction)
      .input('orderId', sql.Int, orderId)
      .query(`SELECT CASE WHEN DATEADD(MINUTE, 2, ThoiGianDat) > SYSDATETIME()
        THEN 1 ELSE 0 END AS ConHan FROM dbo.DON_HANG WHERE MaDH = @orderId`);
    if (!deadline.recordset[0]?.ConHan) {
      await transaction.rollback();
      return res.status(409).json({ success: false, message: 'Đã quá 2 phút, đơn hàng không thể hủy.' });
    }
    if (order.TrangThaiThanhToan === 'Đã thanh toán' || order.TrangThaiThanhToan === 'Đã hoàn tiền') {
      await transaction.rollback();
      return res.status(409).json({ success: false, message: 'Đơn đã có giao dịch thanh toán; vui lòng liên hệ cửa hàng để được hỗ trợ.' });
    }

    const items = await new sql.Request(transaction)
      .input('orderId', sql.Int, orderId)
      .query('SELECT MaSP, SoLuong FROM dbo.DH_SP WHERE MaDH = @orderId');
    for (const item of items.recordset) {
      await new sql.Request(transaction)
        .input('productId', sql.Int, item.MaSP)
        .input('quantity', sql.Int, item.SoLuong)
        .query(`
          DECLARE @store INT = (SELECT TOP 1 MaCuaHang FROM dbo.CUA_HANG ORDER BY MaCuaHang);
          IF @store IS NOT NULL AND EXISTS (
            SELECT 1 FROM dbo.CUAHANG_SANPHAM WITH (UPDLOCK, HOLDLOCK) WHERE MaCuaHang = @store AND MaSP = @productId
          )
            UPDATE dbo.CUAHANG_SANPHAM SET SoLuongCo = SoLuongCo + @quantity WHERE MaCuaHang = @store AND MaSP = @productId;
          ELSE IF @store IS NOT NULL
            INSERT INTO dbo.CUAHANG_SANPHAM (MaCuaHang, MaSP, SoLuongCo) VALUES (@store, @productId, @quantity);
        `);
    }
    if (order.MaGiamGia) {
      await new sql.Request(transaction)
        .input('couponId', sql.Int, order.MaGiamGia)
        .query('UPDATE dbo.GIAM_GIA SET SoLuong = SoLuong + 1 WHERE MaGiamGia = @couponId');
    }
    await new sql.Request(transaction)
      .input('orderId', sql.Int, orderId)
      .query("UPDATE dbo.DON_HANG SET TT_GiaoHang = N'Đã hủy' WHERE MaDH = @orderId");
    await new sql.Request(transaction)
      .input('orderId', sql.Int, orderId)
      .query("UPDATE dbo.THANH_TOAN SET TrangThai = N'Đã hủy' WHERE MaDH = @orderId AND TrangThai <> N'Đã thanh toán'");

    await transaction.commit();
    return res.json({ success: true, message: 'Đã hủy đơn hàng thành công.' });
  } catch (err) {
    try { await transaction?.rollback(); } catch (_) {}
    console.error('[orderController.cancelMyOrder] Lỗi:', err);
    return res.status(500).json({ success: false, message: 'Không thể hủy đơn hàng lúc này.' });
  }
};

// 6. XEM CHI TIẾT 1 ĐƠN HÀNG (GET /api/orders/:id)
exports.getOrderDetails = async (req, res) => {
  try {
    const maKhachHang = req.user.maKhachHang;
    const orderId = parseInt(req.params.id, 10);
    const pool = await getPool();

    const orderRes = await pool
      .request()
      .input('maDh', sql.Int, orderId)
      .input('maKh', sql.Int, maKhachHang)
      .query(`
        SELECT 
          dh.*,
          dc.NguoiNhan,
          dc.SoDT,
          dc.DiaChi,
          tt.TrangThai AS TrangThaiThanhToan,
          tt.MaGiaoDich
        FROM dbo.DON_HANG dh
        INNER JOIN dbo.DIA_CHI dc ON dh.MaDiaChi = dc.MaDiaChi
        LEFT JOIN dbo.THANH_TOAN tt ON dh.MaDH = tt.MaDH
        WHERE dh.MaDH = @maDh AND dh.MaKhachHang = @maKh
      `);

    if (orderRes.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Không tìm thấy đơn hàng này',
      });
    }

    const order = orderRes.recordset[0];

    // Lấy chi tiết các sản phẩm
    const itemsRes = await pool
      .request()
      .input('maDh', sql.Int, orderId)
      .query(`
        SELECT 
          dhsp.MaSP,
          dhsp.SoLuong,
          dhsp.DonGia,
          dhsp.ThanhTien,
          sp.TenSP,
          sp.DonViTinh,
          anh.DuongDan AS HinhAnh
        FROM dbo.DH_SP dhsp
        INNER JOIN dbo.SAN_PHAM sp ON dhsp.MaSP = sp.MaSP
        LEFT JOIN (
          SELECT MaSP, MIN(DuongDan) AS DuongDan 
          FROM dbo.ANH 
          WHERE MaSP IS NOT NULL 
          GROUP BY MaSP
        ) anh ON sp.MaSP = anh.MaSP
        WHERE dhsp.MaDH = @maDh
      `);

    order.sanPham = itemsRes.recordset;

    return res.json({
      success: true,
      data: order,
      message: 'Lấy chi tiết đơn hàng thành công',
    });
  } catch (err) {
    console.error('[orderController.getOrderDetails] Lỗi:', err);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Lỗi khi lấy chi tiết đơn hàng: ' + err.message,
    });
  }
};
