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
    },
  },
});
