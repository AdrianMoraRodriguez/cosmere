import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Los enlaces antiguos (sin campaña en la URL) llevan a Caminapiedras,
  // que era la única campaña cuando se crearon.
  async redirects() {
    return [
      { source: "/wiki", destination: "/c/archivo/wiki", permanent: false },
      { source: "/wiki/:path*", destination: "/c/archivo/wiki/:path*", permanent: false },
      { source: "/fichas", destination: "/c/archivo/fichas", permanent: false },
      { source: "/fichas/:id", destination: "/c/archivo/fichas/:id", permanent: false },
    ];
  },
};

export default nextConfig;
