import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // The commit this build came from (Amplify sets AWS_COMMIT_ID), served at
  // /version.txt so CI can tell when production runs a given commit.
  env: { COMMIT_ID: process.env.AWS_COMMIT_ID ?? "local" },
};

export default nextConfig;
