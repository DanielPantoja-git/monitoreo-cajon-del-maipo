// =============================================================================
// Nodo pluviométrico ESP32 DevKit v1 — Plataforma de Monitoreo Comunitario
// de San José de Maipo (Fase 7).
//
//  - Cuenta los pulsos del sensor del balancín por INTERRUPCIÓN (GPIO25), con
//    antirrebote. Cuenta CADA cambio de estado: según el sensor, un vuelco da 1
//    o 2 pulsos (se indica en la página Dispositivos → "pulsos por vuelco").
//  - Cada hora en punto (UTC, hora de internet NTP) cierra el intervalo y lo
//    guarda en una COLA en la memoria flash (LittleFS). Sin internet, la cola
//    crece (hasta ~83 días) y se envía al volver la conexión, sin duplicar.
//  - Envía los PULSOS; el servidor los convierte a mm con la calibración.
//  - Configuración por el celular: red WiFi "SJM-Nodo-XXXX" (portal).
//    Para volver a abrirlo: mantener el botón BOOT 3 segundos.
//  - La clave del dispositivo se guarda en el equipo; nunca la service_role.
// =============================================================================
#include <Arduino.h>
#include <DHT.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WiFiManager.h>
#include <esp_sntp.h>
#include <esp_task_wdt.h>

#include "root_cas.h"
#include "sjm_core.h"

// ------------------------------------------------------------ configuración
static const char* FIRMWARE = "sjm-1.0.0";
static const int PIN_RAIN = 25;           // sensor del balancín (Hall o reed) a GND, con pull-up interno
static const int PIN_DHT = 19;            // DHT11 (opcional)
static const int PIN_LED = 2;             // LED azul de la placa
static const int PIN_BOOT = 0;            // botón BOOT
static const uint32_t DEBOUNCE_MS = 25;   // rebote del contacto; un vuelco dura >100 ms
static const char* DEFAULT_SERVER = "https://pwcbzbckltmsmrjfizsb.supabase.co";
static const char* INGEST_PATH = "/functions/v1/ingest-measurement";
static const size_t QUEUE_MAX = 2000;     // ~83 días de lecturas horarias
static const size_t BATCH_MAX = 48;
static const uint32_t SAMPLE_EVERY_MS = 5UL * 60 * 1000;   // temperatura/humedad cada 5 min
static const uint32_t SAVE_EVERY_MS = 60UL * 1000;         // estado del intervalo a flash
static const uint32_t PORTAL_TIMEOUT_S = 10 * 60;

// ------------------------------------------------------------ estado
Preferences prefs;
WiFiManager wm;
DHT dht(PIN_DHT, DHT11);
sjm::Accumulator acc;
sjm::LineQueue queue("/littlefs/queue.jsonl", QUEUE_MAX);

String cfgCode, cfgKey, cfgServer;
uint32_t bootCount = 0;
bool timeSynced = false;
bool portalOpen = false;
bool restoredPending = false;           // hay un intervalo guardado antes de reiniciar
uint32_t restoredStart = 0, restoredPulses = 0, restoredSaved = 0;
uint32_t pulsesSinceBoot = 0;           // para la prueba de los 10 vuelcos
uint32_t preSyncPulses = 0;             // contados antes de tener hora de internet
uint32_t lastSampleMs = 0, lastSaveMs = 0, nextSendMs = 0, lastWifiCheckMs = 0;
uint32_t backoffMs = 5UL * 60 * 1000;
size_t batchSize = BATCH_MAX;
bool stateDirty = false;
String lastResult = "sin envíos";

// ------------------------------------------------------------ interrupción del balancín
volatile uint32_t isrPulses = 0;
volatile uint32_t isrLastMs = 0;
volatile int isrLastLevel = HIGH;

void IRAM_ATTR onRainEdge() {
  uint32_t now = millis();
  int level = digitalRead(PIN_RAIN);
  // Solo cuenta un cambio REAL y estable: distinto del último aceptado y fuera del rebote.
  if (level != isrLastLevel && (now - isrLastMs) >= DEBOUNCE_MS) {
    isrLastLevel = level;
    isrLastMs = now;
    isrPulses = isrPulses + 1;
  }
}

static uint32_t takePulses() {
  noInterrupts();
  uint32_t n = isrPulses;
  isrPulses = 0;
  interrupts();
  return n;
}

// ------------------------------------------------------------ utilidades
static uint32_t nowEpoch() { return static_cast<uint32_t>(time(nullptr)); }

