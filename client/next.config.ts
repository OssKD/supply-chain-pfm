import { networkInterfaces } from "os";
import type { NextConfig } from "next";

// Lets a phone on the same Wi-Fi load the dev site through this computer's IP address (QR codes).
const localAddresses = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter((address) => address.family === "IPv4" && !address.internal)
  .map((address) => address.address);

const nextConfig: NextConfig = {
  reactCompiler: true,
  allowedDevOrigins: localAddresses,
};

export default nextConfig;
