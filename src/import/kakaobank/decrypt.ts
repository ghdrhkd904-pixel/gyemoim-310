/**
 * 비밀번호 걸린 엑셀(.xlsx, MS-OFFCRYPTO ECMA-376 Agile / Standard) 복호화 — 브라우저·Node 공용.
 * 카카오뱅크 거래내역 파일은 생년월일 6자리 비밀번호로 암호화되어 온다.
 * Node 전용 라이브러리 대신 @noble(순수 JS) + SheetJS CFB 로 직접 구현.
 */
import * as XLSX from "xlsx";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import { cbc, ecb } from "@noble/ciphers/aes.js";

type Hash = (d: Uint8Array) => Uint8Array;
const HASHES: Record<string, Hash> = { SHA1: sha1, "SHA-1": sha1, SHA256: sha256, SHA384: sha384, SHA512: sha512 };

export class WrongPasswordError extends Error {
  constructor() {
    super("비밀번호가 맞지 않습니다");
  }
}
export class UnsupportedEncryptionError extends Error {}

const CFB = (XLSX as unknown as { CFB: any }).CFB;

const concat = (...arrs: Uint8Array[]) => {
  const out = new Uint8Array(arrs.reduce((s, a) => s + a.length, 0));
  let o = 0;
  for (const a of arrs) {
    out.set(a, o);
    o += a.length;
  }
  return out;
};
const u32 = (n: number) => new Uint8Array([n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]);
const utf16le = (s: string) => {
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[i * 2] = c & 0xff;
    out[i * 2 + 1] = c >> 8;
  }
  return out;
};
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const eq = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const fit = (buf: Uint8Array, len: number, pad: number) => {
  if (buf.length >= len) return buf.slice(0, len);
  const out = new Uint8Array(len).fill(pad);
  out.set(buf);
  return out;
};

/** 파일 앞부분이 OLE(CFB) 이고 EncryptionInfo 스트림이 있으면 암호화된 파일 */
export function isEncrypted(bytes: Uint8Array): boolean {
  const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (!ole.every((b, i) => bytes[i] === b)) return false;
  try {
    const cfb = CFB.read(bytes, { type: "array" });
    return !!CFB.find(cfb, "EncryptionInfo");
  } catch {
    return false;
  }
}

function stream(cfb: any, name: string): Uint8Array {
  const e = CFB.find(cfb, name);
  if (!e) throw new UnsupportedEncryptionError(`${name} 스트림이 없습니다`);
  return e.content instanceof Uint8Array ? e.content : Uint8Array.from(e.content);
}

function packageSize(pkg: Uint8Array): number {
  const dv = new DataView(pkg.buffer, pkg.byteOffset, 8);
  return dv.getUint32(0, true) + dv.getUint32(4, true) * 2 ** 32;
}

export function decryptXlsx(bytes: Uint8Array, password: string): Uint8Array {
  const cfb = CFB.read(bytes, { type: "array" });
  const info = stream(cfb, "EncryptionInfo");
  const pkg = stream(cfb, "EncryptedPackage");
  const major = info[0] | (info[1] << 8);
  const minor = info[2] | (info[3] << 8);
  if (minor === 4 && (major === 4 || major === 3)) return decryptAgile(info, pkg, password);
  if (minor === 2 && (major === 2 || major === 3 || major === 4)) return decryptStandard(info, pkg, password);
  throw new UnsupportedEncryptionError(`지원하지 않는 암호화 방식 (version ${major}.${minor})`);
}