static void blink(int times, int ms = 60) {
  for (int i = 0; i < times; i++) {
    digitalWrite(PIN_LED, HIGH); delay(ms);
    digitalWrite(PIN_LED, LOW); if (i + 1 < times) delay(ms);
  }
}

static String nodeName() {
  uint64_t mac = ESP.getEfuseMac();
  char buf[20];
  snprintf(buf, sizeof buf, "SJM-Nodo-%04X", static_cast<unsigned>((mac >> 32) & 0xFFFF));
  return buf;
}

static void loadConfig() {
  prefs.begin("sjm", true);
  cfgCode = prefs.getString("code", "");
  cfgKey = prefs.getString("key", "");
  cfgServer = prefs.getString("server", DEFAULT_SERVER);
  prefs.end();
}

static bool configured() { return cfgCode.length() >= 3 && cfgKey.length() >= 16 && cfgServer.startsWith("https://"); }

// Estado del intervalo abierto en flash (cada 60 s), para no perder la lluvia ante un corte de luz.
static void saveState(bool force = false) {
  if (!acc.isOpen() || (!stateDirty && !force)) return;
  prefs.begin("state", false);
  prefs.putUInt("start", acc.start());
  prefs.putUInt("pulses", acc.pulses());
  prefs.putUInt("saved", nowEpoch());
  prefs.end();
  stateDirty = false;
  lastSaveMs = millis();
}

static void loadState() {
  prefs.begin("state", true);
  restoredStart = prefs.getUInt("start", 0);
  restoredPulses = prefs.getUInt("pulses", 0);
  restoredSaved = prefs.getUInt("saved", 0);
  prefs.end();
  restoredPending = restoredStart > 1700000000 && restoredSaved > restoredStart;
}

static void enqueue(const sjm::Reading& r) {
  if (!queue.append(sjm::readingJson(r))) Serial.println("[COLA] ERROR al escribir en la memoria");
  Serial.printf("[INTERVALO] %s → %s · %lu pulsos · en cola: %u\n", sjm::isoUtc(r.start).c_str(),
                sjm::isoUtc(r.end).c_str(), static_cast<unsigned long>(r.pulses), static_cast<unsigned>(queue.count()));
}

// ------------------------------------------------------------ portal de configuración
WiFiManagerParameter pCode("code", "Código del dispositivo (ej.: SGB-01)", "", 32);
WiFiManagerParameter pKey("key", "Clave del dispositivo (32 caracteres; vacío = mantener la actual)", "", 128);
WiFiManagerParameter pServer("server", "Servidor", DEFAULT_SERVER, 120);

static void onParamsSaved() {
  String code = String(pCode.getValue()); code.trim(); code.toUpperCase();
  String key = String(pKey.getValue()); key.trim();
  String server = String(pServer.getValue()); server.trim();
  while (server.endsWith("/")) server.remove(server.length() - 1);
  prefs.begin("sjm", false);
  if (code.length() >= 3) prefs.putString("code", code);
  if (key.length() >= 16) prefs.putString("key", key);
  if (server.startsWith("https://")) prefs.putString("server", server);
  prefs.end();
  loadConfig();
  Serial.printf("[CONFIG] Guardado: código %s, servidor %s, clave %s\n", cfgCode.c_str(), cfgServer.c_str(),
                cfgKey.length() ? "configurada" : "FALTA");
}

static void openPortal(bool untilConfigured) {
  pCode.setValue(cfgCode.c_str(), 32);
  pServer.setValue(cfgServer.c_str(), 120);
  wm.setConfigPortalTimeout(untilConfigured ? 0 : PORTAL_TIMEOUT_S);
  wm.startConfigPortal(nodeName().c_str());
  portalOpen = true;
  Serial.printf("[CONFIG] Portal abierto: conéctese a la red WiFi \"%s\" (se abre sola la página; si no, http://192.168.4.1)\n",
                nodeName().c_str());
}

static void checkBootButton() {
  static uint32_t pressedAt = 0;
  if (digitalRead(PIN_BOOT) == LOW) {
    if (!pressedAt) pressedAt = millis();
    if (!portalOpen && millis() - pressedAt > 3000) openPortal(false);
  } else {
    pressedAt = 0;
  }
}

// ------------------------------------------------------------ hora (NTP)
static void onTimeSync(struct timeval*) { timeSynced = true; }

