#include <unity.h>

#include <cstdio>
#include <string>

#include "sjm_core.h"

using namespace sjm;

static const char* Q = "/tmp/sjm_test_queue.jsonl";
static void rmq() { remove(Q); remove((std::string(Q) + ".tmp").c_str()); }

void setUp() { rmq(); }
void tearDown() { rmq(); }

// 2026-12-02 14:20:00 UTC (T0); 1796223600 = 15:00 UTC
static const uint32_t T0 = 1796223600 - 40 * 60;

void test_hora_en_punto() {
  TEST_ASSERT_EQUAL_UINT32(1796223600, nextHourBoundary(T0));
  TEST_ASSERT_EQUAL_UINT32(1796223600 + 3600, nextHourBoundary(1796223600));  // justo en la hora → la siguiente
  TEST_ASSERT_EQUAL_STRING("2026-12-02T15:00:00Z", isoUtc(1796223600).c_str());
}

void test_primer_intervalo_parte_al_encender_y_cierra_en_la_hora() {
  Accumulator a;
  a.begin(T0, 3);  // 3 pulsos contados antes de tener hora
  a.addPulses(2);
  TEST_ASSERT_EQUAL(0, a.roll(T0 + 600).size());  // aún no es la hora
  auto r = a.roll(1796223600 + 5);
  TEST_ASSERT_EQUAL(1, r.size());
  TEST_ASSERT_EQUAL_UINT32(T0, r[0].start);
  TEST_ASSERT_EQUAL_UINT32(1796223600, r[0].end);
  TEST_ASSERT_EQUAL_UINT32(5, r[0].pulses);
  TEST_ASSERT_EQUAL_UINT32(1796223600, a.start());  // el siguiente es consecutivo
  TEST_ASSERT_EQUAL_UINT32(0, a.pulses());
}

void test_horas_sin_lluvia_tambien_se_informan_con_cero() {
  Accumulator a;
  a.begin(1796223600);
  auto r = a.roll(1796223600 + 3 * 3600 + 10);
  TEST_ASSERT_EQUAL(3, r.size());
  TEST_ASSERT_EQUAL_UINT32(0, r[2].pulses);
  TEST_ASSERT_EQUAL_UINT32(r[0].end, r[1].start);
}

void test_promedio_de_temperatura_y_humedad_ignora_errores() {
  Accumulator a;
  a.begin(1796223600);
  a.addSample(12.0f, 80.0f);
  a.addSample(13.0f, NAN);       // humedad falló
  a.addSample(NAN, 90.0f);       // temperatura falló
  a.addSample(99.0f, 150.0f);    // fuera de rango
  auto r = a.roll(1796223600 + 3600);
  TEST_ASSERT_TRUE(r[0].hasTemp);
  TEST_ASSERT_EQUAL_FLOAT(12.5f, r[0].temp);
  TEST_ASSERT_EQUAL_FLOAT(85.0f, r[0].hum);
  std::string j = readingJson(r[0]);
  TEST_ASSERT_EQUAL_STRING(
      "{\"message_id\":\"p1796223600\",\"period_start\":\"2026-12-02T15:00:00Z\",\"period_end\":\"2026-12-02T16:00:00Z\","
      "\"pulses\":0,\"temperature_c\":12.5,\"humidity_pct\":85.0}",
      j.c_str());
}

void test_sin_sensor_no_se_envian_temperatura_ni_humedad() {
  Accumulator a;
  a.begin(1796223600, 4);
  std::string j = readingJson(a.closeAt(1796223600 + 1200));
  TEST_ASSERT_EQUAL(std::string::npos, j.find("temperature"));
  TEST_ASSERT_NOT_EQUAL(std::string::npos, j.find("\"period_end\":\"2026-12-02T15:20:00Z\",\"pulses\":4"));
  TEST_ASSERT_FALSE(a.isOpen());
}

void test_payload() {
  std::string p = buildPayload({"{\"message_id\":\"p1\"}", "{\"message_id\":\"p2\"}"}, {"sjm-1.0.0", -70, 3600, 2});
  TEST_ASSERT_EQUAL_STRING(
      "{\"time_quality\":\"ntp\",\"firmware\":\"sjm-1.0.0\",\"rssi\":-70,\"uptime_s\":3600,\"boot_count\":2,"
      "\"readings\":[{\"message_id\":\"p1\"},{\"message_id\":\"p2\"}]}",
      p.c_str());
}

