import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, CalendarDays, ArrowRight, MapPin } from 'lucide-react';
import Header from '../components/layout/Header';
import PageBody from '../components/luxury/PageBody';
import SectionHeader from '../components/luxury/SectionHeader';
import Tag from '../components/luxury/Tag';
import { useAuth } from '../hooks/useAuth';
import { userService } from '../services/userService';
import { noticeService } from '../services/noticeService';
import { reportService } from '../services/reportService';
import { eventService } from '../services/eventService';
import type { Notice } from '../types/notice';
import type { Event as EventItem } from '../types/event';
import type { User } from '../types/user';
import { timeAgo } from '../components/luxury/formatters';

interface DashboardStats {
    totalUsers: number;
    activeUsers: number;
    adminUsers: number;
    residents: number;
    employees: number;
}

// Cada consulta termina de forma independente. Só uma resposta válida indica zero.
type Result<T> = T | null | undefined; // null: falha, undefined: carregando

function useDashboardData<T>(load: (() => Promise<T>) | null): Result<T> {
    const [data, setData] = useState<Result<T>>();
    useEffect(() => {
        if (!load) return;
        let current = true;
        load().then(
            value => { if (current) setData(value); },
            () => { if (current) setData(null); },
        );
        return () => { current = false; };
    }, [load]);
    return data;
}

async function loadStats(): Promise<DashboardStats> {
    const users = await userService.getAll();
    return {
        totalUsers: users.length,
        activeUsers: users.filter(u => u.status === 'ACTIVE').length,
        adminUsers: users.filter(u => u.role === 'ADMIN').length,
        residents: users.filter(u => u.role === 'MORADOR').length,
        employees: users.filter(u => u.role === 'FUNCIONARIO').length,
    };
}

async function loadOccupancy() {
    const { total, occupancyRate } = (await reportService.occupancy()).total;
    return {
        units: Number.isSafeInteger(total) && total >= 0 ? total : null,
        rate: Number.isFinite(occupancyRate) && occupancyRate >= 0 && occupancyRate <= 100 ? occupancyRate : null,
    };
}

async function loadNotices() {
    const published = (await noticeService.getAll()).filter(n => n.status === 'PUBLISHED');
    return {
        count: published.length,
        recent: published.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 3),
    };
}

async function loadEvents() {
    const events = await eventService.getAll();
    const now = Date.now();
    const upcoming = events.filter(e => e.status === 'PUBLISHED' && Date.parse(e.eventDate) > now);
    return {
        count: upcoming.length,
        next: upcoming.sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate)).slice(0, 3),
    };
}

function countText(value: Result<number>, singular: string, plural: string) {
    if (value === undefined) return `Carregando ${plural}.`;
    if (value === null) return `Não foi possível carregar ${plural}.`;
    return `${value} ${value === 1 ? singular : plural}.`;
}

export default function Dashboard() {
    const { user } = useAuth();
    if (!user) return null;
    const staff = user.role === 'ADMIN' || user.role === 'FUNCIONARIO';
    const syndic = user.role === 'MORADOR' && user.isSyndic === true;
    if (!staff && !syndic) return null;

    return (
        <DashboardContent
            key={`${user.id}:${user.role}:${user.isSyndic}`}
            user={user}
            staff={staff}
            canPublish={user.role === 'ADMIN' || syndic}
        />
    );
}

