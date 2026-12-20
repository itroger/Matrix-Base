import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@matrixbase/ui", "@matrixbase/schemas"],
};

export default config;
