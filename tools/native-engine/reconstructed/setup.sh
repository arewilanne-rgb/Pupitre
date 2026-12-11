#!/bin/bash
# 3.29.25 : chaîne de compilation arm64 Android reconstruite, sans NDK téléchargeable (voir README.md).
# Usage : PUPITRE_TC=~/pupitre-tc bash setup.sh <APK Cinematic de base>
# Prérequis : clang/lld 18 ou plus récents, llvm-ar, llvm-strip, python3, git (accès à github.com).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); APK=$(readlink -f "$1")
source "$HERE/env.sh"; mkdir -p "$TC" && cd "$TC"
# Sources exactes utilisées pour la 3.29.25
[ -d bionic ] || { git clone -q --filter=blob:none --sparse https://github.com/aosp-mirror/platform_bionic bionic; git -C bionic sparse-checkout set --no-cone '/libc/include/' '/libc/kernel/uapi/' '/libc/kernel/android/' '/libc/arch-common/' '/libc/libc.map.txt' '/libm/libm.map.txt' '/libdl/libdl.map.txt' '/libc/private/' '/libc/platform/'; git -C bionic checkout -q 731631f300090436d7f5df80d50b6275c8c60a93; }
[ -d llvm ] || { git clone -q --filter=blob:none --sparse -b release/19.x https://github.com/llvm/llvm-project llvm; git -C llvm sparse-checkout set --no-cone '/libcxx/include/' '/libcxxabi/include/' '/libunwind/' '/libcxx/vendor/' '/compiler-rt/lib/builtins/'; git -C llvm checkout -q cd708029e0b2869e80abe31ddb175f7c35361f90; }
[ -d oboe ] || git clone -q --depth 1 -b 1.9.3 https://github.com/google/oboe oboe
# En-têtes libc++ avec l'ABI du NDK (__ndk1), comme libc++_shared.so de l'APK
mkdir -p sys/include/c++/v1 sys/include/jni sys/lib sys/crt sys/unwind sys/builtins
cp -r llvm/libcxx/include/. sys/include/c++/v1/; rm -f sys/include/c++/v1/__config_site.in sys/include/c++/v1/CMakeLists.txt sys/include/c++/v1/module.modulemap.in
cp llvm/libcxxabi/include/*.h sys/include/c++/v1/
cat > sys/include/c++/v1/__config_site <<'CFG'
#ifndef _LIBCPP___CONFIG_SITE
#define _LIBCPP___CONFIG_SITE
#define _LIBCPP_ABI_VERSION 1
#define _LIBCPP_ABI_NAMESPACE __ndk1
#define _LIBCPP_HAS_THREAD_API_PTHREAD
#define _LIBCPP_HAS_NO_VENDOR_AVAILABILITY_ANNOTATIONS
#define _LIBCPP_PSTL_BACKEND_SERIAL
#define _LIBCPP_HARDENING_MODE_DEFAULT _LIBCPP_HARDENING_MODE_NONE
#endif
CFG
cp llvm/libcxx/vendor/llvm/default_assertion_handler.in sys/include/c++/v1/__assertion_handler
# JNI : en-têtes du JDK (types et table de fonctions JNI identiques sur arm64)
J=$(dirname "$(dirname "$(readlink -f "$(which javac)")")"); cp "$J/include/jni.h" "$J/include/linux/jni_md.h" sys/include/jni/
# Bibliothèques réelles de l'APK (liaison et vérification des symboles)
python3 - "$APK" <<'PY'
import sys,zipfile;z=zipfile.ZipFile(sys.argv[1])
for n in ('libc++_shared.so','liboboe.so'):open('sys/lib/'+n,'wb').write(z.read('lib/arm64-v8a/'+n))
PY
# libc, libm, libdl factices : symboles de l'API 24 seulement (fichiers .map de bionic), pour -z defs
python3 "$HERE/mkstubs.py" 24
# crtbegin_so / crtend_so (bionic) avec la note Android (API 24)
$CC -O2 -I$B -I$B/arch-common/bionic -c $B/arch-common/bionic/crtbegin_so.c -o sys/crt/crtbegin_so_c.o
printf '  .section .note.android.ident,"a",%%note\n  .balign 4\n  .type abitag, %%object\nabitag:\n  .long 2f-1f\n  .long 3f-2f\n  .long 1\n1:.ascii "Android\\0"\n2:.long 24\n3:\n  .size abitag, .-abitag\n  .section .note.GNU-stack,"",%%progbits\n' > sys/crt/crtbrand.S
printf '  .section .note.GNU-stack,"",%%progbits\n  .section .eh_frame,"a",@progbits\n  .balign 4\n  .type __FRAME_END__, @object\n  .size __FRAME_END__, 4\n__FRAME_END__:\n  .zero 4\n' > sys/crt/crtend_so.S
$CC -c sys/crt/crtbrand.S -o sys/crt/crtbrand.o; ld.lld -r sys/crt/crtbegin_so_c.o sys/crt/crtbrand.o -o sys/crt/crtbegin_so.o; $CC -c sys/crt/crtend_so.S -o sys/crt/crtend_so.o
# libunwind (statique, symboles cachés) et quelques fonctions de compiler-rt (multiplications complexes, long double)
U=$TC/llvm/libunwind; (cd sys/unwind && rm -f *.o
 for f in libunwind.cpp libunwind_ext.cpp Unwind_AIXExtras.cpp; do [ -f $U/src/$f ] && $CXX -O2 -std=c++17 -fno-exceptions -fno-rtti -fvisibility=hidden -D_LIBUNWIND_HIDE_SYMBOLS -D_LIBUNWIND_IS_NATIVE_ONLY -I$U/include -c $U/src/$f; done
 for f in UnwindLevel1.c UnwindLevel1-gcc-ext.c Unwind-sjlj.c; do $CC -O2 -std=c99 -fvisibility=hidden -D_LIBUNWIND_HIDE_SYMBOLS -D_LIBUNWIND_IS_NATIVE_ONLY -I$U/include -c $U/src/$f; done
 for f in UnwindRegistersRestore.S UnwindRegistersSave.S; do $CC -fvisibility=hidden -D_LIBUNWIND_HIDE_SYMBOLS -D_LIBUNWIND_IS_NATIVE_ONLY -I$U/include -c $U/src/$f; done
 llvm-ar rcs libunwind.a *.o)
(cd sys/builtins && rm -f *.o && for f in mulsc3 muldc3 divsc3 divdc3 multc3 divtc3 addtf3 subtf3 multf3 divtf3 extenddftf2 extendsftf2 trunctfdf2 trunctfsf2 fixtfdi fixtfsi fixunstfdi fixunstfsi floatditf floatsitf floatunditf floatunsitf comparetf2 powitf2 powisf2 powidf2 clear_cache; do $CC -O2 -std=c11 -fvisibility=hidden -DVISIBILITY_HIDDEN -c $TC/llvm/compiler-rt/lib/builtins/$f.c -o $f.o; done && llvm-ar rcs libbuiltins.a *.o)
echo "Chaîne prête dans $TC. Construire : bash $HERE/build-so.sh <sources Pupitre> <sortie .so>"