function DashboardContent({ user, staff, canPublish }: { user: User; staff: boolean; canPublish: boolean }) {
    const stats = useDashboardData(staff ? loadStats : null);
    const report = useDashboardData(staff ? loadOccupancy : null);
    const notices = useDashboardData(loadNotices);
    const events = useDashboardData(loadEvents);
    const residents = stats && stats.residents;
    const units = report && report.units;
    const occupancy = report && report.rate;
    const recentNotices = notices && notices.recent;
    const upcomingEvents = events && events.next;
    const firstName = user.name?.trim().split(' ')[0];
    const greeting = useMemo(() => {
        const h = new Date().getHours();
        if (h < 12) return 'Bom dia';
        if (h < 19) return 'Boa tarde';
        return 'Boa noite';
    }, []);

    return (
        <div className="dashboard">
            <style>{dashboardStyles}</style>
            <Header title="Painel" eyebrow={`Visão geral · ${new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`} />

            <PageBody>
                {/* ============ HERO ============ */}
                <section
                    className="fade-up"
                    style={{
                        position: 'relative',
                        overflow: 'hidden',
                        borderRadius: 6,
                        border: '1px solid var(--metal-line)',
                        background:
                            'linear-gradient(135deg, var(--color-ink-1) 0%, var(--color-ink-2) 60%, color-mix(in srgb, var(--color-purple) 18%, transparent) 130%)',
                        padding: 'clamp(16px, 4vw, 56px)',
                        marginBottom: 56,
                    }}
                >
                    <div className="aurora" />

                    {/* Watermark D — brand-mark mantém Cormorant mesmo no app-shell */}
                    <div
                        aria-hidden
                        className="serif brand-mark"
                        style={{
                            position: 'absolute',
                            right: -40,
                            top: -120,
                            fontSize: 460,
                            lineHeight: 1,
                            color: 'transparent',
                            WebkitTextStroke: '1px var(--watermark-stroke)',
                            pointerEvents: 'none',
                            userSelect: 'none',
                        }}
                    >
                        D
                    </div>

                    <div
                        style={{
                            position: 'relative',
                            display: 'grid',
                            gridTemplateColumns: staff ? 'var(--hero-columns)' : 'minmax(0, 1fr)',
                            gap: 'clamp(24px, 4vw, 64px)',
                            alignItems: 'end',
                        }}
                    >
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
                                <div className="gold-rule short" style={{ width: 60 }} />
                                <div className="tracking-luxe" style={{ fontSize: 10, color: 'var(--dashboard-accent)' }}>
                                    {new Date().toLocaleDateString('pt-BR', {
                                        weekday: 'long',
                                        day: '2-digit',
                                        month: 'long',
                                        year: 'numeric',
                                    })}
                                </div>
                            </div>

                            <h2
                                className="serif"
                                style={{
                                    fontSize: 'clamp(32px, 5vw, 64px)',
                                    fontWeight: 400,
                                    lineHeight: 1,
                                    letterSpacing: '-0.02em',
                                    color: 'var(--color-bone)',
                                    marginBottom: 12,
                                }}
                            >
                                {greeting}{firstName && `, ${firstName}`}.
                            </h2>
                            <p style={{ fontSize: 15, color: 'var(--color-bone-dim)', lineHeight: 1.7, maxWidth: 540 }}>
                                {staff && <>{countText(residents, 'residente cadastrado', 'residentes cadastrados')}{' '}
                                    {countText(units, 'unidade', 'unidades')}{' '}</>}
                                {countText(events && events.count, 'evento próximo', 'eventos próximos')}{' '}
                                {countText(notices && notices.count, 'comunicado publicado', 'comunicados publicados')}
                            </p>

                            <div style={{ display: 'flex', gap: 16, marginTop: 36, flexWrap: 'wrap' }}>
                                <Link to="/comunicados" className="btn-gold" style={{ textDecoration: 'none' }}>
                                    <Megaphone size={13} />
                                    {canPublish ? 'Publicar comunicado' : 'Ver comunicados'}
                                </Link>
                                <Link to="/eventos" className="btn-ghost" style={{ textDecoration: 'none' }}>
                                    <CalendarDays size={13} />
                                    Programação
                                </Link>
                            </div>
                        </div>

                        {staff && <OccupancyCard occupancy={occupancy} stats={stats} units={units} />}
                    </div>
                </section>

                <SectionHeader eyebrow="Indicadores" title="Visão geral" />

                <section style={{
                    display: 'grid',
                    gridTemplateColumns: staff ? 'var(--stats-columns)' : 'var(--pair-columns)',
                    gap: 20,
                    marginBottom: 64,
                }}>
                    {staff ? (
                        <>
                            <StatCard eyebrow="Residentes" value={residents} footnote="Cadastros ativos e inativos" />
                            <StatCard eyebrow="Unidades" value={units} footnote="No empreendimento" />
                            <StatCard
                                eyebrow="Ocupação"
                                value={occupancy == null ? occupancy : `${occupancy.toLocaleString('pt-BR')}%`}
                                footnote="Unidades com morador ativo"
                            />
                        </>
                    ) : (
                        <StatCard eyebrow="Eventos" value={events && events.count} footnote="Próximos eventos publicados" />
                    )}
                    <StatCard eyebrow="Comunicados" value={notices && notices.count} footnote="Comunicados publicados" />
                </section>

                {/* ============ BULLETIN + EVENTS ============ */}
                <section
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'var(--list-columns)',
                        gap: 24,
                        marginBottom: 64,
                    }}
                >
                    <div className="luxe-card dashboard-list">
                        <SectionHeader
                            inset
                            eyebrow="Boletim"
                            title="Comunicados recentes"
                            action={
                                <Link
                                    to="/comunicados"
                                    aria-label="Ver todos os comunicados"
                                    className="btn-ghost"
                                    style={{ padding: '6px 14px', fontSize: 10, textDecoration: 'none' }}
                                >
                                    Ver todos <ArrowRight size={12} />
                                </Link>
                            }
                        />

                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                            {recentNotices === undefined ? (
                                Array.from({ length: 3 }).map((_, i) => <NoticeSkeleton key={i} />)
                            ) : recentNotices === null ? (
                                <EmptyState
                                    icon={<Megaphone size={28} strokeWidth={1.2} />}
                                    text="Não foi possível carregar os comunicados."
                                />
                            ) : recentNotices.length === 0 ? (
                                <EmptyState
                                    icon={<Megaphone size={28} strokeWidth={1.2} />}
                                    text="Nenhum comunicado publicado."
                                />
                            ) : (
                                recentNotices.map((n, i) => (
                                    <NoticeRow key={n.id} notice={n} last={i === recentNotices.length - 1} />
                                ))
                            )}
                        </div>
                    </div>

                    <div className="luxe-card dashboard-list">
                        <SectionHeader
                            inset
                            eyebrow="Programação"
                            title="Próximos eventos"
                            action={
                                <Link
                                    to="/eventos"
                                    aria-label="Ver todos os eventos"
                                    className="btn-ghost"
                                    style={{ padding: '6px 14px', fontSize: 10, textDecoration: 'none' }}
                                >
                                    Ver todos <ArrowRight size={12} />
                                </Link>
                            }
                        />

                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                            {upcomingEvents === undefined ? (
                                Array.from({ length: 3 }).map((_, i) => <EventSkeleton key={i} />)
                            ) : upcomingEvents === null ? (
                                <EmptyState
                                    icon={<CalendarDays size={28} strokeWidth={1.2} />}
                                    text="Não foi possível carregar os eventos."
                                />
                            ) : upcomingEvents.length === 0 ? (
                                <EmptyState
                                    icon={<CalendarDays size={28} strokeWidth={1.2} />}
                                    text="Nenhum evento próximo."
                                />
                            ) : (
                                upcomingEvents.map((e, i) => (
                                    <EventTile key={e.id} event={e} last={i === upcomingEvents.length - 1} />
                                ))
                            )}
                        </div>
                    </div>
                </section>

                {staff && (
                    <section>
                        <SectionHeader eyebrow="Demografia" title="Distribuição da comunidade" />
                        <div className="luxe-card" style={{ padding: 'clamp(16px, 3vw, 40px)' }}>
                            {stats === undefined ? (
                                <p role="status">Carregando distribuição por perfil…</p>
                            ) : stats === null ? (
                                <p role="status">Não foi possível carregar a distribuição por perfil.</p>
                            ) : stats.totalUsers === 0 ? (
                                <p>Nenhum usuário cadastrado.</p>
                            ) : (
                                <DistributionCard stats={stats} />
                            )}
                        </div>
                    </section>
                )}
            </PageBody>
        </div>
    );
}

