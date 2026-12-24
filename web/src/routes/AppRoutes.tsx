import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import Login from '../pages/Login';
import ForgotPassword from '../pages/ForgotPassword';
import ResetPassword from '../pages/ResetPassword';
import ProtectedLayout from '../components/layout/ProtectedLayout';
import UsersList from '../pages/Users/UsersList';
import NoticesList from '../pages/Notices/NoticesList';
import Dashboard from '../pages/Dashboard';
import ParkingSpotsList from '../pages/ParkingSpots/ParkingSpotsList';
import VehiclesList from '../pages/Vehicles/VehiclesList';
import PetsList from '../pages/Pets/PetsList';
import UnitsList from '../pages/Units/UnitsList';
import EventsList from '../pages/Events/EventsList';
import VotingsList from '../pages/Votings/VotingsList';
import CommonAreasList from '../pages/CommonAreas/CommonAreasList';
import SuppliersList from '../pages/Suppliers/SuppliersList';
import ReservationsList from '../pages/Reservations/ReservationsList';
import IncidentsList from '../pages/Incidents/IncidentsList';
import InvoicesList from '../pages/Invoices/InvoicesList';
const Reports = lazy(() => import('../pages/Reports'));

export default function AppRoutes() {
    const { isAuthenticated, isLoading } = useAuth();

    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-bg-primary">
                <div className="w-8 h-8 border-2 border-accent-primary border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <Routes>
            <Route
                path="/login"
                element={
                    isAuthenticated ? <Navigate to="/dashboard" replace /> : <Login />
                }
            />
            {/* Públicas de propósito, independente de sessão ativa: um link de
                e-mail de redefinição precisa funcionar mesmo com o navegador
                já logado em outra conta. */}
            <Route path="/esqueci-senha" element={<ForgotPassword />} />
            <Route path="/redefinir-senha" element={<ResetPassword />} />

            <Route element={<ProtectedLayout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/usuarios" element={<UsersList />} />
                <Route path="/unidades" element={<UnitsList />} />
                <Route path="/vagas" element={<ParkingSpotsList />} />
                <Route path="/veiculos" element={<VehiclesList />} />
                <Route path="/pets" element={<PetsList />} />
                <Route path="/comunicados" element={<NoticesList />} />
                <Route path="/eventos" element={<EventsList />} />
                <Route path="/votacoes" element={<VotingsList />} />
                <Route path="/areas-comuns" element={<CommonAreasList />} />
                <Route path="/fornecedores" element={<SuppliersList />} />
                <Route path="/reservas" element={<ReservationsList />} />
                <Route path="/ocorrencias" element={<IncidentsList />} />
                <Route path="/cobrancas" element={<InvoicesList />} />
                <Route path="/relatorios" element={<Suspense fallback={<p role="status">Carregando relatórios...</p>}><Reports /></Suspense>} />
            </Route>

            <Route path="*" element={<Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />} />
        </Routes>
    );
}
