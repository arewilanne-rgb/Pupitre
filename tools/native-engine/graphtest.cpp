// 3.29.38 : contrôles du graphe natif (cycle de vie des nœuds, robustesse du protocole).
//  1. une source débranchée de la sortie avant sa fin se termine quand même (« ended ») et est libérée ;
//  2. une source créée et démarrée puis branchée dans un lot suivant n'avance pas avant d'être branchée (Chromium) ;
//  3. l'état ne parcourt plus tout le registre : seuls les compresseurs vivants sont suivis ;
//  4. débrancher, arrêter ou libérer un nœud déjà libéré n'arrête plus le moteur ;
//  5. un tampon démesuré est refusé avant toute allocation.
#include <cmath>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

#include "pwa.h"
#include "pwa_protocol.h"

namespace {
struct W {
    std::vector<uint8_t> d;
    template <class T> W& put(T v) { auto* p = reinterpret_cast<uint8_t*>(&v); d.insert(d.end(), p, p + sizeof(v)); return *this; }
    W& create(uint32_t id, uint8_t type) { put<uint8_t>(1).put(id).put(type).put<uint16_t>(0); return *this; }
    W& connect(uint32_t s, uint32_t dst) { put<uint8_t>(2).put(s).put<uint16_t>(0).put(dst).put<uint16_t>(0); return *this; }
    W& disconnectAll(uint32_t s) { put<uint8_t>(4).put(s).put<int16_t>(-1).put<uint32_t>(0).put<int16_t>(-1); return *this; }
    W& start(uint32_t id, double when) { put<uint8_t>(10).put(id).put(when).put(0.0).put(-1.0); return *this; }
    W& stop(uint32_t id, double when) { put<uint8_t>(11).put(id).put(when); return *this; }
    W& release(uint32_t id) { put<uint8_t>(12).put(id); return *this; }
};
int fails = 0;
void check(bool ok, const char* what) { std::printf("%s  %s\n", ok ? "OK   " : "ÉCHEC", what); if (!ok) ++fails; }
bool submit(pwa::Engine& e, const W& w, std::string* err = nullptr) {
    std::string error;
    const bool ok = pwa::decodeAndSubmit(e, w.d.data(), w.d.size(), error);
    if (err) *err = error;
    return ok;
}
float render(pwa::Engine& e, double seconds) {
    const int q = int(seconds * e.sampleRate / pwa::kQ);
    std::vector<float> out(size_t(q) * pwa::kQ * 2);
    e.renderQuanta(out.data(), q);
    e.collectGarbage();
    float peak = 0;
    for (float v : out) peak = std::max(peak, std::fabs(v));
    return peak;
}
bool endedContains(pwa::Engine& e, uint32_t id) {
    uint32_t x; bool found = false;
    while (e.ended.pop(x)) if (x == id) found = true;
    return found;
}
}  // namespace