function OccupancyCard({ occupancy, stats, units }: {
    occupancy: Result<number>;
    stats: Result<DashboardStats>;
    units: Result<number>;
}) {
    return (
        <div
            style={{
                position: 'relative',
                background: 'var(--color-ink-1)',
                border: '1px solid var(--metal-line)',
                borderRadius: 4,
                padding: 'clamp(14px, 3vw, 32px)',
            }}
        >
            <div className="tracking-luxe" style={{ fontSize: 11, color: 'var(--color-bone-dim)', marginBottom: 24 }}>
                Ocupação
            </div>
            {occupancy == null ? (
                <p role="status">{occupancy === null ? 'Ocupação indisponível.' : 'Carregando ocupação…'}</p>
            ) : (
                <>
                    <div className="serif" style={{ fontSize: 'clamp(36px, 5vw, 72px)', lineHeight: 1 }}>
                        {occupancy.toLocaleString('pt-BR')}
                        <span style={{ fontSize: 28, color: 'var(--dashboard-accent)' }}> %</span>
                    </div>
                    <div style={{ marginTop: 28, height: 2, background: 'var(--color-ink-3)' }}>
                        <div style={{
                            height: '100%',
                            width: `${occupancy}%`,
                            background: 'linear-gradient(90deg, var(--color-purple) 0%, var(--color-metal-1) 100%)',
                        }} />
                    </div>
                </>
            )}

            <div className="gold-rule" style={{ margin: '28px 0 20px' }} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                <Stat value={stats && stats.residents} label="Residentes" />
                <Stat value={units} label="Unidades" />
                <Stat value={stats && stats.employees} label="Equipe" />
                <Stat value={stats && stats.activeUsers} label="Contas ativas" />
            </div>
        </div>
    );
}

