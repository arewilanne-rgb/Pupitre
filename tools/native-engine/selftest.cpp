// Contrôles internes : FFT réelle contre une DFT directe.
#include <cstdio>
#include <random>

#include "pwa_fft.h"

int main() {
    int fails = 0;
    std::mt19937 rng(1);
    std::uniform_real_distribution<float> u(-1, 1);
    for (int n : {8, 256, 2048}) {
        std::vector<float> x(n), y(n);
        for (auto& v : x) v = u(rng);
        pwa::RealFFT f(n);
        std::vector<pwa::cfloat> X(n / 2 + 1);
        f.forward(x.data(), X.data());
        double err = 0;
        for (int k = 0; k <= n / 2; ++k) {
            std::complex<double> s = 0;
            for (int i = 0; i < n; ++i) s += double(x[i]) * std::exp(std::complex<double>(0, -2 * M_PI * k * i / n));
            err = std::max(err, std::abs(s - std::complex<double>(X[k])));
        }
        f.inverse(X.data(), y.data());
        double rerr = 0;
        for (int i = 0; i < n; ++i) rerr = std::max(rerr, double(std::fabs(x[i] - y[i])));
        std::printf("FFT %5d : écart direct %.2e, aller-retour %.2e\n", n, err, rerr);
        if (err > 1e-3 * n || rerr > 1e-5) ++fails;
    }
    std::printf("%s\n", fails ? "ÉCHEC" : "OK");
    return fails;
}