int main() {
    const uint32_t DEST = 1;
    {   // 1. source débranchée avant sa fin
        pwa::Engine e(48000);
        W w; w.create(2, 5).create(3, 1).connect(2, 3).connect(3, DEST).start(2, 0).stop(2, 0.5);
        submit(e, w);
        const float before = render(e, 0.1);
        W cut; cut.disconnectAll(3).release(2).release(3);
        submit(e, cut);
        render(e, 1.0);
        check(before > 0.1f, "la source joue tant qu'elle est branchée");
        check(endedContains(e, 2), "source débranchée de la sortie : « ended » envoyé à son arrêt");
        render(e, 0.1);
        check(e.lookup(2) == nullptr && e.lookup(3) == nullptr, "source et gain débranchés libérés");
    }
    {   // 2. démarrée avant d'être branchée : pas d'avance (même départ que Chromium)
        pwa::Engine a(48000), b(48000);
        W one; one.create(2, 5).create(3, 1).connect(3, DEST).start(2, 0).connect(2, 3);
        submit(a, one);
        W first; first.create(2, 5).create(3, 1).connect(3, DEST).start(2, 0);
        submit(b, first);
        W later; later.connect(2, 3);
        submit(b, later);  // appliqué au même quantum : les deux lots arrivent avant le rendu
        const int q = 40;
        std::vector<float> x(q * pwa::kQ * 2), y(q * pwa::kQ * 2);
        a.renderQuanta(x.data(), q); b.renderQuanta(y.data(), q);
        check(std::memcmp(x.data(), y.data(), x.size() * sizeof(float)) == 0, "branchement dans un second lot : même son");
    }
    {   // 3. compresseurs suivis à part
        pwa::Engine e(48000);
        W w;
        for (uint32_t id = 2; id < 20002; ++id) w.create(id, 1);
        w.create(30000, 10).create(30001, 10).connect(30000, DEST).connect(30001, DEST);
        submit(e, w);
        render(e, 0.01);
        W rel;
        for (uint32_t id = 2; id < 20002; ++id) rel.release(id);
        submit(e, rel);
        render(e, 0.01);
        render(e, 0.01);
        check(e.compressors.size() == 2, "2 compresseurs suivis après 20 000 nœuds libérés");
        W gone; gone.disconnectAll(30001).release(30001);
        submit(e, gone);
        render(e, 0.01); render(e, 0.01);
        check(e.compressors.size() == 1 && e.compressors[0]->id == 30000, "compresseur libéré retiré de la liste");
    }
    {   // 4. commandes sur un nœud déjà libéré
        pwa::Engine e(48000);
        W w; w.create(2, 5).connect(2, DEST).start(2, 0);
        submit(e, w);
        render(e, 0.05);
        W late; late.release(99999).stop(99998, 1.0).disconnectAll(99997);
        std::string err;
        const bool ok = submit(e, late, &err);
        check(ok && err.empty(), "libérer, arrêter, débrancher un nœud disparu : accepté");
        check(e.stats.staleCommands.load() == 3, "commandes ignorées comptées (3)");
        check(render(e, 0.05) > 0.1f, "le moteur continue de jouer");
    }
    {   // 5. tampon démesuré
        pwa::Engine e(48000);
        W w; w.put<uint8_t>(13).put<uint32_t>(5).put<uint16_t>(32).put<uint32_t>(4000000000u).put(48000.0).put<uint8_t>(0);
        std::string err;
        const bool ok = submit(e, w, &err);
        check(!ok && err == "tampon trop volumineux", "tampon de 32 × 4 milliards de trames refusé sans allocation");
    }
    {   // 6. fin audible : une traîne à −94 dBFS (audible après +36 dB de renfort) n'est plus jugée muette
        pwa::Buffer b; b.channels = 1; b.length = 48000; b.data.assign(1, std::vector<float>(48000, 0.f));
        for (int i = 0; i < 1000; ++i) b.data[0][size_t(i)] = 0.5f;
        for (int i = 1000; i < 30000; ++i) b.data[0][size_t(i)] = (i & 1) ? 2e-5f : -2e-5f;  // −94 dBFS
        b.measureAudibleEnd();
        check(b.audibleEnd >= 30000, "traîne à −94 dBFS gardée jusqu'au bout");
        for (int i = 1000; i < 30000; ++i) b.data[0][size_t(i)] = (i & 1) ? 5e-6f : -5e-6f;  // −106 dBFS
        b.measureAudibleEnd();
        check(b.audibleEnd >= 30000, "traîne à −106 dBFS gardée (3.29.39 : seuil −120 dBFS)");
        for (int i = 1000; i < 30000; ++i) b.data[0][size_t(i)] = (i & 1) ? 5e-7f : -5e-7f;  // −126 dBFS
        b.measureAudibleEnd();
        check(b.audibleEnd > 1000 && b.audibleEnd <= 1064, "traîne à −126 dBFS : la source peut s'arrêter");
    }
    {   // 7. 3.29.39 : garde-fou natif créé par le protocole (type 17), suivi avec les compresseurs, plafond tenu
        pwa::Engine e(48000);
        W w; w.create(2, 5).create(3, 17).connect(2, 3).connect(3, DEST).start(2, 0);
        std::string err;
        check(submit(e, w, &err) && err.empty(), "type 17 (garde-fou) accepté");
        const float peak = render(e, 0.5);
        check(peak > 0.85f && peak <= 0.8911f, "sinus pleine échelle plafonné à 0,891 (−1 dBFS)");
        check(e.compressors.size() == 1 && pwa::compressorReduction(e.compressors[0]) < -0.5f, "réduction du garde-fou lisible (dB)");
        // 3.29.40 : garde-fou libéré : retiré de la liste (avant : pointeur libéré, lu par l'état du moteur)
        W gone; gone.disconnectAll(3).release(3).disconnectAll(2).release(2);
        submit(e, gone);
        render(e, 0.05); render(e, 0.05);
        check(e.compressors.empty(), "garde-fou libéré retiré de la liste des compresseurs");
    }
    std::printf("%s\n", fails ? "ÉCHEC" : "OK");
    return fails;
}


