import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 설정은 저장소 루트 .env 하나로 모은다. 웹은 그중 VITE_로 시작하는 값만 읽는다.
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  server: {
    // 휴대폰에서 같은 와이파이로 열어 볼 수 있게 바깥 접속도 받는다.
    host: true,
    // 워크트리에서 서버를 따로 띄워 볼 때는 API_TARGET으로 다른 포트를 가리킨다.
    proxy: { "/api": process.env.API_TARGET ?? "http://localhost:8080" },
  },
});