void test_decisiones_ante_respuestas_del_servidor() {
  auto d = decide(200, "{\"ok\":true,\"results\":[{\"message_id\":\"p1\",\"status\":\"accepted\"},{\"message_id\":\"p2\",\"status\":\"duplicate\"}]}", 3);
  TEST_ASSERT_TRUE(d.action == Action::RemoveAnswered);
  TEST_ASSERT_EQUAL(2, d.answered.size());
  TEST_ASSERT_TRUE(decide(-1, "", 3).action == Action::RetryLater);       // sin red
  TEST_ASSERT_TRUE(decide(500, "", 3).action == Action::RetryLater);
  TEST_ASSERT_TRUE(decide(429, "", 3).action == Action::RetryLater);
  TEST_ASSERT_TRUE(decide(200, "<html>", 3).action == Action::RetryLater); // portal cautivo de un hotel, etc.
  TEST_ASSERT_TRUE(decide(401, "", 3).action == Action::ConfigError);
  TEST_ASSERT_TRUE(decide(403, "", 3).action == Action::ConfigError);
  TEST_ASSERT_TRUE(decide(409, "", 3).action == Action::ConfigError);
  TEST_ASSERT_TRUE(decide(413, "", 3).action == Action::ShrinkBatch);
  TEST_ASSERT_TRUE(decide(400, "", 3).action == Action::ShrinkBatch);
  TEST_ASSERT_TRUE(decide(400, "", 1).action == Action::DropOldest);
}

void test_cola_persistente() {
  LineQueue q(Q, 1000);
  q.recover();
  TEST_ASSERT_EQUAL(0, q.count());
  for (int i = 1; i <= 5; i++) q.append("{\"message_id\":\"p" + std::to_string(i) + "\"}");
  TEST_ASSERT_EQUAL(5, q.count());
  auto first = q.peek(2);
  TEST_ASSERT_EQUAL_STRING("p1", extractMessageId(first[0]).c_str());
  TEST_ASSERT_EQUAL(2, q.removeIds({"p1", "p3", "p99"}));
  LineQueue q2(Q, 1000);  // como si se reiniciara el equipo
  TEST_ASSERT_EQUAL(3, q2.count());
  TEST_ASSERT_EQUAL_STRING("p2", extractMessageId(q2.peek(1)[0]).c_str());
  q2.dropOldest(1);
  TEST_ASSERT_EQUAL_STRING("p4", extractMessageId(q2.peek(1)[0]).c_str());
}

void test_cola_llena_descarta_la_mas_antigua() {
  LineQueue q(Q, 3);
  for (int i = 1; i <= 5; i++) q.append("{\"message_id\":\"p" + std::to_string(i) + "\"}");
  TEST_ASSERT_EQUAL(3, q.count());
  TEST_ASSERT_EQUAL(2, q.dropped());
  TEST_ASSERT_EQUAL_STRING("p3", extractMessageId(q.peek(1)[0]).c_str());
}

void test_cola_sobrevive_a_un_corte_de_luz() {
  // Línea final a medias (se cortó la luz al escribir)
  FILE* f = fopen(Q, "w");
  fputs("{\"message_id\":\"p1\"}\n{\"message_id\":\"p2\"}\n{\"message_id\":\"p3", f);
  fclose(f);
  LineQueue q(Q, 100);
  q.recover();
  TEST_ASSERT_EQUAL(2, q.count());
  q.append("{\"message_id\":\"p4\"}");
  LineQueue q2(Q, 100);
  auto all = q2.peek(10);
  TEST_ASSERT_EQUAL(3, all.size());
  TEST_ASSERT_EQUAL_STRING("p4", extractMessageId(all[2]).c_str());
  // Corte entre borrar y renombrar: queda solo el .tmp
  remove(Q);
  f = fopen((std::string(Q) + ".tmp").c_str(), "w");
  fputs("{\"message_id\":\"p7\"}\n", f);
  fclose(f);
  LineQueue q3(Q, 100);
  q3.recover();
  TEST_ASSERT_EQUAL(1, q3.count());
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_hora_en_punto);
  RUN_TEST(test_primer_intervalo_parte_al_encender_y_cierra_en_la_hora);
  RUN_TEST(test_horas_sin_lluvia_tambien_se_informan_con_cero);
  RUN_TEST(test_promedio_de_temperatura_y_humedad_ignora_errores);
  RUN_TEST(test_sin_sensor_no_se_envian_temperatura_ni_humedad);
  RUN_TEST(test_payload);
  RUN_TEST(test_decisiones_ante_respuestas_del_servidor);
  RUN_TEST(test_cola_persistente);
  RUN_TEST(test_cola_llena_descarta_la_mas_antigua);
  RUN_TEST(test_cola_sobrevive_a_un_corte_de_luz);
  return UNITY_END();
}