static void startClockIfSynced() {
  if (!timeSynced || acc.isOpen() || nowEpoch() < 1700000000) return;
  uint32_t now = nowEpoch();
  uint32_t bootEpoch = now - millis() / 1000;
  if (restoredPending) {
    // Intervalo que estaba abierto antes de apagarse: se cierra donde se guardó por última vez.
    uint32_t end = restoredSaved < bootEpoch ? restoredSaved : bootEpoch;
    if (end > restoredStart) {
      sjm::Accumulator old;
      old.begin(restoredStart, restoredPulses);
      enqueue(old.closeAt(end));
    }
    restoredPending = false;
  }
  // Lo contado desde el encendido pertenece al intervalo que comienza al encender.
  acc.begin(bootEpoch, preSyncPulses + takePulses());
  preSyncPulses = 0;
  stateDirty = true;
  saveState(true);
  Serial.printf("[HORA] Sincronizada: %s. Primer intervalo desde %s\n", sjm::isoUtc(now).c_str(), sjm::isoUtc(bootEpoch).c_str());
  for (auto& r : acc.roll(now)) enqueue(r);
  nextSendMs = millis();
}

// ------------------------------------------------------------ envío
static void sendQueue() {
  if (!configured() || WiFi.status() != WL_CONNECTED) return;
  for (int round = 0; round < 10 && queue.count() > 0; round++) {
    auto lines = queue.peek(batchSize);
    sjm::Meta meta{FIRMWARE, WiFi.RSSI(), millis() / 1000, bootCount};
    std::string payload = sjm::buildPayload(lines, meta);

    WiFiClientSecure client;
    client.setCACert(ROOT_CAS);
    client.setTimeout(15);
    HTTPClient http;
    http.setTimeout(15000);
    http.setConnectTimeout(10000);
    int status = -1;
    String body;
    if (http.begin(client, cfgServer + INGEST_PATH)) {
      http.addHeader("Content-Type", "application/json");
      http.addHeader("X-Device-Code", cfgCode);
      http.addHeader("X-Device-Key", cfgKey);
      status = http.POST(reinterpret_cast<uint8_t*>(const_cast<char*>(payload.data())), payload.size());
      if (status > 0) body = http.getString();
      http.end();
    }
    esp_task_wdt_reset();

    auto d = sjm::decide(status, std::string(body.c_str()), lines.size());
    switch (d.action) {
      case sjm::Action::RemoveAnswered: {
        size_t n = queue.removeIds(d.answered);
        lastResult = "OK: " + String(n) + " enviadas";
        backoffMs = 5UL * 60 * 1000;
        batchSize = BATCH_MAX;
        Serial.printf("[ENVÍO] HTTP 200 · %u lecturas recibidas por el servidor · quedan %u\n",
                      static_cast<unsigned>(n), static_cast<unsigned>(queue.count()));
        if (n == 0) { nextSendMs = millis() + backoffMs; return; }  // evita bucles si la respuesta no trae ids
        continue;
      }
      case sjm::Action::ShrinkBatch:
        Serial.printf("[ENVÍO] HTTP %d · se reenviará de a una lectura\n", status);
        batchSize = 1;
        continue;
      case sjm::Action::DropOldest:
        queue.dropOldest(1);
        Serial.println("[ENVÍO] HTTP 400 · lectura inválida descartada");
        continue;
      case sjm::Action::ConfigError:
        lastResult = "ERROR " + String(status) + ": revise código/clave o el estado en Dispositivos";
        Serial.printf("[ENVÍO] HTTP %d · %s · %s\n", status, lastResult.c_str(), body.c_str());
        nextSendMs = millis() + 60UL * 60 * 1000;
        blink(3, 200);
        return;
      case sjm::Action::RetryLater:
        lastResult = status < 0 ? "sin conexión con el servidor" : "servidor respondió " + String(status);
        Serial.printf("[ENVÍO] %s · reintento en %lu min\n", lastResult.c_str(), backoffMs / 60000);
        nextSendMs = millis() + backoffMs;
        backoffMs = min<uint32_t>(backoffMs * 2, 60UL * 60 * 1000);
        return;
    }
  }
  nextSendMs = millis() + backoffMs;
}

