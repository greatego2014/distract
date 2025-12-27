import { defineConfig } from 'wxt';
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import react from "@vitejs/plugin-react";

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  srcDir: "src",
  manifest: {
    name: "distacted",
    description: "Block distracting websites with customizable unlock challenges",
    permissions: ["webNavigation", "storage", "tabs", "activeTab", "scripting"],
    host_permissions: ["<all_urls>"],
  },
  vite: () => ({
    plugins: [
      tailwindcss(),
      react({
        babel: {
          plugins: [["babel-plugin-react-compiler", {}]],
        },
      }),
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  }),
});
