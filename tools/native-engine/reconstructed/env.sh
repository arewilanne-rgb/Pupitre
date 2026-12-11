# Reconstructed aarch64 Android toolchain (API 24) for Pupitre's native engine.
# Upstream clang/lld + bionic headers (AOSP mirror) + libc++ 19 headers (ABI __ndk1) + Oboe 1.9.3 headers,
# linked against stub libc/libm/libdl generated from bionic map files and the real libc++_shared/liboboe of the APK.
TC=${PUPITRE_TC:-$HOME/pupitre-tc}
B=$TC/bionic/libc
export TARGET=aarch64-linux-android24
export SYSINC="-nostdlibinc -idirafter $B/kernel/uapi/asm-arm64 -idirafter $B/kernel/uapi -idirafter $B/kernel/android/uapi -idirafter $B/include -idirafter $TC/sys/include/jni"
export CXXINC="-nostdinc++ -isystem $TC/sys/include/c++/v1"
export COMMON="--target=$TARGET -ffile-prefix-map=$TC=/tc -fPIC -ffunction-sections -fdata-sections -fstack-protector-strong -D_FORTIFY_SOURCE=2 -mno-outline-atomics -funwind-tables -fno-addrsig"
export CC="clang $COMMON $SYSINC"
export CXX="clang++ $COMMON $CXXINC $SYSINC"
export OBOE_INC=$TC/oboe/include
export LIBS=$TC/sys/lib
export STUBS=$TC/sys/stubs
export CRT=$TC/sys/crt


