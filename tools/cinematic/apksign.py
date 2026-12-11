#!/usr/bin/env python3
"""Signature APK v2 + v3 (schémas Android 7+ et 9+) avec la clé de test Cinematic, sans SDK ni uber-apk-signer.

3.29.25 : l'environnement de construction n'a ni apksigner ni accès aux dépôts Maven ; ce module suit la
spécification publique (https://source.android.com/docs/security/features/apksigning/v2 et /v3), comme les APK
précédentes : RSASSA-PKCS1-v1_5 SHA-256, attribut « stripping protection » v2 → v3, même certificat.
Vérification : apksigtool verify (PyPI), puis installation par-dessus la version précédente sur la tablette.

Usage : python3 tools/cinematic/apksign.py entree-alignee.apk sortie.apk [keystore.p12 alias motdepasse]
"""
import hashlib, struct, sys
from pathlib import Path
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.serialization import pkcs12

V2_ID, V3_ID, STRIP_ID = 0x7109871a, 0xf05368c0, 0xbeeff00d
RSA_PKCS1_SHA256 = 0x0103
MIN_SDK, MAX_SDK = 24, 0x7fffffff


def lp(b):  # préfixe de longueur u32
    return struct.pack('<I', len(b)) + b


def find_eocd(data):
    for i in range(len(data) - 22, max(-1, len(data) - 22 - 65536), -1):
        if data[i:i + 4] == b'PK\x05\x06':
            return i
    raise ValueError('EOCD introuvable')


def content_digest(data, cd_off, eocd_off):
    sections = [data[:cd_off], data[cd_off:eocd_off], data[eocd_off:]]
    chunks = []
    for sec in sections:
        for i in range(0, len(sec), 1 << 20):
            c = sec[i:i + (1 << 20)]
            chunks.append(hashlib.sha256(b'\xa5' + struct.pack('<I', len(c)) + c).digest())
    return hashlib.sha256(b'\x5a' + struct.pack('<I', len(chunks)) + b''.join(chunks)).digest()


def signer_block(digest, cert_der, key, pub_der, v3):
    digests = lp(lp(struct.pack('<I', RSA_PKCS1_SHA256) + lp(digest)))
    certs = lp(lp(cert_der))
    if v3:
        signed = digests + certs + struct.pack('<II', MIN_SDK, MAX_SDK) + lp(b'')
    else:
        signed = digests + certs + lp(lp(struct.pack('<I', STRIP_ID) + struct.pack('<I', 3)))
    sig = key.sign(signed, padding.PKCS1v15(), hashes.SHA256())
    sigs = lp(lp(struct.pack('<I', RSA_PKCS1_SHA256) + lp(sig)))
    body = lp(signed) + (struct.pack('<II', MIN_SDK, MAX_SDK) if v3 else b'') + sigs + lp(pub_der)
    return lp(lp(body))  # séquence de signataires (un seul)


def sign(src, dst, ks='tools/cinematic/test-signing.keystore', alias='cinematic', password='android'):
    data = Path(src).read_bytes()
    eocd = find_eocd(data)
    cd_size, cd_off = struct.unpack('<II', data[eocd + 12:eocd + 20])
    assert cd_off + cd_size == eocd, 'archive ZIP inattendue (commentaire ou données après le répertoire)'
    assert data[cd_off - 16:cd_off] != b'APK Sig Block 42', 'APK déjà signée'
    key, cert, _ = pkcs12.load_key_and_certificates(Path(ks).read_bytes(), password.encode())
    cert_der = cert.public_bytes(serialization.Encoding.DER)
    pub_der = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    digest = content_digest(data, cd_off, eocd)
    pairs = b''
    for bid, v3 in ((V2_ID, False), (V3_ID, True)):
        val = signer_block(digest, cert_der, key, pub_der, v3)
        pairs += struct.pack('<QI', 4 + len(val), bid) + val
    size = len(pairs) + 8 + 16
    block = struct.pack('<Q', size) + pairs + struct.pack('<Q', size) + b'APK Sig Block 42'
    new_eocd = bytearray(data[eocd:])
    struct.pack_into('<I', new_eocd, 16, cd_off + len(block))
    Path(dst).write_bytes(data[:cd_off] + block + data[cd_off:eocd] + bytes(new_eocd))
    return hashlib.sha256(cert_der).hexdigest()


if __name__ == '__main__':
    a = sys.argv[1:]
    print('certificat SHA-256', sign(*a))


