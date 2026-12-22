import { createBrowserRouter } from 'react-router-dom'
import { AppLayout } from '../components/layout/AppLayout'
import { RequireAdmin, RequireProvider } from './guards'
import HomePage from '../pages/HomePage'
import FarmerDashboard from '../pages/FarmerDashboard'
import ManualRequestPage from '../pages/ManualRequestPage'
import RequestTrackingPage from '../pages/RequestTrackingPage'
import ProviderDashboard from '../pages/ProviderDashboard'
import ProviderRegistrationPage from '../pages/ProviderRegistrationPage'
import EquipmentManagementPage from '../pages/EquipmentManagementPage'
import LoginPage from '../pages/LoginPage'
import NotFound from '../pages/NotFound'

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/farmer', element: <FarmerDashboard /> },
      { path: '/voice-request', lazy: async () => ({ Component: (await import('../pages/VoiceRequestPage')).default }), hydrateFallbackElement: <div className="container page">Loading…</div> },
      { path: '/request', element: <ManualRequestPage /> },
      { path: '/requests/:id', element: <RequestTrackingPage /> },
      { path: '/map', lazy: async () => ({ Component: (await import('../pages/MapPage')).default }), hydrateFallbackElement: <div className="container page">Loading…</div> },
      { path: '/login', element: <LoginPage /> },
      { path: '/provider/register', element: <ProviderRegistrationPage /> },
      { path: '/provider', element: <RequireProvider><ProviderDashboard /></RequireProvider> },
      { path: '/provider/equipment', element: <RequireProvider needApproved><EquipmentManagementPage /></RequireProvider> },
      { path: '/admin', lazy: async () => { const A = (await import('../pages/AdminDashboard')).default; return { Component: () => <RequireAdmin><A /></RequireAdmin> } } },
      { path: '*', element: <NotFound /> },
    ],
  },
])
