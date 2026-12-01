const { getPool } = require('../config/database');

const IDLE_TIMEOUT_MINUTES = 30;
const CHECK_INTERVAL_MS = 60 * 1000;

let intervalId = null;
let isRunning = false;

async function closeIdleChatSessions() {
  if (isRunning) return;
  isRunning = true;

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('idleMinutes', IDLE_TIMEOUT_MINUTES)
      .query(`
        UPDATE pc
        SET TrangThai = N'Đã kết thúc',
            ThoiGianKetThuc = SYSDATETIME()
        FROM dbo.PHIEN_CHAT AS pc
        WHERE pc.TrangThai = N'Đang hoạt động'
          AND pc.ThoiGianKetThuc IS NULL
          AND COALESCE(
            (
              SELECT MAX(tn.ThoiGianGui)
              FROM dbo.TIN_NHAN_CHAT AS tn
              WHERE tn.MaPhien = pc.MaPhien
            ),
            pc.ThoiGianBatDau
          ) <= DATEADD(MINUTE, -@idleMinutes, SYSDATETIME());
      `);

    if (result.rowsAffected[0] > 0) {
      console.log(`[ChatSessionScheduler] Đã kết thúc ${result.rowsAffected[0]} phiên chat không hoạt động.`);
    }
  } catch (error) {
    console.error('[ChatSessionScheduler] Không thể cập nhật phiên chat:', error.message);
  } finally {
    isRunning = false;
  }
}

function startChatSessionScheduler() {
  if (intervalId) return;

  // Chạy một lượt ngay khi backend khởi động, sau đó kiểm tra mỗi phút.
  void closeIdleChatSessions();
  intervalId = setInterval(closeIdleChatSessions, CHECK_INTERVAL_MS);
  intervalId.unref?.();
}

module.exports = { startChatSessionScheduler };
