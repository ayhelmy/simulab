'use client';

/**
 * Platform Viewer dashboard — read-only platform monitoring.
 * Reading order: summary · health signals · platform metrics (institutions,
 * users, simulations & catalogs, usage) · simulation usage (trend + top
 * simulations) · institutions table · users by role / catalog coverage ·
 * recent activity + audit volume. Every link opens a read-only page.
 * Data: GET /dashboard/viewer.
 */

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useRoleRouteGuard } from '@/hooks/useRoleRouteGuard';
import { getViewerDashboard, type ViewerDashboard } from '@/lib/dashboard';
import type { InstitutionOverviewRow, RecentActivityItem } from '@/types';
import DashboardSkeleton from '@/components/dashboard/DashboardSkeleton';
import { Row, Col, Table, Button } from 'antd';
import {
  BankOutlined, TeamOutlined, ExperimentOutlined, AppstoreAddOutlined, AuditOutlined,
  LineChartOutlined, WarningOutlined, CheckCircleFilled, ArrowRightOutlined,
  StopOutlined, FolderOpenOutlined, TableOutlined, BarChartOutlined,
} from '@ant-design/icons';
import { Chip, type ChipTone } from '@/components/student/studentUi';
import {
  ADMIN_PAGE_CLASS, adminStyles as a, AdminCard, MetricGroup, StatusChip,
  StateBlock, LoadErrorCard, formatWhen,
} from '@/components/admin/adminUi';

const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString());
const pct = (n: number | null | undefined) => (n == null ? '—' : `${n.toLocaleString()}%`);

const ACTIVITY_TYPE: Record<RecentActivityItem['type'], string> = {
  audit: 'Platform change',
  quiz_attempt: 'Quiz attempt',
  simulation_session: 'Simulation session',
  grade_posted: 'Grade posted',
};
const ACTIVITY_LIMIT = 6;