function Stat({ value, label }: { value: Result<number>; label: string }) {
    return (
        <div>
            <div className="serif" style={{ fontSize: value == null ? 14 : 28, color: 'var(--color-bone)' }}>
                {value === undefined ? 'Carregando…' : value === null ? 'Indisponível' : value}
            </div>
            <div className="tracking-luxe" style={{ fontSize: 10, color: 'var(--color-bone-dim)', marginTop: 4 }}>
                {label}
            </div>
        </div>
    );
}

function StatCard({
    eyebrow,
    value,
    footnote,
}: {
    eyebrow: string;
    value: Result<number | string>;
    footnote: string;
}) {
    return (
        <div className="luxe-card fade-up" style={{ padding: 'clamp(16px, 2vw, 28px)', position: 'relative' }}>
            <div
                className="tracking-luxe"
                style={{ fontSize: 10, color: 'var(--color-bone-dim)', marginBottom: 16 }}
            >
                {eyebrow}
            </div>
            <div
                className="serif"
                style={{
                    fontSize: 'clamp(36px, 4vw, 56px)',
                    fontWeight: 400,
                    lineHeight: 1,
                    color: 'var(--color-bone)',
                    letterSpacing: '-0.02em',
                }}
            >
                {value ?? '—'}
            </div>
            <div
                style={{
                    marginTop: 16,
                    fontSize: 12,
                    color: 'var(--color-bone-dim)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                }}
            >
                <span style={{ width: 16, height: 1, background: 'var(--metal-line-strong)' }} />
                {value === undefined ? 'Carregando…' : value === null ? 'Dado indisponível' : footnote}
            </div>
        </div>
    );
}

function NoticeRow({ notice, last }: { notice: Notice; last: boolean }) {
    const d = new Date(notice.createdAt);
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: 'var(--notice-columns)',
                gap: 'var(--row-gap)',
                padding: '20px 0',
                borderBottom: last ? 'none' : '1px solid var(--color-line)',
                alignItems: 'start',
            }}
        >
            <div style={{ textAlign: 'right' }}>
                <div
                    className="serif"
                    style={{
                        fontSize: 28,
                        color: 'var(--dashboard-accent)',
                        lineHeight: 1,
                        fontWeight: 400,
                    }}
                >
                    {d.toLocaleDateString('pt-BR', { day: '2-digit' })}
                </div>
                <div
                    className="tracking-luxe"
                    style={{ fontSize: 10, color: 'var(--color-bone-dim)', marginTop: 4 }}
                >
                    {d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
                </div>
            </div>

            <div style={{ minWidth: 0 }}>
                <h4
                    className="serif"
                    style={{
                        fontSize: 17,
                        fontWeight: 500,
                        color: 'var(--color-bone)',
                        marginBottom: 6,
                        lineHeight: 1.25,
                    }}
                >
                    {notice.title}
                </h4>
                <p
                    style={{
                        fontSize: 13,
                        color: 'var(--color-bone-dim)',
                        lineHeight: 1.55,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                    }}
                >
                    {notice.content}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10, alignItems: 'center' }}>
                    <span
                        className="tracking-luxe"
                        style={{ fontSize: 10, color: 'var(--color-bone-dim)' }}
                    >
                        {notice.author?.name?.split(' ').slice(0, 2).join(' ') || '—'}
                    </span>
                    <span
                        style={{
                            width: 3,
                            height: 3,
                            borderRadius: '50%',
                            background: 'var(--color-bone-dim)',
                        }}
                    />
                    <span
                        className="tracking-luxe"
                        style={{ fontSize: 10, color: 'var(--color-bone-dim)' }}
                    >
                        {timeAgo(notice.createdAt)}
                    </span>
                </div>
            </div>

            <div className="dashboard-target">
                <Tag tone={notice.targetType === 'ALL' ? 'gold' : 'purple'}>
                    {notice.targetType === 'ALL' ? 'Geral' : 'Direcionado'}
                </Tag>
            </div>
        </div>
    );
}

