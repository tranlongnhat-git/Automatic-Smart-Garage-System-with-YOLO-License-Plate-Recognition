-- =========================
-- Bảng lưu biển số được phép mở cửa
-- =========================
CREATE TABLE IF NOT EXISTS allowed_plates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate VARCHAR(20) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Dữ liệu mẫu
INSERT INTO allowed_plates (plate) VALUES
('29A12345'),
('51H56789'),
('43F88888');

-- =========================
-- Bảng lưu lịch sử mở cửa
-- =========================
CREATE TABLE IF NOT EXISTS door_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate VARCHAR(20),
    action VARCHAR(20),
    source VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =========================
-- Bảng lưu lịch sử xe vào nhà xe
-- =========================
CREATE TABLE IF NOT EXISTS parking_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate VARCHAR(20) NOT NULL,
    time_in TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    source VARCHAR(20)
);
