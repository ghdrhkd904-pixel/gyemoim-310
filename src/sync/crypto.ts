/**
 * 계원용 자료 암호화 (AES-256-GCM).
 * 비밀키는 계원용 링크의 # 뒤에만 들어 있고 서버로 전송되지 않는다.
 * → 공개 저장소에 올린 파일은 링크를 모르는 사람에게는 알아볼 수 없는 글자일 뿐.
 */
import { gcm } from "@noble/ciphers/aes.js";

const enc = new TextEncoder();
const dec = new TextDecoder();

export function bytesToB64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64ToBytes(s: string): Uint8Array {
  const bin = atob(s.replace(/\s/g, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const toUrl = (s: string) => s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromUrl = (s: string) => s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);

export const utf8ToB64 = (s: string) => bytesToB64(enc.encode(s));
export const b64ToUtf8 = (s: string) => dec.decode(b64ToBytes(s));

function random(n: number) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

/** 새 비밀키 (링크에 넣는 43글자) */
export const newShareKey = () => toUrl(bytesToB64(random(32)));

export function isShareKey(k: string) {
  return /^[A-Za-z0-9_-]{43}$/.test(k);
}

function keyBytes(key: string) {
  if (!isShareKey(key)) throw new Error("링크의 비밀키 형식이 올바르지 않아요");
  return b64ToBytes(fromUrl(key));
}

export interface Envelope {
  app: "gyemoim310";
  v: 1;
  iv: string;
  ct: string;
}

export function encryptText(text: string, key: string): Envelope {
  const iv = random(12);
  const ct = gcm(keyBytes(key), iv).encrypt(enc.encode(text));
  return { app: "gyemoim310", v: 1, iv: bytesToB64(iv), ct: bytesToB64(ct) };
}

export class WrongKeyError extends Error {
  constructor() {
    super("링크가 바뀌었거나 잘못됐어요. 총무에게 새 링크를 받아 주세요.");
  }
}

export function decryptText(env: Envelope, key: string): string {
  if (env?.app !== "gyemoim310" || env.v !== 1) throw new Error("계모임 자료 파일이 아니에요");
  try {
    return dec.decode(gcm(keyBytes(key), b64ToBytes(env.iv)).decrypt(b64ToBytes(env.ct)));
  } catch {
    throw new WrongKeyError();
  }
}
