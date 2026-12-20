import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { ADMIN_NAVIGATION, SHELTER_NAVIGATION } from '@/components/layout/navigation'
import { TooltipProvider } from '@/components/ui/tooltip'
import { allocationModule } from '@/features/allocation/module'
import { analyticsModule } from '@/features/analytics/module'
import { incomingDeliveries, weatherAlerts } from '@/features/shelters/plannedModules'
import { weatherModule } from '@/features/weather/module'
import { AuthProvider } from '@/hooks/useAuth'
import { PortalLayout } from '@/layouts/PortalLayout'
import { RequireRole } from '@/layouts/RequireRole'
import { RequireShelter } from '@/layouts/RequireShelter'
import { ModulePlaceholderPage } from '@/pages/admin/ModulePlaceholderPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { ApiError } from '@/services/apiClient'

const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))
const SignUpPage = lazy(() => import('@/pages/auth/SignUpPage'))
const ApplicationPage = lazy(() => import('@/pages/auth/ApplicationPage'))
const DashboardPage = lazy(() => import('@/pages/admin/DashboardPage'))
const StockPage = lazy(() => import('@/pages/admin/inventory/StockPage'))
const DonationsPage = lazy(() => import('@/pages/admin/inventory/DonationsPage'))
const CentresPage = lazy(() => import('@/pages/admin/inventory/CentresPage'))
const AuditPage = lazy(() => import('@/pages/admin/inventory/AuditPage'))
const SettingsPage = lazy(() => import('@/pages/admin/SettingsPage'))
const RequestDetails = lazy(() => import('@/components/shelters/RequestDetails'))

const SheltersOverviewPage = lazy(() => import('@/pages/admin/shelters/OverviewPage'))
const ApplicationsPage = lazy(() => import('@/pages/admin/shelters/ApplicationsPage'))
const ApplicationDetailsPage = lazy(() => import('@/pages/admin/shelters/ApplicationDetailsPage'))
const DirectoryPage = lazy(() => import('@/pages/admin/shelters/DirectoryPage'))
const DemandPage = lazy(() => import('@/pages/admin/shelters/DemandPage'))
const adminShelterPage = (name: Exclude<keyof typeof import('@/pages/admin/shelters/pages'), 'default'>) =>
  lazy(async () => ({ default: (await import('@/pages/admin/shelters/pages'))[name] }))
const ShelterDetailsPage = adminShelterPage('ShelterDetailsPage')
const EditShelterPage = adminShelterPage('EditShelterPage')
const AdminRequestsPage = adminShelterPage('RequestsPage')
const AdminNewRequestPage = adminShelterPage('NewRequestPage')
const AdminHistoryPage = adminShelterPage('HistoryPage')

const DispatchOverviewPage = lazy(() => import('@/pages/admin/dispatch/OverviewPage'))
const NewOrderPage = lazy(() => import('@/pages/admin/dispatch/NewOrderPage'))
const DeliveryDetailsPage = lazy(() => import('@/pages/admin/dispatch/DeliveryDetailsPage'))
const dispatchPage = (name: Exclude<keyof typeof import('@/pages/admin/dispatch/pages'), 'default'>) =>
  lazy(async () => ({ default: (await import('@/pages/admin/dispatch/pages'))[name] }))
const OrdersPage = dispatchPage('OrdersPage')
const VolunteersPage = dispatchPage('VolunteersPage')
const ReallocationPage = dispatchPage('ReallocationPage')
const DispatchHistoryPage = dispatchPage('HistoryPage')

const verificationPage = (name: Exclude<keyof typeof import('@/pages/admin/verification/pages'), 'default'>) =>
  lazy(async () => ({ default: (await import('@/pages/admin/verification/pages'))[name] }))
const VerificationOverviewPage = verificationPage('OverviewPage')
const AwaitingPage = verificationPage('AwaitingPage')
const ReceiptsPage = verificationPage('ReceiptsPage')
const ReceiptPage = verificationPage('ReceiptPage')
const DiscrepanciesPage = verificationPage('DiscrepanciesPage')
const VerificationHistoryPage = verificationPage('HistoryPage')

const VerifyPage = lazy(() => import('@/pages/shelter/VerifyPage'))
const ShelterDashboardPage = lazy(() => import('@/pages/shelter/DashboardPage'))
const ownShelterPage = (name: Exclude<keyof typeof import('@/pages/shelter/pages'), 'default'>) =>
  lazy(async () => ({ default: (await import('@/pages/shelter/pages'))[name] }))
const ProfilePage = ownShelterPage('ProfilePage')
const EditProfilePage = ownShelterPage('EditProfilePage')
const OnSiteStockPage = ownShelterPage('StockPage')
const OwnRequestsPage = ownShelterPage('RequestsPage')
const OwnNewRequestPage = ownShelterPage('NewRequestPage')
const OwnHistoryPage = ownShelterPage('HistoryPage')
const OwnReceiptsPage = ownShelterPage('ReceiptsPage')
const OwnReceiptPage = ownShelterPage('ReceiptPage')
const AccountPage = ownShelterPage('AccountPage')

