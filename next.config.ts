import type { NextConfig } from "next";

// Marca de esta versión del sistema: la ve el navegador y la devuelve /api/version. Si no coinciden, hay una versión
// nueva publicada y la app ofrece actualizar (src/components/layout/actualizar-app.tsx).
const versionApp = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || `local-${Date.now()}`;

const nextConfig: NextConfig = {
  env: { VERSION_APP: versionApp },
  // ExcelJS se ejecuta en Node. Su lector carga adaptadores opcionales (S3)
  // que no intervienen en la exportación de libros y no se deben empaquetar.
  serverExternalPackages: ["exceljs"],
};

export default nextConfig;
