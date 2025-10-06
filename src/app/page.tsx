// src/app/page.tsx
"use client";

import { useEffect, useState } from "react";
import ExpenseForm from "@/components/expense-form";
import Header from "@/components/layout/header";


export default function Page() {
  const [year, setYear] = useState<number | null>(null);
  
  useEffect(() => {
    // This will only run on the client, after initial hydration
    setYear(new Date().getFullYear());
  }, []); // Empty dependency array ensures this runs once on mount

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      <main className="flex-1 container mx-auto px-4 py-8 md:py-12">
        <div className="max-w-7xl mx-auto">
          <ExpenseForm />
        </div>
      </main>
      <footer className="text-center p-6 text-muted-foreground text-sm no-print">
        {year !== null ? <p>&copy; {year} ViajeFacil. Todos los derechos reservados.</p> : <p>Cargando...</p>}
      </footer>
    </div>
  )
}
