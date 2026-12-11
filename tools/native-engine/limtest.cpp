// 3.29.39 : banc du garde-fou natif (NodeType::Limiter). Lit des trames stéréo float32 entrelacées sur l'entrée
// standard, écrit la sortie du nœud sur la sortie standard. Sert à comparer, échantillon par échantillon, au worklet
// PupitreLimiter exécuté dans Node (tests/native-limiter-32939-unit.mjs).
// Usage : pwa-limtest <fréquence> <plafond> <relâchement> <vraie crête 0|1> [quantum où la vraie crête bascule]
#include <cstdio>
#include <cstdlib>
#include <memory>
#include <vector>

#include "pwa.h"
#include "pwa_internal.h"

int main(int argc, char** argv) {
    if (argc < 5) { std::fprintf(stderr, "usage : pwa-limtest sr plafond relachement isp [bascule]\n"); return 2; }
    const double sr = std::atof(argv[1]);
    const float ceiling = float(std::atof(argv[2])), release = float(std::atof(argv[3]));
    float isp = float(std::atof(argv[4]));
    const long flip = argc > 5 ? std::atol(argv[5]) : -1;
    pwa::Engine e(sr);
    std::unique_ptr<pwa::Node> n(pwa::createNode(e, pwa::NodeType::Limiter, {}));
    auto setParams = [&] {
        n->params[0].reset(new pwa::Param(ceiling, 0.05f, 1, true));
        n->params[1].reset(new pwa::Param(release, 0.01f, 3, true));
        n->params[2].reset(new pwa::Param(isp, 0, 1, true));
        for (auto& p : n->params) p->owner = n.get();
    };
    setParams();
    std::vector<float> buf(size_t(pwa::kQ) * 2), out(size_t(pwa::kQ) * 2);
    long q = 0;
    while (std::fread(buf.data(), sizeof(float), buf.size(), stdin) == buf.size()) {
        if (q == flip) { isp = isp > 0 ? 0.f : 1.f; setParams(); }
        pwa::Bus& in = n->inputBus[0];
        in.channels = 2; in.silent = false;
        for (int k = 0; k < pwa::kQ; ++k) { in.ch[0][k] = buf[size_t(2 * k)]; in.ch[1][k] = buf[size_t(2 * k + 1)]; }
        n->process(int64_t(q) * pwa::kQ);
        const pwa::Bus& o = n->outputBus[0];
        for (int k = 0; k < pwa::kQ; ++k) { out[size_t(2 * k)] = o.ch[0][k]; out[size_t(2 * k + 1)] = o.ch[1][k]; }
        std::fwrite(out.data(), sizeof(float), out.size(), stdout);
        ++q;
    }
    std::fprintf(stderr, "réduction %.3f dB\n", double(pwa::compressorReduction(n.get())));
    return 0;
}


