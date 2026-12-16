import type { Metadata } from "next";
import { PdfToExcelTool } from "@/tools/pdf-manager/pdf-to-excel-tool";

export const metadata: Metadata = {
  title: "PDF to EXCEL",
  description: "Extract PDF text columns into an Excel (.xlsx) workbook or CSV file.",
};

export default function Page() {
  return <PdfToExcelTool />;
}
