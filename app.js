// =========================
// IMPORT
// =========================
const mqtt = require("mqtt");
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");

const app = express();
app.use(cors());
app.use(express.json());

// =========================
// MQTT CONFIG
// =========================
const MQTT_BROKER = "mqtts://edbbea48be36467bb4baeea211156ed0.s1.eu.hivemq.cloud";
const MQTT_USERNAME = "nha_xe_thong_minh";
const MQTT_PASSWORD = "Nhaxe123";
const MQTT_PORT = 8883;

const TOPIC_DOOR = "door/control";      // ESP32
const TOPIC_STATE = "door/state";       // ESP32 gửi trạng thái
const TOPIC_PLATE_NEW = "plate/new";    // Python gửi biển nhận dạng

// =========================
// CONNECT MQTT
// =========================
const client = mqtt.connect(MQTT_BROKER, {
  port: MQTT_PORT,
  username: MQTT_USERNAME,
  password: MQTT_PASSWORD,
  protocol: "mqtts",
});

client.on("connect", () => {
  console.log("✅ Node.js connected to MQTT");
  client.subscribe(TOPIC_STATE);
  client.subscribe(TOPIC_PLATE_NEW);
});

// =========================
// CONNECT MYSQL
// =========================
const db = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "123456",
  database: "parking_system"
});

// =========================
// STATE VARIABLES
// =========================
let currentDoorState = "UNKNOWN";
let lastDetectedPlate = "----";
let newPlateWaiting = false;
let lastPlateTime = 0;

// =========================
// MQTT LISTENER
// =========================
client.on("message", async (topic, message) => {
  const msg = message.toString();

  if (topic === TOPIC_STATE) {
    currentDoorState = msg;
  }

  if (topic === TOPIC_PLATE_NEW) {
    const now = Date.now();
    if (now - lastPlateTime < 2000) return; // tránh spam OCR
    lastPlateTime = now;

    console.log(`📸 Biển phát hiện: ${msg}`);
    lastDetectedPlate = msg;

    try {
      const [rows] = await db.query(
        "SELECT * FROM allowed_plates WHERE plate = ? LIMIT 1",
        [msg]
      );

      if (rows.length > 0) {
        // Biển đã lưu → auto mở cửa + ghi lịch sử vào parking_logs
        console.log(`🟢 Biển ${msg} đã có trong allowed_plates → Auto open`);
        client.publish(TOPIC_DOOR, `OPEN:${msg}`);

        await db.query(
          "INSERT INTO parking_logs (plate, source) VALUES (?, 'AUTO')",
          [msg]
        );

        newPlateWaiting = false;
      } else {
        // Biển mới → chờ xác nhận, chưa lưu vào allowed_plates
        console.log(`🟡 Biển ${msg} là biển mới → chờ xác nhận`);
        newPlateWaiting = true;

        // Không lưu vào parking_logs ngay, chỉ ghi khi mở cửa (WEB)
      }
    } catch (err) {
      console.error("❌ Lỗi MySQL:", err);
    }
  }
});

// =========================
// API: Điều khiển cửa
// =========================
app.get("/status", (req, res) => {
  res.json({
    door: currentDoorState,
    plate: lastDetectedPlate,
    newPlateWaiting
  });
});

app.get("/door/open", (req, res) => {
  newPlateWaiting = false;
  client.publish(TOPIC_DOOR, "OPEN");
  res.json({ ok: true, message: "Đã gửi lệnh mở cửa" });
});

app.get("/door/close", (req, res) => {
  client.publish(TOPIC_DOOR, "CLOSE");
  res.json({ ok: true, message: "Đã gửi lệnh đóng cửa" });
});

app.get("/door/stop", (req, res) => {
  client.publish(TOPIC_DOOR, "STOP");
  res.json({ ok: true, message: "Đã gửi lệnh dừng cửa" });
});

// =========================
// Mở cửa + lưu biển mới (WEB)
// =========================
app.post("/door/open_plate", async (req, res) => {
  const { plate } = req.body;
  if (!plate) return res.json({ ok: false, msg: "Thiếu biển số" });

  try {
    // Lưu vào bảng allowed_plates
    await db.query(
      "INSERT IGNORE INTO allowed_plates (plate) VALUES (?)",
      [plate]
    );

    // Ghi lịch sử vào parking_logs với source = 'WEB'
    await db.query(
      "INSERT INTO parking_logs (plate, source) VALUES (?, 'WEB')",
      [plate]
    );

    client.publish(TOPIC_DOOR, `OPEN:${plate}`);
    newPlateWaiting = false;

    res.json({ ok: true, message: `Đã mở cửa + Lưu biển ${plate}` });
  } catch (err) {
    console.error(err);
    res.json({ ok: false, msg: "Lỗi lưu biển" });
  }
});

// =========================
// Bỏ qua biển mới
// =========================
app.post("/plate/confirm", (req, res) => {
  newPlateWaiting = false;
  res.json({ ok: true, message: "Đã bỏ qua biển số" });
});

// =========================
// API: Lịch sử xe & biển số
// =========================
app.get("/api/parking_logs", async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT plate, time_in, source FROM parking_logs ORDER BY time_in DESC LIMIT 100"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json([]);
  }
});

app.get("/api/allowed_plates", async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT plate, created_at FROM allowed_plates ORDER BY created_at DESC"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json([]);
  }
});

// =========================
// HOME
// =========================
app.get("/", (req, res) => {
  res.send("🚀 Smart Parking Node.js server is running.");
});

// =========================
// RUN SERVER
// =========================
app.listen(3000, () => {
  console.log("🌐 Server chạy tại http://localhost:3000/");
});
