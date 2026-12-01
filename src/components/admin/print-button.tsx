"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="btn-light h-10 px-4 print:hidden">
      <Printer size={15} /> Print
    </button>
  );
}
