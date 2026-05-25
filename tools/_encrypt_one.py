#!/usr/bin/env python3
"""
临时加密脚本 —— 用纯 Python 标准库实现 AES-128-CBC + 坐标偏移加密。
用于在 Node.js 不可用时直接加密关卡数据。

用法: python3 tools/_encrypt_one.py
输出: level-001 的 differencesEncrypted 字符串
"""
import json, os, hashlib, hmac, struct, base64

# ============================================================
# 纯 Python AES-128 实现（最小化，仅供加密使用）
# ============================================================

SBOX = [
    0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
    0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
    0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
    0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
    0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
    0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
    0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
    0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
    0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
    0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
    0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
    0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
    0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
    0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
    0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
    0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16,
]

RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36]

def sub_bytes(state):
    return [SBOX[b] for b in state]

def shift_rows(state):
    return [
        state[0], state[5], state[10], state[15],
        state[4], state[9], state[14], state[3],
        state[8], state[13], state[2], state[7],
        state[12], state[1], state[6], state[11],
    ]

def xtime(a):
    return ((a << 1) ^ 0x1b) & 0xff if a & 0x80 else (a << 1) & 0xff

def mix_column(col):
    t = col[0] ^ col[1] ^ col[2] ^ col[3]
    u = col[0]
    col[0] ^= t ^ xtime(col[0] ^ col[1])
    col[1] ^= t ^ xtime(col[1] ^ col[2])
    col[2] ^= t ^ xtime(col[2] ^ col[3])
    col[3] ^= t ^ xtime(u ^ col[3])
    return col

def mix_columns(state):
    for i in range(4):
        c = [state[i], state[i+4], state[i+8], state[i+12]]
        mix_column(c)
        state[i] = c[0]; state[i+4] = c[1]; state[i+8] = c[2]; state[i+12] = c[3]
    return state

def add_round_key(state, round_key):
    return [s ^ k for s, k in zip(state, round_key)]

def key_expansion(key):
    """Expand 16-byte key to 176 bytes (11 round keys)."""
    Nk, Nb, Nr = 4, 4, 10
    w = [0] * (Nb * (Nr + 1) * 4)
    for i in range(Nk * 4):
        w[i] = key[i]
    for i in range(Nk, Nb * (Nr + 1)):
        temp = w[(i-1)*4:(i-1)*4+4]
        if i % Nk == 0:
            temp = temp[1:] + temp[:1]  # RotWord
            temp = [SBOX[b] for b in temp]  # SubWord
            temp[0] ^= RCON[i // Nk - 1]
        elif Nk > 6 and i % Nk == 4:
            temp = [SBOX[b] for b in temp]
        for j in range(4):
            w[i*4+j] = w[(i-Nk)*4+j] ^ temp[j]
    # Return as list of 16-byte round keys
    return [bytes(w[i*16:(i+1)*16]) for i in range(Nr + 1)]

def aes_encrypt_block(block, round_keys):
    """Encrypt one 16-byte block."""
    state = list(block)
    state = add_round_key(state, round_keys[0])
    for r in range(1, 10):
        state = sub_bytes(state)
        state = shift_rows(state)
        state = mix_columns(state)
        state = add_round_key(state, round_keys[r])
    state = sub_bytes(state)
    state = shift_rows(state)
    state = add_round_key(state, round_keys[10])
    return bytes(state)

def pkcs7_pad(data, block_size=16):
    pad_len = block_size - (len(data) % block_size)
    return data + bytes([pad_len] * pad_len)

def aes_cbc_encrypt(plaintext, key, iv):
    """AES-128-CBC encrypt with PKCS#7 padding."""
    round_keys = key_expansion(list(key))
    padded = pkcs7_pad(plaintext, 16)
    ciphertext = b''
    prev = iv
    for i in range(0, len(padded), 16):
        block = bytes(b ^ p for b, p in zip(padded[i:i+16], prev))
        encrypted = aes_encrypt_block(block, round_keys)
        ciphertext += encrypted
        prev = encrypted
    return ciphertext

# ============================================================
# 加密流水线（与 tools/encrypt-levels.js 完全一致）
# ============================================================

def derive_key(passphrase_str):
    """PBKDF2 派生 AES-128 密钥。"""
    return hashlib.pbkdf2_hmac(
        'sha256',
        passphrase_str.encode('utf-8'),
        b'fd-game-salt',
        10000,
        dklen=16
    )

def derive_offset(seed_str, axis):
    """从 offsetSeed 派生坐标偏移量（HMAC-SHA256）。"""
    h = hmac.new(seed_str.encode('utf-8'), axis.encode('utf-8'), 'sha256')
    return struct.unpack('>H', h.digest()[:2])[0]

MAX_COORD = 65536

def apply_offset(regions, ox, oy):
    """对坐标应用偏移（与 encrypt-levels.js applyCoordinateOffset 一致）。"""
    result = []
    for r in regions:
        shifted = dict(r)
        if r['type'] == 'circle' and 'center' in r:
            shifted['center'] = {
                'x': (r['center']['x'] + ox) % MAX_COORD,
                'y': (r['center']['y'] + oy) % MAX_COORD,
            }
        if r['type'] == 'polygon' and 'vertices' in r:
            shifted['vertices'] = [
                {'x': (v['x'] + ox) % MAX_COORD, 'y': (v['y'] + oy) % MAX_COORD}
                for v in r['vertices']
            ]
        result.append(shifted)
    return result

def encrypt_one_level(differences, aes_key):
    """加密单关差异数据。"""
    # 1. 随机 offsetSeed
    offset_seed = struct.unpack('>I', os.urandom(4))[0]

    # 2. 偏移量
    ox = derive_offset(str(offset_seed), 'x')
    oy = derive_offset(str(offset_seed), 'y')

    # 3. 坐标偏移
    shifted = apply_offset(differences, ox, oy)

    # 4. AES-128-CBC
    iv = os.urandom(16)
    plaintext = json.dumps(shifted, ensure_ascii=False).encode('utf-8')
    ciphertext = aes_cbc_encrypt(plaintext, aes_key, iv)

    # 5. 打包
    envelope = {
        'ciphertext': base64.b64encode(ciphertext).decode('ascii'),
        'iv': base64.b64encode(iv).decode('ascii'),
        'offsetSeed': str(offset_seed),
        'version': 1,
    }
    return json.dumps(envelope, ensure_ascii=False)

# ============================================================
# 主流程
# ============================================================

def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    repo_root = os.path.dirname(script_dir)

    json_path = os.path.join(repo_root, 'levels_answers_plain.json')
    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    passphrase = os.environ.get('DIFFGAME_AES_KEY', 'b8b4f241')
    print(f'[INFO] Passphrase: {passphrase}')
    aes_key = derive_key(passphrase)
    print(f'[INFO] AES Key: {aes_key.hex()}')

    if 'levels' in data:
        levels = data['levels']
    else:
        levels = data

    if 'level-001' not in levels:
        print('[ERROR] level-001 not found in JSON')
        return

    entry = levels['level-001']
    diffs = entry['differences'] if 'differences' in entry else entry
    print(f'[INFO] level-001: {entry.get("name", "?")} — {len(diffs)} differences')

    encrypted = encrypt_one_level(diffs, aes_key)
    print(f'\n[DONE] differencesEncrypted value for level-001:')
    print(encrypted)

if __name__ == '__main__':
    main()
