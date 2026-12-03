import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
    Car,
    CarFront,
    PawPrint,
    LayoutDashboard,
    Users,
    Building2,
    Megaphone,
    CalendarDays,
    Vote,
    TreePalm,
    Wrench,
    CalendarCheck,
    MessageSquare,
    ChartColumn,
    Receipt,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import Monogram from '../luxury/Monogram';
import { getInitials, roleLabel } from '../luxury/formatters';
import { hasPanelAccess } from '../../lib/access';

// Gestão operacional: só ADMIN e FUNCIONARIO (a síndica não administra vagas, veículos e pets).
const STAFF_ONLY = new Set(['/vagas', '/veiculos', '/pets']);

const navItems = [
    { to: '/relatorios', label: 'Relatórios', icon: ChartColumn },
    { to: '/dashboard', label: 'Painel', icon: LayoutDashboard },
    { to: '/usuarios', label: 'Residentes', icon: Users },
    { to: '/vagas', label: 'Vagas', icon: Car },
    { to: '/veiculos', label: 'Veículos', icon: CarFront },
    { to: '/pets', label: 'Pets', icon: PawPrint },
    { to: '/unidades', label: 'Unidades', icon: Building2 },
    { to: '/comunicados', label: 'Comunicados', icon: Megaphone },
    { to: '/eventos', label: 'Programação', icon: CalendarDays },
    { to: '/votacoes', label: 'Votações', icon: Vote },
    { to: '/areas-comuns', label: 'Áreas comuns', icon: TreePalm },
    { to: '/fornecedores', label: 'Fornecedores', icon: Wrench },
    { to: '/reservas', label: 'Reservas', icon: CalendarCheck },
    { to: '/ocorrencias', label: 'Ocorrências', icon: MessageSquare },
    { to: '/cobrancas', label: 'Cobranças', icon: Receipt },
];



export default function Sidebar() {
    const [collapsed, setCollapsed] = useState(true);
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    // `logout` é async agora: só a API consegue apagar o cookie httpOnly.
    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    const width = collapsed ? 76 : 240;

    return (
        <aside
            style={{
                position: 'fixed',
                left: 0,
                top: 0,
                width,
                height: '100vh',
                background: 'var(--color-obsidian)',
                borderRight: '1px solid var(--color-line)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                zIndex: 30,
                transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
            }}
        >
            {/* Brand */}
            <div
                style={{
                    padding: collapsed ? '28px 0 24px' : '28px 24px 24px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12,
                }}
            >
                <Monogram size={collapsed ? 32 : 36} />
                {!collapsed && (
                    <div>
                        <div
                            className="serif"
                            style={{
                                fontSize: 20,
                                fontWeight: 500,
                                letterSpacing: '0.04em',
                                color: 'var(--color-bone)',
                                lineHeight: 1,
                            }}
                        >
                            Domus
                        </div>
                        <div
                            className="tracking-luxe"
                            style={{ fontSize: 8, color: 'var(--color-metal-2)', marginTop: 4 }}
                        >
                            Residence
                        </div>
                    </div>
                )}
            </div>

            <div className="gold-rule" style={{ margin: collapsed ? '0 18px' : '0 24px' }} />

            {/* Primary nav */}
            <nav
                style={{
                    flex: 1,
                    overflow: 'auto',
                    padding: collapsed ? '20px 0' : '24px 0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                }}
            >
                {navItems.filter(item => !STAFF_ONLY.has(item.to) || user?.role === 'ADMIN' || user?.role === 'FUNCIONARIO').map((item) => {
                    if (item.to === '/relatorios' && !hasPanelAccess(user)) return null;
                    if (['/usuarios', '/unidades'].includes(item.to) && user?.role !== 'ADMIN' && user?.role !== 'FUNCIONARIO') return null;
                    const Icon = item.icon;
                    return (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            title={collapsed ? item.label : undefined}
                            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                            style={{
                                padding: collapsed ? '14px 0' : '12px 24px',
                                justifyContent: collapsed ? 'center' : 'flex-start',
                            }}
                        >
                            <Icon size={18} strokeWidth={1.4} />
                            {!collapsed && <span>{item.label}</span>}
                        </NavLink>
                    );
                })}

            </nav>

            {/* Footer — avatar + collapse toggle */}
            <div
                style={{
                    borderTop: '1px solid var(--color-line)',
                    padding: collapsed ? '16px 0' : '16px 20px',
                    display: 'flex',
                    flexDirection: collapsed ? 'column' : 'row',
                    alignItems: 'center',
                    gap: 12,
                }}
            >
                <button
                    onClick={handleLogout}
                    title={user?.name ? `${user.name} · sair` : 'Sair'}
                    style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                    }}
                >
                    <div className="avatar" style={{ width: 36, height: 36, fontSize: 13 }}>
                        {getInitials(user?.name)}
                    </div>
                </button>
                {!collapsed && (
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                            style={{
                                fontSize: 12,
                                color: 'var(--color-bone)',
                                fontWeight: 500,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {user?.name?.split(' ').slice(0, 2).join(' ') || 'Administração'}
                        </div>
                        <div
                            className="tracking-luxe"
                            style={{ fontSize: 8, color: 'var(--color-metal-2)', marginTop: 2 }}
                        >
                            {roleLabel(user)}
                        </div>
                    </div>
                )}
                <button
                    onClick={() => setCollapsed(!collapsed)}
                    title={collapsed ? 'Expandir' : 'Recolher'}
                    style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--color-bone-muted)',
                        cursor: 'pointer',
                        padding: 6,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
                </button>
            </div>
        </aside>
    );
}
