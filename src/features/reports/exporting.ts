/** 리포트 내보내기: PNG(카톡 공유) / PDF(인쇄) / 텍스트 복사 */
import html2canvas from "html2canvas-pro";

/** 지면을 2배 해상도 PNG 로 (폭 1080px) */
export async function paperToPng(el: HTMLElement): Promise<Blob> {
  await document.fonts.ready;
  const canvas = await html2canvas(el, {
    scale: 2,
    backgroundColor: "#ffffff",
    useCORS: true,
    logging: false,
    // 축소 미리보기와 상관없이 원래 크기(540px)로 캡처
    width: el.offsetWidth,
    height: el.offsetHeight,
    // 미리보기용 축소(transform)는 캡처에서 빼기
    onclone: (doc) => {
      // html2canvas 는 글자를 캔버스에 그릴 때 고정폭 숫자(tabular-nums)·자간을 반영하지 못해
      // 화면 배치와 실제 글자 폭이 어긋남(숫자 뒤 빈칸) → 캡처본은 기본 숫자·자간 0 으로 배치
      const st = doc.createElement("style");
      st.textContent = ".report-paper, .report-paper * { letter-spacing: 0 !important; font-variant-numeric: normal !important; font-feature-settings: normal !important; }";
      doc.head.appendChild(st);
      doc.querySelectorAll<HTMLElement>("[data-preview-scale]").forEach((n) => {
        n.style.transform = "none";
        n.style.width = "auto";
        n.style.height = "auto";
      });
    },
  });
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("이미지 만들기 실패"))), "image/png"));
}

/** 휴대폰이면 공유 시트(카카오톡 선택 가능), 아니면 파일 저장 */
export async function sharePng(blob: Blob, fileName: string, title: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], fileName, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 카톡 인앱 브라우저 등 clipboard API 가 막힌 경우
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