// ─────────────────────────── Agile (Excel 2010+) ───────────────────────────
function attrs(xml: string, tag: string): Record<string, string> {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*)>`));
  if (!m) throw new UnsupportedEncryptionError(`${tag} 정보가 없습니다`);
  const out: Record<string, string> = {};
  for (const a of m[1].matchAll(/(\w+)="([^"]*)"/g)) out[a[1]] = a[2];
  return out;
}

function decryptAgile(info: Uint8Array, pkg: Uint8Array, password: string): Uint8Array {
  const xml = new TextDecoder().decode(info.subarray(8));
  const kd = attrs(xml, "keyData");
  const ek = attrs(xml, "encryptedKey");
  const H = HASHES[ek.hashAlgorithm];
  const Hd = HASHES[kd.hashAlgorithm];
  if (!H || !Hd || ek.cipherAlgorithm !== "AES" || kd.cipherAlgorithm !== "AES")
    throw new UnsupportedEncryptionError(`지원하지 않는 알고리즘 ${ek.cipherAlgorithm}/${ek.hashAlgorithm}`);

  const salt = b64(ek.saltValue);
  const spin = Number(ek.spinCount);
  const keyLen = Number(ek.keyBits) / 8;
  let h = H(concat(salt, utf16le(password)));
  const buf = new Uint8Array(4 + h.length);
  const dv = new DataView(buf.buffer);
  for (let i = 0; i < spin; i++) {
    dv.setUint32(0, i, true);
    buf.set(h, 4);
    h = H(buf);
  }
  const derive = (blockKey: number[]) => fit(H(concat(h, new Uint8Array(blockKey))), keyLen, 0x36);
  const dec = (key: Uint8Array, iv: Uint8Array, data: Uint8Array) => cbc(key, iv, { disablePadding: true }).decrypt(data);

  // 비밀번호 검증
  const vIn = dec(derive([0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79]), salt, b64(ek.encryptedVerifierHashInput));
  const vHash = dec(derive([0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e]), salt, b64(ek.encryptedVerifierHashValue));
  const hashSize = Number(ek.hashSize);
  if (!eq(H(vIn.slice(0, Number(ek.saltSize))).slice(0, hashSize), vHash.slice(0, hashSize))) throw new WrongPasswordError();

  const secret = dec(derive([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6]), salt, b64(ek.encryptedKeyValue)).slice(0, Number(kd.keyBits) / 8);
  const kdSalt = b64(kd.saltValue);
  const blockSize = Number(kd.blockSize);

  const size = packageSize(pkg);
  const data = pkg.subarray(8);
  const out = new Uint8Array(Math.ceil(data.length / 16) * 16);
  const SEG = 4096;
  for (let i = 0, off = 0; off < data.length; i++, off += SEG) {
    const iv = fit(Hd(concat(kdSalt, u32(i))), blockSize, 0x36);
    let seg = data.subarray(off, off + SEG);
    if (seg.length % 16) seg = fit(seg, Math.ceil(seg.length / 16) * 16, 0);
    out.set(dec(secret, iv, seg), off);
  }
  return out.slice(0, size);
}

// ─────────────────────────── Standard (Excel 2007) ───────────────────────────
function decryptStandard(info: Uint8Array, pkg: Uint8Array, password: string): Uint8Array {
  const dv = new DataView(info.buffer, info.byteOffset, info.byteLength);
  const headerSize = dv.getUint32(8, true);
  const hdr = 12;
  const keyBits = dv.getUint32(hdr + 16, true);
  let p = hdr + headerSize;
  const saltSize = dv.getUint32(p, true);
  p += 4;
  const salt = info.slice(p, p + saltSize);
  p += saltSize;
  const encVerifier = info.slice(p, p + 16);
  p += 16;
  const verifierHashSize = dv.getUint32(p, true);
  p += 4;
  const encVerifierHash = info.slice(p, p + 32);

  let h = sha1(concat(salt, utf16le(password)));
  const buf = new Uint8Array(24);
  const bdv = new DataView(buf.buffer);
  for (let i = 0; i < 50000; i++) {
    bdv.setUint32(0, i, true);
    buf.set(h, 4);
    h = sha1(buf);
  }
  const hf = sha1(concat(h, u32(0)));
  const x = (c: number) => {
    const b = new Uint8Array(64).fill(c);
    for (let i = 0; i < hf.length; i++) b[i] ^= hf[i];
    return sha1(b);
  };
  const key = concat(x(0x36), x(0x5c)).slice(0, keyBits / 8);
  const aes = () => ecb(key, { disablePadding: true });

  const verifier = aes().decrypt(encVerifier);
  const vh = aes().decrypt(encVerifierHash).slice(0, verifierHashSize);
  if (!eq(sha1(verifier), vh)) throw new WrongPasswordError();

  const size = packageSize(pkg);
  let data = pkg.subarray(8);
  if (data.length % 16) data = fit(data, Math.ceil(data.length / 16) * 16, 0);
  return aes().decrypt(data).slice(0, size);
}