/** "user.create" → "User create" */
const actionLabel = (action: string) => {
  const s = action.replace(/[._]/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

// ── Sessions per day: single-series bar chart ────────────────────────────────
// One series → one hue (validated reference slot 1), no legend. Thin bars with a
// 2px surface gap, 4px rounded tops anchored to the baseline, recessive grid,
// per-bar hover tooltip with a full-height hit target, and a table view.

const CHART_H = 160;
const AXIS_W = 32;
const AXIS_H = 22;

function niceMax(v: number): number {
  if (v <= 4) return 4;
  const mag = 10 ** Math.floor(Math.log10(v));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * mag * 4 >= v) ?? 10;
  return step * mag * 4;
}

function SessionsChart({ daily }: { daily: { day: string; sessions: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const max = niceMax(Math.max(0, ...daily.map((d) => d.sessions)));
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
  const n = daily.length || 1;
  const total = daily.reduce((s, d) => s + d.sessions, 0);

  if (showTable) {
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
          <Button size="small" icon={<BarChartOutlined />} onClick={() => setShowTable(false)}>Show chart</Button>
        </div>
        <div className={a.compactTable}>
          <Table
            size="small" rowKey="day" pagination={{ pageSize: 10, showSizeChanger: false }}
            dataSource={[...daily].reverse()}
            columns={[
              { title: 'Day', dataIndex: 'day', key: 'day', render: (v: string) => dayLabel(v) },
              { title: 'Sessions', dataIndex: 'sessions', key: 's', align: 'right' as const, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
            ]}
          />
        </div>
      </div>
    );
  }

  const hovered = hover != null ? daily[hover] : null;

  return (
    <div style={{ '--series-1': '#257de0', '--grid': '#ECEEF1', '--text-secondary': '#6B7280' } as React.CSSProperties}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
        <span className={a.cellSub}>{fmt(total)} sessions in the last {daily.length} days</span>
        <Button size="small" icon={<TableOutlined />} onClick={() => setShowTable(true)}>Table view</Button>
      </div>
      <div style={{ position: 'relative' }}>
        <svg
          role="img"
          aria-label={`Simulation sessions per day, last ${daily.length} days. Total ${total}.`}
          viewBox={`0 0 600 ${CHART_H + AXIS_H}`}
          style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
          onMouseLeave={() => setHover(null)}
        >
          {/* Recessive grid + y labels */}
          {ticks.map((t) => {
            const y = CHART_H - (t / max) * CHART_H;
            return (
              <g key={t}>
                <line x1={AXIS_W} x2={600} y1={y} y2={y} stroke="var(--grid)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                <text x={AXIS_W - 6} y={y + 4} textAnchor="end" fontSize={11} fill="var(--text-secondary)">{Number.isInteger(t) ? t : t.toFixed(1)}</text>
              </g>
            );
          })}
          {daily.map((d, i) => {
            const slot = (600 - AXIS_W) / n;
            const x = AXIS_W + i * slot;
            const w = Math.max(1, slot - 2); // 2px surface gap between bars
            const h = d.sessions > 0 ? Math.max(2, (d.sessions / max) * CHART_H) : 0;
            const r = Math.min(4, w / 2, h);
            const y = CHART_H - h;
            // Rounded top only, square at the baseline.
            const path = h > 0
              ? `M${x},${CHART_H} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${CHART_H} Z`
              : '';
            return (
              <g key={d.day}>
                {path && <path d={path} fill="var(--series-1)" opacity={hover == null || hover === i ? 1 : 0.45} />}
                {/* Full-height hit target, wider than the bar */}
                <rect
                  x={x} y={0} width={slot} height={CHART_H} fill="transparent"
                  onMouseEnter={() => setHover(i)}
                  aria-label={`${dayLabel(d.day)}: ${d.sessions} sessions`}
                />
              </g>
            );
          })}
          {/* Baseline */}
          <line x1={AXIS_W} x2={600} y1={CHART_H} y2={CHART_H} stroke="#D1D5DB" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          {/* Selective x labels: first, middle, last */}
          {[0, Math.floor((n - 1) / 2), n - 1].filter((v, i, arr) => arr.indexOf(v) === i && daily[v]).map((i) => {
            const slot = (600 - AXIS_W) / n;
            return (
              <text key={i} x={AXIS_W + i * slot + slot / 2} y={CHART_H + 16} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
                {dayLabel(daily[i].day)}
              </text>
            );
          })}
        </svg>
        {hovered && hover != null && (
          <div
            role="status"
            style={{
              position: 'absolute', top: 0,
              left: `calc(${((AXIS_W + (hover + 0.5) * ((600 - AXIS_W) / n)) / 600) * 100}% )`,
              transform: `translateX(${hover > n / 2 ? '-105%' : '5%'})`,
              background: '#111827', color: '#F9FAFB', borderRadius: 6, padding: '6px 10px',
              fontSize: 12, lineHeight: 1.4, pointerEvents: 'none', whiteSpace: 'nowrap',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            }}
          >
            <div style={{ opacity: 0.8 }}>{dayLabel(hovered.day)}</div>
            <div><strong>{fmt(hovered.sessions)}</strong> session{hovered.sessions === 1 ? '' : 's'}</div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

interface AlertItem {
  key: string; icon: React.ReactNode; title: string; text: string;
  count: number; unit: string; tone: Extract<ChipTone, 'error' | 'warning' | 'info'>;
  href: string; clearLabel: string;
}

export default function ViewerDashboardPage() {
  const allowed = useRoleRouteGuard('platform_viewer', 'super_admin');
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<ViewerDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getViewerDashboard()
      .then(setData)
      .catch(() => setError('Failed to load the platform overview.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { if (allowed) load(); }, [allowed, load]);

  if (!allowed) return null;
  if (loading && !data) return <DashboardSkeleton />;
  if (error) {
    return (
      <div className={ADMIN_PAGE_CLASS}>
        <LoadErrorCard
          title="Could not load the platform overview"
          text="Platform statistics could not be loaded. Check the connection or try again."
          onRetry={load}
        />
      </div>
    );
  }
  if (!data || !user) return null;

  const { kpis, sections } = data;
  const { usage, users, simulations: sims, catalogs: cats, catalogAssignment: coverage, audit } = sections;

  // Monitoring signals: informational only — the viewer cannot act on them.
  const signalCandidates: AlertItem[] = [
    {
      key: 'webgl', icon: <ExperimentOutlined />, title: 'Failed WebGL builds',
      text: 'Simulations that cannot launch until re-uploaded.',
      count: sims.webgl.failed, unit: 'failed', tone: 'error', href: '/simulations', clearLabel: 'WebGL builds healthy',
    },
    {
      key: 'suspended', icon: <StopOutlined />, title: 'Suspended institutions',
      text: 'Their users cannot sign in or launch simulations.',
      count: kpis.suspendedInstitutions, unit: 'suspended', tone: 'warning', href: '/institutions', clearLabel: 'No suspended institutions',
    },
    {
      key: 'nocatalog', icon: <AppstoreAddOutlined />, title: 'Institutions without catalogs',
      text: 'Their instructors have no simulations to add.',
      count: coverage.institutionsWithoutCatalogs, unit: 'without catalogs', tone: 'warning', href: '/institutions', clearLabel: 'All institutions have catalogs',
    },
    {
      key: 'uncataloged', icon: <FolderOpenOutlined />, title: 'Simulations not in a catalog',
      text: 'Not reachable by any institution yet.',
      count: sims.uncataloged, unit: 'uncataloged', tone: 'info', href: '/simulations', clearLabel: 'All simulations cataloged',
    },
    {
      key: 'pending', icon: <TeamOutlined />, title: 'Pending users',
      text: 'Accounts that have not verified their email yet.',
      count: kpis.pendingUsers, unit: 'pending', tone: 'info', href: '/users', clearLabel: 'No pending users',
    },
  ];
  const signals = signalCandidates.filter((s) => s.count > 0);
  const clear = signalCandidates.filter((s) => s.count === 0);

  const institutionColumns = [
    {
      title: 'Institution', dataIndex: 'name', key: 'name',
      render: (v: string, r: InstitutionOverviewRow) => <Link href={`/institutions/${r.id}`} className={a.cellTitle}>{v}</Link>,
    },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 104, render: (s: string) => <StatusChip status={s} /> },
    { title: 'Users', dataIndex: 'usersCount', key: 'users', align: 'right' as const, width: 72, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
    { title: 'Active 30d', dataIndex: 'activeUsersMonth', key: 'active', align: 'right' as const, width: 92, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
    { title: 'Departments', dataIndex: 'departmentsCount', key: 'depts', align: 'right' as const, width: 104, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
    { title: 'Courses', dataIndex: 'coursesCount', key: 'courses', align: 'right' as const, width: 76, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
    {
      title: 'Last activity', dataIndex: 'lastActivity', key: 'last', width: 112,
      render: (v: string | null) => v
        ? <span style={{ whiteSpace: 'nowrap' }} title={new Date(v).toLocaleString()}>{formatWhen(v)}</span>
        : <span className={a.muted}>Never</span>,
    },
  ];

  const activity = data.recent_activity.slice(0, ACTIVITY_LIMIT);
  const maxRole = Math.max(1, ...users.byRole.map((r) => r.total));

  return (
    <div className={ADMIN_PAGE_CLASS}>
      {/* 1. Summary */}
      <header className={a.summary}>
        <div style={{ minWidth: 0, flex: '1 1 320px' }}>
          <div className={a.titleRow}>
            <h1 className={a.title}>Welcome back, {user.firstName}</h1>
            <Chip tone="info">Platform Viewer</Chip>
            <Chip tone="neutral">Read-only</Chip>
          </div>
          <p className={a.subtitle}>Monitor institutions, users, simulations, catalogs and platform activity.</p>
        </div>
        <div className={a.headerActions}>
          <Button type="primary" icon={<BankOutlined />} onClick={() => router.push('/institutions')}>Institutions</Button>
          <Button icon={<TeamOutlined />} onClick={() => router.push('/users')}>Users</Button>
          <Button icon={<AuditOutlined />} onClick={() => router.push('/audit-logs')}>Audit Logs</Button>
        </div>
      </header>

      {/* 2. Health signals */}
      <AdminCard
        id="viewer-signals"
        title="Platform Signals"
        icon={<WarningOutlined />}
        extra={
          <div className={a.clearChips}>
            {clear.map((c) => <Chip key={c.key} tone="success" icon={<CheckCircleFilled />}>{c.clearLabel}</Chip>)}
          </div>
        }
        flush
      >
        {signals.length === 0 ? (
          <div className={a.cardBody}>
            <span className={a.healthLabel} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <CheckCircleFilled style={{ color: '#059669' }} /> No issues. Institutions, builds and catalogs are all in order.
            </span>
          </div>
        ) : (
          <ul className={a.alerts}>
            {signals.map((i) => (
              <li key={i.key} className={a.alert} data-tone={i.tone}>
                <div className={a.alertHead}>{i.icon}<p className={a.alertTitle}>{i.title}</p></div>
                <p className={a.alertText}>{i.text}</p>
                <div className={a.alertFoot}>
                  <Chip tone={i.tone}>{fmt(i.count)} {i.unit}</Chip>
                  <Link href={i.href} className={a.alertAction}>View <ArrowRightOutlined /></Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>

      {/* 3. Metrics */}
      <div className={a.sectionLabel}><h2>Platform Metrics</h2></div>
      <div className={a.metricGroups}>
        <MetricGroup
          title="Institutions" icon={<BankOutlined />}
          lead={fmt(kpis.totalInstitutions)} leadLabel="Total institutions"
          link={<Link href="/institutions" className={a.metricGroupLink}>View <ArrowRightOutlined /></Link>}
          rows={[
            { label: 'Active', value: fmt(kpis.activeInstitutions) },
            { label: 'Suspended', value: fmt(kpis.suspendedInstitutions), tone: kpis.suspendedInstitutions > 0 ? 'error' : undefined },
            { label: 'Without catalogs', value: fmt(coverage.institutionsWithoutCatalogs), tone: coverage.institutionsWithoutCatalogs > 0 ? 'warning' : undefined },
          ]}
        />
        <MetricGroup
          title="Users" icon={<TeamOutlined />}
          lead={fmt(kpis.totalUsers)} leadLabel="Total users"
          link={<Link href="/users" className={a.metricGroupLink}>View <ArrowRightOutlined /></Link>}
          rows={[
            { label: 'Active', value: fmt(kpis.activeUsers) },
            { label: 'Signed in (7 days)', value: fmt(users.activeLast7Days) },
            { label: 'New (30 days)', value: fmt(users.newLast30Days) },
            { label: 'Suspended', value: fmt(kpis.suspendedUsers) },
          ]}
        />
        <MetricGroup
          title="Simulations & Catalogs" icon={<ExperimentOutlined />}
          lead={fmt(sims.total)} leadLabel="Simulations"
          link={<Link href="/simulation-catalogs" className={a.metricGroupLink}>Catalogs <ArrowRightOutlined /></Link>}
          rows={[
            { label: 'Active simulations', value: fmt(sims.byStatus.active) },
            { label: 'Catalogs', value: fmt(cats.total) },
            { label: 'WebGL builds ready', value: fmt(sims.webgl.ready) },
            { label: 'Builds failed', value: fmt(sims.webgl.failed), tone: sims.webgl.failed > 0 ? 'error' : undefined },
          ]}
        />
        <MetricGroup
          title="Simulation Usage" icon={<LineChartOutlined />}
          lead={fmt(usage.sessionsLast30Days)} leadLabel="Sessions (30 days)"
          rows={[
            { label: 'Learners', value: fmt(usage.learnersLast30Days) },
            { label: 'Completion rate', value: pct(usage.completionRatePct) },
            { label: 'Average score', value: pct(usage.avgScorePct) },
          ]}
        />
      </div>

      {/* 4. Usage + institutions */}
      <div className={a.sectionLabel}><h2>Analysis</h2></div>
      <Row gutter={[16, 0]}>
        <Col xs={24} xl={17}>
          <AdminCard id="viewer-usage" title="Simulation Sessions per Day" icon={<LineChartOutlined />} helper="Sessions started, last 30 days">
            <SessionsChart daily={usage.daily} />
          </AdminCard>

          <AdminCard
            id="viewer-top-sims"
            title="Most Used Simulations"
            icon={<ExperimentOutlined />}
            helper="Last 30 days"
            extra={<Link href="/simulations"><Button size="small" type="link">All simulations</Button></Link>}
            flush
          >
            {usage.topSimulations.length === 0 ? (
              <StateBlock compact icon={<ExperimentOutlined />} title="No sessions yet" text="Simulation sessions from the last 30 days will appear here." />
            ) : (
              <div className={a.compactTable}>
                <Table
                  size="small" rowKey="id" pagination={false} scroll={{ x: 520 }}
                  dataSource={usage.topSimulations}
                  columns={[
                    { title: 'Simulation', dataIndex: 'title', key: 'title', render: (v: string, r: { id: string }) => <Link href={`/simulations/${r.id}`} className={a.cellTitle}>{v}</Link> },
                    { title: 'Sessions', dataIndex: 'sessions', key: 's', align: 'right' as const, width: 90, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
                    { title: 'Learners', dataIndex: 'learners', key: 'l', align: 'right' as const, width: 90, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
                    { title: 'Completed', dataIndex: 'completed', key: 'c', align: 'right' as const, width: 96, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
                  ]}
                />
              </div>
            )}
          </AdminCard>

          <AdminCard
            id="viewer-institutions"
            title="Institution Overview"
            icon={<BankOutlined />}
            helper="Status and usage per institution"
            extra={<Link href="/institutions"><Button size="small" type="link">View all</Button></Link>}
            flush
          >
            {sections.institutionOverview.length === 0 ? (
              <StateBlock compact icon={<BankOutlined />} title="No institutions yet" text="Institutions will appear here once they are created." />
            ) : (
              <>
                <div className={`${a.desktopOnly} ${a.compactTable}`}>
                  <Table size="small" rowKey="id" pagination={false} dataSource={sections.institutionOverview} scroll={{ x: 760 }} columns={institutionColumns} />
                </div>
                <ul className={a.mobileList}>
                  {sections.institutionOverview.map((r) => (
                    <li key={r.id} className={a.mobileItem}>
                      <div className={a.mobileItemHead}>
                        <Link href={`/institutions/${r.id}`} className={a.cellTitle}>{r.name}</Link>
                        <StatusChip status={r.status} />
                      </div>
                      <div className={a.mobileMeta}>
                        {fmt(r.usersCount)} users · {fmt(r.activeUsersMonth)} active 30d · {fmt(r.departmentsCount)} departments · {fmt(r.coursesCount)} courses
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </AdminCard>

          <AdminCard
            id="viewer-activity"
            title="Recent Platform Activity"
            icon={<AuditOutlined />}
            extra={<Link href="/audit-logs"><Button size="small" type="link">Open Audit Logs</Button></Link>}
            flush
          >
            {activity.length === 0 ? (
              <StateBlock compact icon={<AuditOutlined />} title="No recent activity" text="Platform events will appear here." />
            ) : (
              <ol className={a.activity}>
                {activity.map((item, idx) => (
                  <li key={`${item.at}-${idx}`} className={a.activityItem}>
                    <p className={a.activityTitle}>
                      {item.title}
                      <Chip tone="neutral">{ACTIVITY_TYPE[item.type] ?? 'Event'}</Chip>
                    </p>
                    <time className={a.activityTime} dateTime={item.at} title={new Date(item.at).toLocaleString()}>{formatWhen(item.at)}</time>
                    <p className={a.activityText}>{item.description}</p>
                  </li>
                ))}
              </ol>
            )}
          </AdminCard>
        </Col>

        <Col xs={24} xl={7}>
          <Row gutter={[16, 0]}>
            <Col xs={24} md={12} xl={24}>
              <AdminCard id="viewer-roles" title="Users by Role" icon={<TeamOutlined />}>
                <ul className={a.kvList}>
                  {users.byRole.map((r) => (
                    <li key={r.role} className={a.kvRow} style={{ flexWrap: 'wrap' }}>
                      <span className={a.kvLabel}>{r.label}</span>
                      <span className={a.kvValue}>{fmt(r.total)}</span>
                      {/* Inline magnitude bar — the number beside it carries the value. */}
                      <span aria-hidden style={{ flexBasis: '100%', height: 4, background: '#F3F4F6', borderRadius: 2, overflow: 'hidden' }}>
                        <span style={{ display: 'block', height: '100%', width: `${(r.total / maxRole) * 100}%`, background: '#257de0', borderRadius: 2 }} />
                      </span>
                    </li>
                  ))}
                </ul>
                <div className={a.cardFoot}>
                  <Button block icon={<TeamOutlined />} onClick={() => router.push('/users')}>View Users</Button>
                </div>
              </AdminCard>
            </Col>

            <Col xs={24} md={12} xl={24}>
              <AdminCard id="viewer-coverage" title="Catalog Coverage" icon={<AppstoreAddOutlined />}>
                <ul className={a.kvList}>
                  <li className={a.kvRow}><span className={a.kvLabel}>Catalogs assigned</span><span className={a.kvValue}>{fmt(coverage.catalogsAssigned)}</span></li>
                  <li className={a.kvRow}><span className={a.kvLabel}>Catalogs unassigned</span><span className={a.kvValue}>{fmt(coverage.catalogsUnassigned)}</span></li>
                  <li className={a.kvRow} data-tone={coverage.institutionsWithoutCatalogs > 0 ? 'error' : undefined}>
                    <span className={a.kvLabel}>Institutions without catalogs</span>
                    <span className={a.kvValue}>{fmt(coverage.institutionsWithoutCatalogs)}</span>
                  </li>
                  <li className={a.kvRow}><span className={a.kvLabel}>Empty catalogs</span><span className={a.kvValue}>{fmt(cats.empty)}</span></li>
                </ul>
                <div className={a.cardFoot}>
                  <Button block icon={<AppstoreAddOutlined />} onClick={() => router.push('/simulation-catalogs')}>View Catalogs</Button>
                </div>
              </AdminCard>
            </Col>

            <Col xs={24} md={12} xl={24}>
              <AdminCard id="viewer-audit" title="Audit Volume" icon={<AuditOutlined />} helper={`${fmt(audit.eventsLast7Days)} events, last 7 days`}>
                {audit.byAction.length === 0 ? (
                  <span className={a.cellSub}>No audit events in the last 7 days.</span>
                ) : (
                  <ul className={a.kvList}>
                    {audit.byAction.map((r) => (
                      <li key={r.action} className={a.kvRow}>
                        <span className={a.kvLabel}>{actionLabel(r.action)}</span>
                        <span className={a.kvValue}>{fmt(r.total)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className={a.cardFoot}>
                  <Button block icon={<AuditOutlined />} onClick={() => router.push('/audit-logs')}>Open Audit Logs</Button>
                </div>
              </AdminCard>
            </Col>
          </Row>
        </Col>
      </Row>
    </div>
  );
}
