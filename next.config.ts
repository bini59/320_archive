import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@bini59/design"],
  serverExternalPackages: ["playwright"],
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/playwright-core/**/*",
      "./node_modules/playwright/node_modules/playwright-core/**/*",
    ],
  },
  experimental: {
    useTypeScriptCli: true,
  },
};

export default withNextIntl(nextConfig);
