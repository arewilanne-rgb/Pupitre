// Rendu hors ligne d'un journal de commandes (tests de parité avec Chromium).
// Usage : pwa-render <journal.bin> <trames> <sortie.f32> [fréquence]
// Journal : suite de messages [u32 taille][octets]. Sortie : float32, canal gauche puis canal droit.
#include <cstdio>
#include <vector>

#include "pwa.h"
#include "pwa_internal.h"
#include "pwa_protocol.h"

int main(int argc, char** argv) {
    if (argc < 4) {
        std::fprintf(stderr, "usage : %s journal.bin trames sortie.f32 [fréquence]\n", argv[0]);
        return 2;
    }
    const long frames = std::atol(argv[2]);
    const double sr = argc > 4 ? std::atof(argv[4]) : 48000;
    FILE* f = std::fopen(argv[1], "rb");
    if (!f) return 3;
    std::vector<uint8_t> all;
    uint8_t tmp[65536];
    size_t n;
    while ((n = std::fread(tmp, 1, sizeof(tmp), f)) > 0) all.insert(all.end(), tmp, tmp + n);
    std::fclose(f);
    pwa::gConvolverSync = true;
    pwa::Engine eng(sr);
    size_t p = 0;
    int messages = 0;
    while (p + 4 <= all.size()) {
        uint32_t len;
        std::memcpy(&len, all.data() + p, 4);
        p += 4;
        if (p + len > all.size()) break;
        std::string err;
        if (!pwa::decodeAndSubmit(eng, all.data() + p, len, err)) std::fprintf(stderr, "message %d : %s\n", messages, err.c_str());
        p += len;
        ++messages;
    }
    std::vector<float> L(static_cast<size_t>(frames)), R(static_cast<size_t>(frames));
    eng.renderPlanar(L.data(), R.data(), int(frames));
    eng.collectGarbage();
    FILE* o = std::fopen(argv[3], "wb");
    if (!o) return 4;
    std::fwrite(L.data(), 4, L.size(), o);
    std::fwrite(R.data(), 4, R.size(), o);
    std::fclose(o);
    std::fprintf(stderr, "%d messages, %ld trames\n", messages, frames);
    return 0;
}


