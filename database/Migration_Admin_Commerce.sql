/* Run once against FreshGardenDB after backing up the database. */
USE FreshGardenDB;
GO

IF COL_LENGTH('dbo.TAI_KHOAN', 'VaiTro') IS NULL
  ALTER TABLE dbo.TAI_KHOAN ADD VaiTro NVARCHAR(30) NOT NULL CONSTRAINT DF_TAI_KHOAN_VaiTro DEFAULT N'KhachHang';

IF OBJECT_ID('dbo.NHAT_KY_LOI', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.NHAT_KY_LOI (
    MaLoi BIGINT IDENTITY(1,1) PRIMARY KEY,
    ThoiGian DATETIME2 NOT NULL CONSTRAINT DF_NHAT_KY_LOI_ThoiGian DEFAULT SYSDATETIME(),
    PhuongThuc NVARCHAR(10) NULL,
    DuongDan NVARCHAR(500) NULL,
    MaKhachHang INT NULL,
    ThongBao NVARCHAR(2000) NOT NULL
  );
END;
GO

/* Promote an existing account only after checking that it belongs to the store administrator. */
-- UPDATE dbo.TAI_KHOAN SET VaiTro = N'QuanTri' WHERE [User] = N'ADMIN_USERNAME';