function EventTile({ event, last }: { event: EventItem; last: boolean }) {
    const d = new Date(event.eventDate);
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: 'var(--event-columns)',
                gap: 'var(--row-gap)',
                padding: '20px 0',
                borderBottom: last ? 'none' : '1px solid var(--color-line)',
                alignItems: 'start',
            }}
        >
            <div
                style={{
                    border: '1px solid var(--metal-line)',
                    borderRadius: 3,
                    padding: '10px 6px',
                    textAlign: 'center',
                    background: 'color-mix(in srgb, var(--color-metal-1) 6%, transparent)',
                }}
            >
                <div className="tracking-luxe" style={{ fontSize: 10, color: 'var(--dashboard-accent)' }}>
                    {d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
                </div>
                <div
                    className="serif"
                    style={{
                        fontSize: 28,
                        color: 'var(--color-bone)',
                        lineHeight: 1.1,
                        fontWeight: 400,
                    }}
                >
                    {d.toLocaleDateString('pt-BR', { day: '2-digit' })}
                </div>
                <div className="mono" style={{ fontSize: 10, color: 'var(--color-bone-dim)', marginTop: 2 }}>
                    {d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </div>
            </div>

            <div style={{ minWidth: 0 }}>
                <h4
                    className="serif"
                    style={{
                        fontSize: 17,
                        fontWeight: 500,
                        color: 'var(--color-bone)',
                        marginBottom: 6,
                        lineHeight: 1.25,
                    }}
                >
                    {event.title}
                </h4>
                {event.location && (
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            color: 'var(--color-bone-dim)',
                            fontSize: 12,
                            marginBottom: 8,
                        }}
                    >
                        <MapPin size={12} color="var(--color-metal-1)" />
                        {event.location}
                    </div>
                )}
                <p
                    style={{
                        fontSize: 12,
                        color: 'var(--color-bone-dim)',
                        lineHeight: 1.55,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                    }}
                >
                    {event.content}
                </p>
            </div>
        </div>
    );
}

function DistributionCard({ stats }: { stats: DashboardStats }) {
    const rows = [
        { label: 'Residentes', value: stats.residents, color: 'var(--color-purple)' },
        { label: 'Equipe', value: stats.employees, color: 'var(--dashboard-accent)' },
        { label: 'Administração', value: stats.adminUsers, color: 'var(--color-purple-bright)' },
    ];
    const max = Math.max(...rows.map((r) => r.value), 1);

    return (
        <>
            <SectionHeader inset eyebrow="Perfis" title="Por categoria" />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
                {rows.map((r) => (
                    <div key={r.label}>
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'baseline',
                                marginBottom: 8,
                            }}
                        >
                            <span
                                className="tracking-luxe"
                                style={{ fontSize: 10, color: 'var(--color-bone-dim)' }}
                            >
                                {r.label}
                            </span>
                            <span
                                className="serif"
                                style={{ fontSize: 24, color: 'var(--color-bone)', fontWeight: 400 }}
                            >
                                {r.value}
                            </span>
                        </div>
                        <div
                            style={{
                                height: 1,
                                background: 'var(--color-ink-3)',
                                position: 'relative',
                                overflow: 'hidden',
                            }}
                        >
                            <div
                                style={{
                                    position: 'absolute',
                                    left: 0,
                                    top: 0,
                                    height: '100%',
                                    width: `${(r.value / max) * 100}%`,
                                    background: r.color,
                                    boxShadow: `0 0 8px ${r.color}`,
                                    transition: 'width 0.8s cubic-bezier(0.22, 1, 0.36, 1)',
                                }}
                            />
                        </div>
                    </div>
                ))}
            </div>

            <div className="gold-rule" style={{ margin: '32px 0 20px' }} />

            <div
                className="serif-it brand-mark"
                style={{ fontSize: 14, color: 'var(--color-bone-dim)', lineHeight: 1.5 }}
            >
                {countText(stats.totalUsers, 'conta cadastrada', 'contas cadastradas')}{' '}
                {countText(stats.activeUsers, 'conta ativa', 'contas ativas')}
            </div>
        </>
    );
}

