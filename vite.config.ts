import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { fileURLToPath } from "node:url";

/**
 *  npm run build        → dist/        (GitHub Pages 웹 버전, 파일 여러 개)
 *  npm run build:single → dist-single/index.html (파일 1개짜리, 더블클릭으로 열림, 인터넷 없어도 됨)
 */
export default defineConfig(({ mode }) => {
  const single = mode === "single";
  const font = fileURLToPath(new URL(single ? "./src/fonts-single.css" : "./src/fonts-web.css", import.meta.url));
  return {
    plugins: [react(), tailwindcss(), ...(single ? [viteSingleFile()] : [])],
    base: "./",
    resolve: { alias: { "virtual:app-font.css": font } },
    // public/ 의 data.json(실제 자료)이 파일 1개 버전에 섞이지 않도록
    publicDir: single ? false : "public",
    build: single
      ? { outDir: "dist-single", emptyOutDir: true, assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 10_000 }
      : { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 2_000 },
    test: {
      environment: "node",
      include: ["tests/**/*.test.ts"],
      testTimeout: 30000,
    },
  } as any;
});