/** Something that works, for the shelter portal's planned pages to point to. */
const OWN_REQUESTS = { label: 'Supply Requests', path: '/shelter/requests' }

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // A 4xx will not fix itself; only network and server failures are worth retrying.
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter>
          <AuthProvider>
            <Suspense fallback={null}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignUpPage />} />
                <Route path="/apply" element={<ApplicationPage />} />
                <Route element={<RequireRole role="ADMIN" />}>
                  <Route path="/admin" element={<PortalLayout navigation={ADMIN_NAVIGATION} />}>
                    <Route index element={<Navigate to="dashboard" replace />} />
                    <Route path="dashboard" element={<DashboardPage />} />
                    <Route path="inventory" element={<StockPage />} />
                    <Route path="inventory/donations" element={<DonationsPage />} />
                    <Route path="inventory/centres" element={<CentresPage />} />
                    <Route path="inventory/history" element={<AuditPage />} />
                    <Route path="shelters" element={<SheltersOverviewPage />} />
                    <Route path="shelters/directory" element={<DirectoryPage />} />
                    <Route path="shelters/applications" element={<ApplicationsPage />} />
                    <Route path="shelters/applications/:applicantId" element={<ApplicationDetailsPage />} />
                    <Route path="shelters/requests" element={<AdminRequestsPage />} />
                    <Route path="shelters/requests/new" element={<AdminNewRequestPage />} />
                    <Route path="shelters/requests/:requestId" element={<RequestDetails />} />
                    <Route path="shelters/demand" element={<DemandPage />} />
                    <Route path="shelters/history" element={<AdminHistoryPage />} />
                    <Route path="shelters/:shelterId" element={<ShelterDetailsPage />} />
                    <Route path="shelters/:shelterId/edit" element={<EditShelterPage />} />
                    <Route path="weather" element={<ModulePlaceholderPage module={weatherModule} />} />
                    <Route path="allocation" element={<ModulePlaceholderPage module={allocationModule} />} />
                    <Route path="dispatch" element={<DispatchOverviewPage />} />
                    <Route path="dispatch/create" element={<NewOrderPage />} />
                    <Route path="dispatch/orders" element={<OrdersPage />} />
                    <Route path="dispatch/orders/:deliveryId" element={<DeliveryDetailsPage />} />
                    <Route path="dispatch/volunteers" element={<VolunteersPage />} />
                    <Route path="dispatch/reallocation" element={<ReallocationPage />} />
                    <Route path="dispatch/history" element={<DispatchHistoryPage />} />
                    <Route path="verification" element={<VerificationOverviewPage />} />
                    <Route path="verification/deliveries" element={<AwaitingPage />} />
                    <Route path="verification/receipts" element={<ReceiptsPage />} />
                    <Route path="verification/receipts/:deliveryId" element={<ReceiptPage />} />
                    <Route path="verification/discrepancies" element={<DiscrepanciesPage />} />
                    <Route path="verification/history" element={<VerificationHistoryPage />} />
                    <Route path="analytics" element={<ModulePlaceholderPage module={analyticsModule} />} />
                    <Route path="settings" element={<SettingsPage />} />
                  </Route>
                </Route>
                <Route element={<RequireRole role="SHELTER" />}>
                  <Route path="/shelter" element={<PortalLayout navigation={SHELTER_NAVIGATION} />}>
                    <Route index element={<Navigate to="dashboard" replace />} />
                    <Route element={<RequireShelter />}>
                      <Route path="dashboard" element={<ShelterDashboardPage />} />
                      <Route path="profile" element={<ProfilePage />} />
                      <Route path="profile/edit" element={<EditProfilePage />} />
                      <Route path="stock" element={<OnSiteStockPage />} />
                      <Route path="requests" element={<OwnRequestsPage />} />
                      <Route path="requests/new" element={<OwnNewRequestPage />} />
                      <Route path="requests/:requestId" element={<RequestDetails />} />
                      <Route path="history" element={<OwnHistoryPage />} />
                      <Route path="verify/:step?" element={<VerifyPage />} />
                      <Route path="delivery-receipts" element={<OwnReceiptsPage />} />
                      <Route path="delivery-receipts/:deliveryId" element={<OwnReceiptPage />} />
                    </Route>
                    <Route path="weather" element={<ModulePlaceholderPage module={weatherAlerts} available={OWN_REQUESTS} />} />
                    <Route path="incoming-deliveries" element={<ModulePlaceholderPage module={incomingDeliveries} available={OWN_REQUESTS} />} />
                    <Route path="account" element={<AccountPage />} />
                  </Route>
                </Route>
                <Route path="/" element={<RequireRole />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </AuthProvider>
        </BrowserRouter>
        <Toaster position="bottom-right" richColors closeButton />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