function NoticeSkeleton() {
    return (
        <div
            style={{
                padding: '20px 0',
                borderBottom: '1px solid var(--color-line)',
                display: 'grid',
                gridTemplateColumns: 'var(--notice-columns)',
                gap: 'var(--row-gap)',
            }}
        >
            <div style={{ height: 36, background: 'var(--color-ink-2)' }} />
            <div>
                <div style={{ height: 16, width: '70%', background: 'var(--color-ink-2)', marginBottom: 8 }} />
                <div style={{ height: 12, width: '100%', background: 'var(--color-ink-2)' }} />
            </div>
            <div className="dashboard-target" style={{ width: 60, height: 18, background: 'var(--color-ink-2)' }} />
        </div>
    );
}

function EventSkeleton() {
    return (
        <div
            style={{
                padding: '20px 0',
                borderBottom: '1px solid var(--color-line)',
                display: 'grid',
                gridTemplateColumns: 'var(--event-columns)',
                gap: 20,
            }}
        >
            <div style={{ height: 70, background: 'var(--color-ink-2)' }} />
            <div>
                <div style={{ height: 16, width: '60%', background: 'var(--color-ink-2)', marginBottom: 8 }} />
                <div style={{ height: 12, width: '40%', background: 'var(--color-ink-2)' }} />
            </div>
        </div>
    );
}

function EmptyState({ icon, text }: { icon: React.ReactNode; text: string }) {
    return (
        <div
            role="status"
            style={{
                padding: '40px 0',
                textAlign: 'center',
                color: 'var(--color-bone-dim)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
            }}
        >
            <span style={{ opacity: 0.4 }}>{icon}</span>
            <span className="serif-it" style={{ fontSize: 14 }}>
                {text}
            </span>
        </div>
    );
}

const dashboardStyles = `
.dashboard {
    --hero-columns: minmax(0, 1.4fr) minmax(0, 1fr);
    --pair-columns: repeat(2, minmax(0, 1fr));
    --stats-columns: repeat(4, minmax(0, 1fr));
    --list-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    --notice-columns: 64px minmax(0, 1fr) auto;
    --event-columns: 76px minmax(0, 1fr);
    --row-gap: 20px;
    --dashboard-accent: color-mix(in srgb, var(--color-metal-1) 50%, var(--color-bone));
    overflow-wrap: anywhere;
}
.dashboard .dashboard-list { padding: clamp(16px, 3vw, 40px); }
.dashboard .dashboard-list > div:first-child { flex-wrap: wrap; }
.dashboard .dashboard-target .tag { color: var(--color-bone) !important; }
.dashboard .tracking-luxe { --color-metal-1: var(--dashboard-accent); }
.dashboard a { white-space: normal; min-height: 44px; }
.dashboard a:focus-visible { outline: 2px solid var(--color-bone); outline-offset: 3px; }
.dashboard .btn-gold { color: #181020; }
.dashboard .btn-ghost:hover { color: var(--color-bone); }

@media (max-width: 1080px) {
    .dashboard {
        --hero-columns: minmax(0, 1fr);
        --list-columns: minmax(0, 1fr);
        --stats-columns: var(--pair-columns);
    }
}
@media (max-width: 800px) {
    .dashboard > header { padding-inline: 16px !important; }
    .dashboard > header > div:last-child > div:nth-child(-n+2) { display: none; }
    .dashboard > header + div { padding: 24px 16px 48px !important; }
    .dashboard { --notice-columns: 36px minmax(0, 1fr); --event-columns: 62px minmax(0, 1fr); --row-gap: 12px; }
    .dashboard .dashboard-target { grid-column: 2; }
}
@media (max-width: 600px) {
    .dashboard { --pair-columns: minmax(0, 1fr); }
    .dashboard > header { padding-inline: 8px !important; }
    .dashboard > header > div:last-child { gap: 4px !important; }
    .dashboard > header > div:last-child > div:last-child > button > div:nth-child(2),
    .dashboard > header > div:last-child > div:last-child > button > svg,
    .dashboard > header > div:first-child .tracking-luxe,
    .dashboard > header .deco-mark { display: none; }
    .dashboard > header h1 { font-size: 20px !important; }
    .dashboard a { padding-inline: 10px; letter-spacing: .08em; }
    .dashboard .dashboard-list h3 { font-size: 20px !important; }
    .dashboard h3 { font-size: 24px !important; }
}
`;
