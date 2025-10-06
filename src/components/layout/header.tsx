import { CurrencyDollarIcon } from '@heroicons/react/24/outline';

export default function Header() {
  return (
    <header className="bg-card/80 backdrop-blur-sm border-b sticky top-0 z-10 no-print">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
                <CurrencyDollarIcon className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-semibold text-gray-900">
              Gastos Ruta
            </h1>
          </div>
        </div>
      </div>
    </header>
  );
}
