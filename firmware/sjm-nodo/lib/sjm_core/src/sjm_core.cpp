#include "sjm_core.h"

#include <ArduinoJson.h>

#include <cmath>
#include <cstdio>
#include <ctime>

namespace sjm {

std::string isoUtc(uint32_t epoch) {
  time_t t = static_cast<time_t>(epoch);
  struct tm tmv;
  gmtime_r(&t, &tmv);
  char buf[24];
  strftime(buf, sizeof buf, "%Y-%m-%dT%H:%M:%SZ", &tmv);
  return buf;
}

std::string messageId(uint32_t start) { return "p" + std::to_string(start); }

static float round1(double v) { return static_cast<float>(std::round(v * 10.0) / 10.0); }

std::string readingJson(const Reading& r) {
  char buf[200];
  int n = snprintf(buf, sizeof buf, "{\"message_id\":\"%s\",\"period_start\":\"%s\",\"period_end\":\"%s\",\"pulses\":%lu",
                   messageId(r.start).c_str(), isoUtc(r.start).c_str(), isoUtc(r.end).c_str(),
                   static_cast<unsigned long>(r.pulses));
  std::string s(buf, n);
  if (r.hasTemp) { snprintf(buf, sizeof buf, ",\"temperature_c\":%.1f", r.temp); s += buf; }
  if (r.hasHum) { snprintf(buf, sizeof buf, ",\"humidity_pct\":%.1f", r.hum); s += buf; }
  return s + "}";
}

void Accumulator::begin(uint32_t start, uint32_t pulses) {
  open_ = true;
  start_ = start;
  pulses_ = pulses;
  tSum_ = hSum_ = 0;
  tN_ = hN_ = 0;
}

void Accumulator::addSample(float temp, float hum) {
  if (!std::isnan(temp) && temp >= -40 && temp <= 60) { tSum_ += temp; tN_++; }
  if (!std::isnan(hum) && hum >= 0 && hum <= 100) { hSum_ += hum; hN_++; }
}

Reading Accumulator::make(uint32_t end) const {
  Reading r;
  r.start = start_;
  r.end = end;
  r.pulses = pulses_;
  if (tN_) { r.hasTemp = true; r.temp = round1(tSum_ / tN_); }
  if (hN_) { r.hasHum = true; r.hum = round1(hSum_ / hN_); }
  return r;
}

std::vector<Reading> Accumulator::roll(uint32_t now) {
  std::vector<Reading> out;
  while (open_ && now >= nextHourBoundary(start_)) {
    uint32_t end = nextHourBoundary(start_);
    out.push_back(make(end));
    begin(end);
  }
  return out;
}

Reading Accumulator::closeAt(uint32_t end) {
  Reading r = make(end);
  open_ = false;
  return r;
}

std::string buildPayload(const std::vector<std::string>& lines, const Meta& m) {
  char head[200];
  snprintf(head, sizeof head,
           "{\"time_quality\":\"ntp\",\"firmware\":\"%s\",\"rssi\":%d,\"uptime_s\":%lu,\"boot_count\":%lu,\"readings\":[",
           m.firmware, m.rssi, static_cast<unsigned long>(m.uptime_s), static_cast<unsigned long>(m.boot_count));
  std::string s = head;
  for (size_t i = 0; i < lines.size(); i++) {
    if (i) s += ',';
    s += lines[i];
  }
  return s + "]}";
}

std::string extractMessageId(const std::string& line) {
  static const std::string key = "\"message_id\":\"";
  size_t p = line.find(key);
  if (p == std::string::npos) return "";
  p += key.size();
  size_t e = line.find('"', p);
  return e == std::string::npos ? "" : line.substr(p, e - p);
}

Decision decide(int status, const std::string& body, size_t batchSize) {
  if (status == 401 || status == 403 || status == 409) return {Action::ConfigError, {}};
  if (status == 413) return {Action::ShrinkBatch, {}};
  if (status == 400) return {batchSize > 1 ? Action::ShrinkBatch : Action::DropOldest, {}};
  if (status != 200) return {Action::RetryLater, {}};  // red (<0), 5xx, 429, otros
  JsonDocument doc;
  if (deserializeJson(doc, body) || !doc["ok"].as<bool>() || !doc["results"].is<JsonArray>()) {
    return {Action::RetryLater, {}};
  }
  Decision d{Action::RemoveAnswered, {}};
  for (JsonObject r : doc["results"].as<JsonArray>()) {
    const char* id = r["message_id"];
    if (id) d.answered.insert(id);
  }
  return d;
}

// ---------------------------------------------------------------- cola
std::vector<std::string> LineQueue::readAll() {
  std::vector<std::string> lines;
  FILE* f = fopen(path_.c_str(), "r");
  if (!f) return lines;
  std::string cur;
  int c;
  while ((c = fgetc(f)) != EOF) {
    if (c == '\n') {
      if (!cur.empty()) lines.push_back(cur);
      cur.clear();
    } else {
      cur += static_cast<char>(c);
    }
  }
  if (!cur.empty() && cur.back() == '}') lines.push_back(cur);  // línea final incompleta (corte de luz) → se ignora
  fclose(f);
  return lines;
}

bool LineQueue::writeAll(const std::vector<std::string>& lines) {
  std::string tmp = path_ + ".tmp";
  FILE* f = fopen(tmp.c_str(), "w");
  if (!f) return false;
  for (const auto& l : lines) { fputs(l.c_str(), f); fputc('\n', f); }
  bool ok = fflush(f) == 0;
  fclose(f);
  if (!ok) return false;
  remove(path_.c_str());
  if (rename(tmp.c_str(), path_.c_str()) != 0) return false;
  cached_ = static_cast<long>(lines.size());
  return true;
}

void LineQueue::recover() {
  std::string tmp = path_ + ".tmp";
  FILE* f = fopen(path_.c_str(), "r");
  if (!f) { rename(tmp.c_str(), path_.c_str()); return; }  // se cortó entre borrar y renombrar
  remove(tmp.c_str());
  // Si la última escritura quedó a medias (sin salto de línea final), se reescribe limpia.
  bool clean = true;
  if (fseek(f, -1, SEEK_END) == 0) clean = fgetc(f) == '\n';
  fclose(f);
  if (!clean) writeAll(readAll());
}

size_t LineQueue::count() {
  if (cached_ < 0) cached_ = static_cast<long>(readAll().size());
  return static_cast<size_t>(cached_);
}

bool LineQueue::append(const std::string& line) {
  if (count() >= max_) dropOldest(count() - max_ + 1);
  FILE* f = fopen(path_.c_str(), "a");
  if (!f) return false;
  fputs(line.c_str(), f);
  fputc('\n', f);
  bool ok = fflush(f) == 0;
  fclose(f);
  if (ok) cached_ = static_cast<long>(count() + 1);
  return ok;
}

std::vector<std::string> LineQueue::peek(size_t n) {
  auto all = readAll();
  if (all.size() > n) all.resize(n);
  return all;
}

size_t LineQueue::removeIds(const std::set<std::string>& ids) {
  auto all = readAll();
  std::vector<std::string> keep;
  for (auto& l : all) if (!ids.count(extractMessageId(l))) keep.push_back(l);
  size_t removed = all.size() - keep.size();
  if (removed) writeAll(keep);
  return removed;
}

size_t LineQueue::dropOldest(size_t n) {
  auto all = readAll();
  n = n > all.size() ? all.size() : n;
  if (!n) return 0;
  all.erase(all.begin(), all.begin() + static_cast<long>(n));
  writeAll(all);
  dropped_ += n;
  return n;
}

}  // namespace sjm
