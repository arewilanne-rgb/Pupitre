#!/bin/bash
# Build libpupitre_audio.so for arm64-v8a with the reconstructed toolchain.
# Usage: build-so.sh <source root> <output .so> [extra compiler flags...]
set -euo pipefail
source "$(dirname "$0")/env.sh"
SRC=$1; OUT=$2; shift 2
OBJ=$(mktemp -d)
FLAGS="-std=c++17 -O2 -ffp-contract=off -pthread -ffile-prefix-map=$(cd "$SRC" && pwd)=/src $*"
for f in "$SRC"/app/src/main/cpp/pwa/*.cpp "$SRC"/app/src/main/cpp/pwa_android.cpp; do
  $CXX $FLAGS -I"$SRC/app/src/main/cpp" -I"$OBOE_INC" -c "$f" -o "$OBJ/$(basename "$f" .cpp).o" &
done
wait
for f in "$SRC"/app/src/main/cpp/pwa/*.cpp "$SRC"/app/src/main/cpp/pwa_android.cpp; do
  test -f "$OBJ/$(basename "$f" .cpp).o" || { echo "compile failed: $f"; exit 1; }
done
clang++ --target=$TARGET -fuse-ld=lld -shared -nostdlib -o "$OUT" \
  "$CRT/crtbegin_so.o" "$OBJ"/*.o $TC/sys/unwind/libunwind.a $TC/sys/builtins/libbuiltins.a \
  "$LIBS/libc++_shared.so" "$LIBS/liboboe.so" "$STUBS/libm.so" "$STUBS/libdl.so" "$STUBS/libc.so" \
  "$CRT/crtend_so.o" \
  -Wl,-soname,libpupitre_audio.so -Wl,-z,defs -Wl,-z,max-page-size=16384 -Wl,-z,relro -Wl,-z,now \
  -Wl,--exclude-libs,libunwind.a -Wl,--exclude-libs,libbuiltins.a -Wl,--gc-sections -Wl,--build-id=sha1 -Wl,--hash-style=both \
  -Wl,-z,noexecstack -Wl,--no-undefined-version
llvm-strip --strip-unneeded "$OUT"
rm -rf "$OBJ"
echo "built $OUT ($(stat -c %s "$OUT") bytes)"


