import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ExcelJS se ejecuta en Node. Su lector carga adaptadores opcionales (S3)
  // que no intervienen en la exportación de libros y no se deben empaquetar.
  serverExternalPackages: ["exceljs"],
};

export default nextConfig;
