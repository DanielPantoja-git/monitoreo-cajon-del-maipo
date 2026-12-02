// Lógica del nodo SIN dependencias de Arduino (se prueba en el PC con `pio test -e native`).
#pragma once
#include <cstdint>
#include <set>
#include <string>
#include <vector>

namespace sjm {

constexpr uint32_t HOUR = 3600;
/** Inicio de la hora UTC siguiente (los intervalos cierran a la hora en punto). */
inline uint32_t nextHourBoundary(uint32_t t) { return (t / HOUR + 1) * HOUR; }

std::string isoUtc(uint32_t epoch);           // "2026-12-02T15:00:00Z"
std::string messageId(uint32_t start);        // "p1764687600": idempotente (mismo intervalo → mismo id)

struct Reading {
  uint32_t start = 0, end = 0, pulses = 0;
  bool hasTemp = false, hasHum = false;
  float temp = 0, hum = 0;
};
std::string readingJson(const Reading& r);    // una línea de la cola

/**
 * Acumula pulsos y muestras de temperatura/humedad del intervalo abierto y
 * lo cierra en cada hora en punto. El primer intervalo tras encender empieza
 * en el instante de encendido (no se inventa lluvia anterior).
 */
class Accumulator {
 public:
  void begin(uint32_t start, uint32_t pulses = 0);
  bool isOpen() const { return open_; }
  uint32_t start() const { return start_; }
  uint32_t pulses() const { return pulses_; }
  void addPulses(uint32_t n) { pulses_ += n; }
  void addSample(float temp, float hum);      // NaN o fuera de rango → se ignora
  /** Cierra todas las horas completas hasta `now`. */
  std::vector<Reading> roll(uint32_t now);
  /** Cierre parcial (p. ej. estado guardado antes de un corte de luz). */
  Reading closeAt(uint32_t end);

 private:
  bool open_ = false;
  uint32_t start_ = 0, pulses_ = 0;
  double tSum_ = 0, hSum_ = 0;
  uint32_t tN_ = 0, hN_ = 0;
  Reading make(uint32_t end) const;
};

struct Meta {
  const char* firmware;
  int rssi;
  uint32_t uptime_s;
  uint32_t boot_count;
};
std::string buildPayload(const std::vector<std::string>& lines, const Meta& m);
std::string extractMessageId(const std::string& line);

enum class Action {
  RemoveAnswered,   // 200: quitar de la cola lo que el servidor respondió
  RetryLater,       // red, 5xx, 429, respuesta ilegible: conservar y reintentar
  ConfigError,      // 401/403/409: clave, dispositivo o estación; conservar y esperar
  ShrinkBatch,      // 413 o 400 con varias lecturas: reenviar de a una
  DropOldest,       // 400 con una sola lectura: nunca será aceptada
};
struct Decision {
  Action action;
  std::set<std::string> answered;
};
Decision decide(int httpStatus, const std::string& body, size_t batchSize);

/** Cola persistente: una lectura JSON por línea (LittleFS en el ESP32, archivo normal en el PC). */
class LineQueue {
 public:
  LineQueue(std::string path, size_t maxLines) : path_(std::move(path)), max_(maxLines) {}
  void recover();                               // termina una reescritura interrumpida
  size_t count();
  bool append(const std::string& line);         // si está llena, descarta la más antigua
  std::vector<std::string> peek(size_t n);
  size_t removeIds(const std::set<std::string>& ids);
  size_t dropOldest(size_t n);
  size_t dropped() const { return dropped_; }

 private:
  std::string path_;
  size_t max_;
  long cached_ = -1;
  size_t dropped_ = 0;
  std::vector<std::string> readAll();
  bool writeAll(const std::vector<std::string>& lines);
};

}  // namespace sjm