// ------------------------------------------------------------ setup / loop
void setup() {
  Serial.begin(115200);
  delay(200);
  pinMode(PIN_LED, OUTPUT);
  pinMode(PIN_BOOT, INPUT_PULLUP);
  pinMode(PIN_RAIN, INPUT_PULLUP);
  isrLastLevel = digitalRead(PIN_RAIN);
  attachInterrupt(digitalPinToInterrupt(PIN_RAIN), onRainEdge, CHANGE);

  // Si algo se cuelga 2 minutos, el equipo se reinicia solo (la cola y el intervalo están en flash).
  esp_task_wdt_config_t wdt = {};
  wdt.timeout_ms = 120000;
  wdt.idle_core_mask = 0;
  wdt.trigger_panic = true;
  if (esp_task_wdt_reconfigure(&wdt) != ESP_OK) esp_task_wdt_init(&wdt);
  esp_task_wdt_add(nullptr);

  prefs.begin("sjm", false);
  bootCount = prefs.getUInt("boots", 0) + 1;
  prefs.putUInt("boots", bootCount);
  prefs.end();
  loadConfig();
  loadState();

  if (!LittleFS.begin(true)) Serial.println("[COLA] ERROR: no se pudo montar la memoria");
  queue.recover();
  dht.begin();

  Serial.println();
  Serial.println("==============================================");
  Serial.printf(" Nodo pluviométrico San José de Maipo  %s\n", FIRMWARE);
  Serial.printf(" Equipo: %s · encendido nº %lu\n", nodeName().c_str(), static_cast<unsigned long>(bootCount));
  Serial.printf(" Código: %s · clave: %s\n", cfgCode.length() ? cfgCode.c_str() : "(sin configurar)", cfgKey.length() ? "configurada" : "(falta)");
  Serial.printf(" Lecturas en cola: %u\n", static_cast<unsigned>(queue.count()));
  Serial.println(" PRUEBA: vuelque el balancín y mire el contador de pulsos.");
  Serial.println("==============================================");

  sntp_set_time_sync_notification_cb(onTimeSync);
  configTime(0, 0, "pool.ntp.org", "time.google.com", "ntp.shoa.cl");

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  wm.setDebugOutput(false);
  wm.setTitle("Nodo pluviométrico SJM");
  wm.setConfigPortalBlocking(false);
  wm.setBreakAfterConfig(true);  // guarda código y clave aunque el WiFi aún no conecte
  wm.setSaveParamsCallback(onParamsSaved);
  wm.setSaveConfigCallback([]() { Serial.println("[CONFIG] Red WiFi guardada; reiniciando…"); saveState(true); delay(500); ESP.restart(); });
  wm.addParameter(&pCode);
  wm.addParameter(&pKey);
  wm.addParameter(&pServer);
  std::vector<const char*> menu = {"wifi", "info", "exit"};
  wm.setMenu(menu);

  if (!configured() || !wm.getWiFiIsSaved()) {
    WiFi.mode(WIFI_AP_STA);
    openPortal(true);
  } else {
    WiFi.begin();
  }
}

void loop() {
  esp_task_wdt_reset();
  if (portalOpen) {
    wm.process();
    if (!wm.getConfigPortalActive()) {
      portalOpen = false;
      Serial.println("[CONFIG] Portal cerrado");
    }
    // Parpadeo lento: el equipo espera configuración
    digitalWrite(PIN_LED, (millis() / 1000) % 2);
  }
  checkBootButton();

  // Pulsos del balancín
  uint32_t n = takePulses();
  if (n) {
    pulsesSinceBoot += n;
    if (acc.isOpen()) { acc.addPulses(n); stateDirty = true; }
    else preSyncPulses += n;  // aún sin hora: van al primer intervalo (que empieza al encender)
    Serial.printf("[LLUVIA] Pulsos desde el encendido: %lu (este intervalo: %lu)\n",
                  static_cast<unsigned long>(pulsesSinceBoot), static_cast<unsigned long>(acc.isOpen() ? acc.pulses() : pulsesSinceBoot));
    if (!portalOpen) blink(1, 40);
  }

  startClockIfSynced();

  if (acc.isOpen()) {
    if (millis() - lastSampleMs >= SAMPLE_EVERY_MS || lastSampleMs == 0) {
      lastSampleMs = millis();
      float t = dht.readTemperature(), h = dht.readHumidity();
      acc.addSample(t, h);
      if (!isnan(t) && !isnan(h)) Serial.printf("[CLIMA] %.1f °C · %.0f %% HR (dato técnico)\n", t, h);
    }
    auto closed = acc.roll(nowEpoch());
    for (auto& r : closed) enqueue(r);
    if (!closed.empty()) { stateDirty = true; saveState(true); nextSendMs = millis(); }
    if (millis() - lastSaveMs >= SAVE_EVERY_MS) saveState();
  }

  if (WiFi.status() != WL_CONNECTED && configured() && !portalOpen && millis() - lastWifiCheckMs > 30000) {
    lastWifiCheckMs = millis();
    WiFi.reconnect();
  }
  if (queue.count() > 0 && static_cast<int32_t>(millis() - nextSendMs) >= 0) sendQueue();
  delay(10);
}
