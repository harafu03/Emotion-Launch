const { defineConfig } = require("@vue/cli-service");

module.exports = defineConfig({
  transpileDependencies: true,
  devServer: {
    proxy: {
      "/api": {
        target:
          "https://crispy-space-meme-v5jqjq9r645cw5pq-3000.app.github.dev",
        changeOrigin: true,
      },
      "/socket.io": {
        target:
          "https://crispy-space-meme-v5jqjq9r645cw5pq-3000.app.github.dev",
        changeOrigin: true,
        ws: true,
      },
    },
    allowedHosts: "all",

    // 👇 이 부분을 추가/수정하여 wss 프로토콜과 Codespaces 퍼블릭 도메인을 강제합니다.
    client: {
      webSocketURL: {
        protocol: "wss",
        hostname: "crispy-space-meme-v5jqjq9r645cw5pq-8080.app.github.dev",
        port: 443,
      },
    },
  },
});
