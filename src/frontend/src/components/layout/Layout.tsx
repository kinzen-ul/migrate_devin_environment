import { Outlet, NavLink } from 'react-router-dom';

const tabs = [
  { path: '/playbooks', label: 'Playbooks' },
  { path: '/knowledge', label: 'Knowledge' },
  { path: '/sessions', label: 'Session履歴' },
];

export function Layout() {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="px-6 py-0 flex items-center gap-8">
          <h1 className="text-base font-bold text-blue-700 py-3 whitespace-nowrap">Devin 移行ツール</h1>
          <nav className="flex gap-1">
            {tabs.map((tab) => (
              <NavLink
                key={tab.path}
                to={tab.path}
                className={({ isActive }) =>
                  `text-sm font-medium px-5 py-3 border-b-2 transition-colors ${
                    isActive
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
                  }`
                }
              >
                {tab.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1 flex flex-col">
        <Outlet />
      </main>
    </div>
  );
}
