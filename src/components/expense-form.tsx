"use client";

import React, { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  ArrowDownTrayIcon,
  PrinterIcon,
  PlusIcon,
  TrashIcon,
  CurrencyDollarIcon,
  HashtagIcon,
  CalendarIcon,
  MapPinIcon,
} from "@heroicons/react/24/outline";
import { db } from "@/lib/firebase";
import {
  collection,
  getDocs,
  addDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";


/* ---------- Tipos ---------- */
type Expense = {
  id: string;
  date: string;           // yyyy-mm-dd
  number?: string;        // No. factura
  description: string;    // concepto
  amount: number;         // consumo
  tip?: number;           // propina ligada a la factura
  createdAt?: Timestamp;
};

/* ---------- Helpers ---------- */
function parseMoney(input: string | number): number {
  if (typeof input === "number") return Number.isFinite(input) ? input : 0;
  const cleaned = String(input).replace(/[^\d.,-]/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}
function formatMoney(n: number): string {
  return n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
}
// No usaremos el uid local, Firestore genera los suyos.
function uid(prefix = "id"): string {
   return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
function todayLocalISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}
function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function ExpenseForm() {
  /* ---------- Estado ---------- */
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expDraft, setExpDraft] = useState<Partial<Expense>>({
    date: "",
    number: "",
    description: "",
    amount: 0,
    tip: 0,
  });

  const [requestedAmount, setRequestedAmount] = useState<string | number>("");
  const [route, setRoute] = useState<string>("");

  const [employeeName, setEmployeeName] = useState<string>("");
  const [employeeRole, setEmployeeRole] = useState<string>("");

  // Cargar datos de Firestore una vez al inicio
  useEffect(() => {
    const fetchExpenses = async () => {
        const q = query(collection(db, "expenses"), orderBy("createdAt", "desc"));
        const querySnapshot = await getDocs(q);
        const items: Expense[] = [];
        querySnapshot.forEach((doc) => {
            items.push({ ...doc.data(), id: doc.id } as Expense);
        });
        setExpenses(items);
    };

    fetchExpenses();
  }, []);


  useEffect(() => {
    setExpDraft((d) => ({ ...d, date: d.date || todayLocalISO() }));
  }, []);

  const totals = useMemo(() => {
    const expenseTotal = expenses.reduce((acc, e) => acc + (e?.amount || 0), 0);
    const tipTotal = expenses.reduce((acc, e) => acc + (e?.tip || 0), 0);
    const grand = expenseTotal + tipTotal;
    const requested = parseMoney(requestedAmount || 0);
    const balance = requested - grand;
    return { expenseTotal, tipTotal, grand, requested, balance };
  }, [expenses, requestedAmount]);

  /* ---------- Acciones ---------- */
  const addExpense = async () => {
    const amount = parseMoney(expDraft.amount ?? 0);
    const tip = parseMoney(expDraft.tip ?? 0);
    if (!expDraft.date || !expDraft.description || amount <= 0) {
      alert("Completa fecha, descripción y consumo (> 0).");
      return;
    }
    const newItem = {
      date: expDraft.date!,
      number: (expDraft.number || "").toString().trim(),
      description: expDraft.description!.toString().trim(),
      amount,
      tip: tip > 0 ? tip : 0,
      createdAt: serverTimestamp(),
    };
    
    // Guardar en Firestore, pero la UI se actualiza localmente
    try {
        const docRef = await addDoc(collection(db, "expenses"), newItem);
        // Actualizar UI localmente
        const localNewItem: Expense = {
            id: docRef.id, // Usamos el ID de Firestore
            date: newItem.date,
            number: newItem.number,
            description: newItem.description,
            amount: newItem.amount,
            tip: newItem.tip,
        };
        setExpenses(prevExpenses => [localNewItem, ...prevExpenses]);

    } catch (error) {
        console.error("Error adding document: ", error);
        alert("No se pudo guardar el gasto en la base de datos.");
        return;
    }

    setExpDraft((d) => ({
      ...d,
      number: "",
      description: "",
      amount: 0,
      tip: 0,
    }));
  };

  const removeExpense = async (id: string) => {
    // Actualizar UI localmente primero
    setExpenses(prevExpenses => prevExpenses.filter(e => e.id !== id));
    // Luego borrar de Firestore en segundo plano
    try {
        await deleteDoc(doc(db, "expenses", id));
    } catch (error) {
        console.error("Error deleting document: ", error);
        alert("No se pudo eliminar el gasto de la base de datos. Recargue la página para ver los datos correctos.");
    }
  };

  /* ---------- Reporte HTML imprimible (con Detalles del viaje y Empleado) ---------- */
  const buildPrintableHTML = () => {
    const rows = expenses
      .map((e) => {
        const total = e.amount + (e.tip || 0);
        return `
      <tr>
        <td>${e.date}</td>
        <td>${e.number || "-"}</td>
        <td>${e.description || ""}</td>
        <td class="right">${formatMoney(e.amount)}</td>
        <td class="right">${formatMoney(e.tip || 0)}</td>
        <td class="right">${formatMoney(total)}</td>
      </tr>`;
      })
      .join("");

    const saldoColor = totals.balance >= 0 ? "#065f46" : "#991b1b";
    const saldoBg = totals.balance >= 0 ? "#ecfdf5" : "#fee2e2";

    return `<!doctype html>
<html lang="es"><head><meta charset="utf-8" />
<title>Reporte de Gastos Ruta</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:24px}
h1{margin:0 0 8px}.muted{color:#666;margin-bottom:16px}
.badge{padding:2px 8px;border-radius:12px;background:#eef2ff;color:#3730a3;font-size:12px}
table{width:100%;border-collapse:collapse;margin:12px 0 24px}
th,td{border:1px solid #e5e7eb;padding:8px;text-align:left;font-size:14px}
th{background:#f8fafc}.right{text-align:right}

/* Detalles del viaje */
.details{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0 16px}
.details .card{border:1px solid #e5e7eb;border-radius:12px;padding:10px;background:#fff}
.details .label{font-size:12px;color:#6b7280;margin-bottom:4px}
.details .value{font-weight:700}

/* Resumen KPI */
.kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:8px 0}
.card{border:1px solid #e5e7eb;border-radius:12px;padding:10px}
.saldo{background:${saldoBg};color:${saldoColor};border:1px solid #e5e7eb;padding:10px;border-radius:12px}
@media print{.no-print{display:none}}
</style></head><body>

<h1>Gastos Ruta</h1>
<div class="muted">Generado: ${new Date().toLocaleString("es-MX")}</div>

<!-- Detalles del viaje -->
<div class="details">
  <div class="card">
    <div class="label">Ruta</div>
    <div class="value">${route || "—"}</div>
  </div>
  <div class="card">
    <div class="label">Monto solicitado</div>
    <div class="value">${formatMoney(totals.requested)}</div>
  </div>
  <div class="card">
    <div class="label">Empleado</div>
    <div class="value">${employeeName || "—"}</div>
  </div>
  <div class="card">
    <div class="label">Puesto</div>
    <div class="value">${employeeRole || "—"}</div>
  </div>
</div>

<!-- Resumen -->
<div class="kpi">
  <div class="card"><div>Monto solicitado</div><strong>${formatMoney(
    totals.requested
  )}</strong></div>
  <div class="card"><div>Gastado (consumo + propina)</div><strong>${formatMoney(
    totals.grand
  )}</strong></div>
  <div class="saldo"><div>Saldo final</div><strong>${formatMoney(
    totals.balance
  )}</strong></div>
</div>

<h2>Facturas <span class="badge">${expenses.length}</span></h2>
<table>
  <thead>
    <tr>
      <th>Fecha</th>
      <th>No. Factura</th>
      <th>Descripción</th>
      <th class="right">Consumo</th>
      <th class="right">Propina</th>
      <th class="right">Total</th>
    </tr>
  </thead>
  <tbody>${rows}</tbody>
  <tfoot>
    <tr>
      <td colspan="3" class="right"><strong>Totales</strong></td>
      <td class="right"><strong>${formatMoney(
        totals.expenseTotal
      )}</strong></td>
      <td class="right"><strong>${formatMoney(totals.tipTotal)}</strong></td>
      <td class="right"><strong>${formatMoney(totals.grand)}</strong></td>
    </tr>
  </tfoot>
</table>

<button class="no-print" onclick="window.print()">Imprimir / Guardar PDF</button>
</body></html>`;
  };

  const onlyPDF = () => {
    if (expenses.length === 0) {
      alert("Captura al menos una factura.");
      return;
    }
    const html = buildPrintableHTML();
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    triggerDownload(blob, "reporte-gastos-ruta.html");
  };

  const exportToExcel = () => {
    if (expenses.length === 0) {
      alert("Captura al menos una factura antes de exportar.");
      return;
    }
    const header = ["FECHA", "FACTURA", "CONSUMO", "PROPINA", "TOTAL", "DESCRIPCIÓN", "RUTA"];
    const rows = expenses.map((e) => [
      e.date,
      e.number || "",
      e.amount,
      e.tip || 0,
      e.amount + (e.tip || 0),
      e.description || "",
      route || "",
    ]);
    rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);

    ws["!cols"] = [
      { wch: 12 },
      { wch: 12 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 40 },
      { wch: 30 },
    ];
    const range = XLSX.utils.decode_range(ws["!ref"] as string);
    for (let R = 1; R <= range.e.r; R++) {
      [2, 3, 4].forEach((C) => {
        const cell = XLSX.utils.encode_cell({ r: R, c: C });
        if (ws[cell]) (ws[cell] as any).t = "n", (ws[cell] as any).z = '"$"#,##0.00';
      });
    }

    // Panel lateral: DETALLES + RESUMEN
    const startR = 1, startC = 8; // Columna I
    XLSX.utils.sheet_add_aoa(ws, [["DETALLES"]], { origin: { r: startR, c: startC } });
    XLSX.utils.sheet_add_aoa(ws, [["Empleado", employeeName || ""]], { origin: { r: startR + 1, c: startC } });
    XLSX.utils.sheet_add_aoa(ws, [["Puesto", employeeRole || ""]],  { origin: { r: startR + 2, c: startC } });
    XLSX.utils.sheet_add_aoa(ws, [["Ruta", route || ""]],            { origin: { r: startR + 3, c: startC } });

    XLSX.utils.sheet_add_aoa(ws, [["RESUMEN"]],                      { origin: { r: startR + 5, c: startC } });
    XLSX.utils.sheet_add_aoa(ws, [["Solicitado", totals.requested]], { origin: { r: startR + 6, c: startC } });
    XLSX.utils.sheet_add_aoa(ws, [["Gastado", totals.grand]],        { origin: { r: startR + 7, c: startC } });
    XLSX.utils.sheet_add_aoa(ws, [["Saldo final", totals.balance]],  { origin: { r: startR + 8, c: startC } });

    // Formato moneda en RESUMEN
    [startR + 6, startR + 7, startR + 8].forEach((r) => {
      const cell = XLSX.utils.encode_cell({ r, c: startC + 1 });
      if (ws[cell]) (ws[cell] as any).t = "n", (ws[cell] as any).z = '"$"#,##0.00';
    });

    XLSX.utils.book_append_sheet(wb, ws, "Reporte");
    const fileName = `Reporte_de_gastos_${new Date().toISOString().slice(0, 10)}.xlsx`;
    try {
      XLSX.writeFile(wb, fileName);
    } catch {
      const ab = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      triggerDownload(
        new Blob([ab], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        fileName
      );
    }
  };

  /* ---------- UI ---------- */
  return (
    <form onSubmit={(e) => e.preventDefault()} className="mx-auto max-w-6xl px-4 py-6">
      {/* Encabezado */}
      <header className="mb-6 flex items-center gap-3">
        <img
          src="/logo.png"
          alt="Gastos Ruta"
          className="h-10 w-10 rounded-xl object-cover shadow-sm"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
        />
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
          <CurrencyDollarIcon className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Gastos Ruta</h1>
          <p className="text-sm text-gray-500">Captura tus facturas y exporta a Excel o PDF.</p>
        </div>
      </header>

      {/* Resumen */}
      <section className="mb-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <CurrencyDollarIcon className="h-5 w-5" /> Monto solicitado
          </div>
          <div className="mt-2 text-2xl font-bold">{formatMoney(totals.requested)}</div>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <CurrencyDollarIcon className="h-5 w-5" /> Gastado (consumo + propina)
          </div>
          <div className="mt-2 text-2xl font-bold">{formatMoney(totals.grand)}</div>
        </div>
        <div className={`rounded-2xl p-4 shadow-sm ${totals.balance >= 0 ? "border border-green-100 bg-green-50" : "border border-red-100 bg-red-50"}`}>
          <div className={`flex items-center gap-2 text-sm ${totals.balance >= 0 ? "text-green-700" : "text-red-700"}`}>
            <CurrencyDollarIcon className="h-5 w-5" /> Saldo final
          </div>
          <div className={`mt-2 text-2xl font-bold ${totals.balance >= 0 ? "text-green-800" : "text-red-800"}`}>
            {formatMoney(totals.balance)}
          </div>
        </div>
      </section>

      {/* Registro de Facturas */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold text-gray-900">Registro de Facturas</h2>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <label className="flex flex-col gap-1">
            <span className="flex items-center gap-1 text-xs font-medium text-gray-600">
              <CalendarIcon className="h-4 w-4" /> Fecha
            </span>
            <input
              type="date"
              value={expDraft.date ?? ""}
              onChange={(e) => setExpDraft((d) => ({ ...d, date: e.target.value }))}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex items-center gap-1 text-xs font-medium text-gray-600">
              <HashtagIcon className="h-4 w-4" /> No. Factura
            </span>
            <input
              type="text"
              placeholder="Opcional"
              value={expDraft.number ?? ""}
              onChange={(e) => setExpDraft((d) => ({ ...d, number: e.target.value }))}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          <label className="col-span-2 flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-600">Descripción</span>
            <input
              type="text"
              placeholder="comida, hotel, gasolina…"
              value={expDraft.description ?? ""}
              onChange={(e) => setExpDraft((d) => ({ ...d, description: e.target.value }))}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-600">Consumo</span>
            <input
              type="text"
              placeholder="$ 120.00"
              value={String(expDraft.amount ?? "")}
              onChange={(e) => setExpDraft((d) => ({ ...d, amount: e.target.value }))}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-600">Propina (opcional)</span>
            <input
              type="text"
              placeholder="$ 12.00"
              value={String(expDraft.tip ?? "")}
              onChange={(e) => setExpDraft((d) => ({ ...d, tip: e.target.value }))}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={addExpense}
            className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
          >
            <PlusIcon className="h-5 w-5" /> Agregar Factura
          </button>
        </div>
        {/* Tabla (sin columna Archivo) */}
        {expenses.length > 0 && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-gray-100">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Fecha</th>
                  <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wider text-gray-500">No. Factura</th>
                  <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Descripción</th>
                  <th className="px-3 py-2 text-right text-xs font-medium uppercase tracking-wider text-gray-500">Consumo</th>
                  <th className="px-3 py-2 text-right text-xs font-medium uppercase tracking-wider text-gray-500">Propina</th>
                  <th className="px-3 py-2 text-right text-xs font-medium uppercase tracking-wider text-gray-500">Total</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-sm text-gray-700">{e.date}</td>
                    <td className="px-3 py-2 text-sm text-gray-700">{e.number || "-"}</td>
                    <td className="px-3 py-2 text-sm text-gray-700">{e.description}</td>
                    <td className="px-3 py-2 text-right text-sm text-gray-900">{formatMoney(e.amount)}</td>
                    <td className="px-3 py-2 text-right text-sm text-gray-900">{formatMoney(e.tip || 0)}</td>
                    <td className="px-3 py-2 text-right text-sm font-medium text-gray-900">
                      {formatMoney(e.amount + (e.tip || 0))}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeExpense(e.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
                      >
                        <TrashIcon className="h-4 w-4" /> Quitar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="grid gap-3 border-t border-gray-100 bg-gray-50 p-3 md:grid-cols-3">
              <div className="rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-600">
                <div className="flex items-center justify-between">
                  <span>Total consumo</span>
                  <strong className="text-gray-900">{formatMoney(totals.expenseTotal)}</strong>
                </div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-600">
                <div className="flex items-center justify-between">
                  <span>Total propinas</span>
                  <strong className="text-gray-900">{formatMoney(totals.tipTotal)}</strong>
                </div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-600">
                <div className="flex items-center justify-between">
                  <span>Gastado (total)</span>
                  <strong className="text-gray-900">{formatMoney(totals.grand)}</strong>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Controles inferiores (incluye Empleado y Puesto) */}
      <section className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="flex items-center gap-1 text-xs font-medium text-gray-600">
            <CurrencyDollarIcon className="h-4 w-4" /> Monto solicitado
          </span>
          <input
            type="text"
            placeholder="$ 16,150.00"
            value={String(requestedAmount)}
            onChange={(e) => setRequestedAmount(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="flex items-center gap-1 text-xs font-medium text-gray-600">
            <MapPinIcon className="h-4 w-4" /> Ruta
          </span>
          <input
            type="text"
            placeholder="Ej: Zamora - La Piedad"
            value={route}
            onChange={(e) => setRoute(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-gray-600">Empleado</span>
          <input
            type="text"
            placeholder="Nombre del empleado"
            value={employeeName}
            onChange={(e) => setEmployeeName(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-gray-600">Puesto</span>
          <input
            type="text"
            placeholder="Ej: Operador, Supervisor…"
            value={employeeRole}
            onChange={(e) => setEmployeeRole(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </label>
      </section>

      {/* Acciones */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={exportToExcel}
          aria-label="Exportar a Excel"
          className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-900 shadow-sm transition hover:-translate-y-px hover:bg-slate-50 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <ArrowDownTrayIcon className="h-5 w-5" />
          <span>Exportar a Excel (XLSX)</span>
        </button>

        <button
          type="button"
          onClick={onlyPDF}
          aria-label="Imprimir o guardar como PDF"
          className="inline-flex items-center gap-2 rounded-full bg-[#0b4aa8] px-4 py-2 text-sm text-white shadow-sm transition hover:-translate-y-px hover:bg-[#0a3f90] hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <PrinterIcon className="h-5 w-5" />
          <span>Imprimir / Guardar PDF</span>
        </button>
      </div>
    </form>
  );
}
