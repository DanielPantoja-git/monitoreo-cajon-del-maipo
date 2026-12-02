// Compilar (desde firmware/sjm-nodo, tras `pio test -e native`):
//   g++ -std=gnu++17 -Ilib/sjm_core/src -I.pio/libdeps/native/ArduinoJson/src tools/sjm_tool.cpp lib/sjm_core/src/sjm_core.cpp -o /tmp/sjm_tool
// Uso: supabase/tests/e2e/fase7_firmware.mjs (SJM_TOOL=/tmp/sjm_tool).
// Herramienta de prueba: usa la MISMA lógica del firmware (sjm_core) en el PC.
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <iterator>
#include <string>
#include "sjm_core.h"
using namespace sjm;
int main(int argc, char** argv) {
  std::string cmd = argv[1], qf = argv[2];
  LineQueue q(qf, 2000);
  q.recover();
  if (cmd == "fill") {  // fill <cola> <inicio> <ahora> <pulsos por hora separados por coma>
    uint32_t start = std::stoul(argv[3]), now = std::stoul(argv[4]);
    std::string csv = argv[5];
    Accumulator a; a.begin(start);
    uint32_t t = start; size_t pos = 0;
    while (true) {
      size_t c = csv.find(',', pos);
      a.addPulses(std::stoul(csv.substr(pos, c - pos)));
      a.addSample(11.0f + (t % 7), 80.0f);
      uint32_t b = nextHourBoundary(t);
      if (b > now) break;
      for (auto& r : a.roll(b)) q.append(readingJson(r));
      t = b;
      if (c == std::string::npos) break;
      pos = c + 1;
    }
    printf("%zu\n", q.count());
  } else if (cmd == "payload") {
    std::cout << buildPayload(q.peek(std::stoul(argv[3])), {"sjm-1.0.0", -61, 7200, 3});
  } else if (cmd == "ack") {  // ack <cola> <http> <lote>  (cuerpo por stdin)
    std::string body((std::istreambuf_iterator<char>(std::cin)), std::istreambuf_iterator<char>());
    auto d = decide(std::stoi(argv[3]), body, std::stoul(argv[4]));
    const char* names[] = {"RemoveAnswered", "RetryLater", "ConfigError", "ShrinkBatch", "DropOldest"};
    size_t removed = 0;
    if (d.action == Action::RemoveAnswered) removed = q.removeIds(d.answered);
    if (d.action == Action::DropOldest) removed = q.dropOldest(1);
    printf("%s %zu %zu\n", names[static_cast<int>(d.action)], removed, q.count());
  }
}
