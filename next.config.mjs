/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Wix resizes its own photos; nothing goes through Vercel's image optimiser. See src/lib/imageLoader.ts.
    loader: "custom",
    loaderFile: "./src/lib/imageLoader.ts",
    remotePatterns: [
      { protocol: "https", hostname: "static.wixstatic.com" },
    ],
  },

  // The old /list address goes to /shop for good, and the category or search in the address goes with it. /shop then sends
  // a ?cat= address on to the category's own page, /shop/<category>.
  async redirects() {
    return [
      { source: "/list", destination: "/shop", permanent: true },
    ];
  },

};

export default nextConfig;