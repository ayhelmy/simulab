'use client';

/**
 * Content Manager dashboard — simulations and catalogs only.
 * Reading order: summary + main actions · needs attention (failed builds,
 * uncataloged simulations, missing thumbnails, empty catalogs) · four metric
 * groups · root catalogs + recently updated simulations · visibility mix.
 * Data: GET /dashboard/content.
 */

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useRoleRouteGuard } from '@/hooks/useRoleRouteGuard';
import { getContentDashboard, type ContentDashboard, type ContentSimulationRow } from '@/lib/dashboard';
import DashboardSkeleton from '@/components/dashboard/DashboardSkeleton';
import { Row, Col, Table, Button, Avatar } from 'antd';
import {
  AppstoreAddOutlined, ExperimentOutlined, CloudUploadOutlined, FolderOpenOutlined,
  WarningOutlined, CheckCircleFilled, ArrowRightOutlined, PictureOutlined,
  EyeOutlined, HistoryOutlined, DisconnectOutlined, InboxOutlined,
} from '@ant-design/icons';
import { Chip, type ChipTone } from '@/components/student/studentUi';
import {
  ADMIN_PAGE_CLASS, adminStyles as a, AdminCard, MetricGroup, StatusChip, BuildChip,
  StateBlock, LoadErrorCard, formatWhen,
} from '@/components/admin/adminUi';

const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString());

const VISIBILITY_LABEL: Record<string, string> = {
  private: 'Private',
  institution: 'Institution',
  demo_public: 'Demo public',
  demo_and_institution: 'Demo + Institution',
  global: 'Global',
};

const ISSUE: Record<'build_failed' | 'uncataloged' | 'no_thumbnail', { label: string; tone: ChipTone }> = {
  build_failed: { label: 'Build failed', tone: 'error' },
  uncataloged: { label: 'Not in a catalog', tone: 'warning' },
  no_thumbnail: { label: 'No thumbnail', tone: 'info' },
};

interface AlertItem {
  key: string;
  icon: React.ReactNode;
  title: string;
  text: string;
  count: number;
  unit: string;
  tone: Extract<ChipTone, 'error' | 'warning' | 'info'>;
  href: string;
  action: string;
  clearLabel: string;
}

/** Simulation rows link to their catalog page when they have one. */
function simHref(s: ContentSimulationRow): string {
  return s.catalogId ? `/simulation-catalogs/${s.catalogId}` : `/simulations/${s.id}`;
}

function SimTitle({ s }: { s: ContentSimulationRow }) {
  return (
    <div className={a.cell}>
      <Avatar
        size={32} shape="square" src={s.thumbnailUrl ?? undefined}
        icon={!s.thumbnailUrl && <ExperimentOutlined />}
        style={{ background: '#D9E8F0', color: '#2F5A70', flexShrink: 0 }}
      />
      <div style={{ minWidth: 0 }}>
        <Link href={simHref(s)} className={a.cellTitle}>{s.title}</Link>
        <span className={a.cellSub}>{s.catalogName ?? 'No catalog'}</span>
      </div>
    </div>
  );
}

export default function ContentDashboardPage() {
  const allowed = useRoleRouteGuard('content_manager', 'super_admin');
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<ContentDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getContentDashboard()
      .then(setData)
      .catch(() => setError('Failed to load the content dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { if (allowed) load(); }, [allowed, load]);

  if (!allowed) return null;
  if (loading && !data) return <DashboardSkeleton />;
  if (error) {
    return (
      <div className={ADMIN_PAGE_CLASS}>
        <LoadErrorCard
          title="Could not load the content dashboard"
          text="Simulation and catalog information could not be loaded. Check the connection or try again."
          onRetry={load}
        />
      </div>
    );
  }
  if (!data || !user) return null;

  const { kpis, sections } = data;
  const sims = sections.simulations;
  const cats = sections.catalogs;

  const alertCandidates: AlertItem[] = [
    {
      key: 'failed', icon: <ExperimentOutlined />, title: 'Failed WebGL builds',
      text: 'These simulations cannot launch until re-uploaded.',
      count: kpis.webglBuildsFailed, unit: 'failed', tone: 'error',
      href: '/simulations', action: 'Review Simulations', clearLabel: 'WebGL builds healthy',
    },
    {
      key: 'uncataloged', icon: <DisconnectOutlined />, title: 'Simulations not in a catalog',
      text: 'Instructors cannot find them until they are added to a catalog.',
      count: kpis.uncatalogedSimulations, unit: 'uncataloged', tone: 'warning',
      href: '/simulation-catalogs', action: 'Organize Catalogs', clearLabel: 'All simulations cataloged',
    },
    {
      key: 'empty', icon: <InboxOutlined />, title: 'Empty catalogs',
      text: 'No simulations and no sub-catalogs yet.',
      count: kpis.emptyCatalogs, unit: 'empty', tone: 'warning',
      href: '/simulation-catalogs', action: 'Add Simulations', clearLabel: 'No empty catalogs',
    },
    {
      key: 'thumb', icon: <PictureOutlined />, title: 'Missing thumbnails',
      text: 'They show a placeholder image in the catalog.',
      count: kpis.simulationsWithoutThumbnail, unit: 'without thumbnail', tone: 'info',
      href: '/simulation-catalogs', action: 'Add Thumbnails', clearLabel: 'All thumbnails set',
    },
  ];
  const alerts = alertCandidates.filter((i) => i.count > 0);
  const clear = alertCandidates.filter((i) => i.count === 0);

  const catalogColumns = [
    {
      title: 'Catalog', dataIndex: 'name', key: 'name',
      render: (v: string, r: ContentSections['rootCatalogs'][number]) => (
        <Link href={`/simulation-catalogs/${r.id}`} className={a.cellTitle}>{v}</Link>
      ),
    },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (s: string) => <StatusChip status={s} /> },
    {
      title: 'Visibility', dataIndex: 'visibility', key: 'visibility', width: 140,
      render: (v: string) => <Chip tone="info">{VISIBILITY_LABEL[v] ?? v}</Chip>,
    },
    { title: 'Sub-catalogs', dataIndex: 'subCatalogs', key: 'sub', align: 'right' as const, width: 104, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
    { title: 'Simulations', dataIndex: 'simulations', key: 'sims', align: 'right' as const, width: 100, render: (v: number) => <span className={a.numeric}>{fmt(v)}</span> },
    {
      title: 'Updated', dataIndex: 'updatedAt', key: 'updated', width: 110,
      render: (v: string) => <span style={{ whiteSpace: 'nowrap' }} title={new Date(v).toLocaleString()}>{formatWhen(v)}</span>,
    },
  ];

  const recentColumns = [
    { title: 'Simulation', key: 'title', render: (_: unknown, s: ContentSimulationRow) => <SimTitle s={s} /> },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: (v: string) => <StatusChip status={v} /> },
    {
      title: 'Build', dataIndex: 'buildStatus', key: 'build', width: 120,
      render: (v: string | null) => v ? <BuildChip status={v} /> : <span className={a.muted}>—</span>,
    },
    {
      title: 'Updated', dataIndex: 'updatedAt', key: 'updated', width: 110,
      render: (v: string) => <span style={{ whiteSpace: 'nowrap' }} title={new Date(v).toLocaleString()}>{formatWhen(v)}</span>,
    },
  ];

  return (
    <div className={ADMIN_PAGE_CLASS}>
      {/* 1. Summary */}
      <header className={a.summary}>
        <div style={{ minWidth: 0, flex: '1 1 320px' }}>
          <div className={a.titleRow}>
            <h1 className={a.title}>Welcome back, {user.firstName}</h1>
            <Chip tone="info">Content Manager</Chip>
          </div>
          <p className={a.subtitle}>Manage the platform simulation library: catalogs, simulations, and WebGL builds.</p>
        </div>
        <div className={a.headerActions}>
          <Button type="primary" icon={<AppstoreAddOutlined />} onClick={() => router.push('/simulation-catalogs')}>Manage Catalogs</Button>
          <Button icon={<ExperimentOutlined />} onClick={() => router.push('/simulations')}>Browse Simulations</Button>
        </div>
      </header>

      {/* 2. Needs attention */}
      <AdminCard
        id="content-attention"
        title="Needs Attention"
        icon={<WarningOutlined />}
        extra={
          <div className={a.clearChips}>
            {clear.map((c) => (
              <Chip key={c.key} tone="success" icon={<CheckCircleFilled />}>{c.clearLabel}</Chip>
            ))}
          </div>
        }
        flush
      >
        {alerts.length === 0 ? (
          <div className={a.cardBody}>
            <span className={a.healthLabel} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <CheckCircleFilled style={{ color: '#059669' }} /> Everything is in order. All builds are healthy and every simulation is cataloged.
            </span>
          </div>
        ) : (
          <ul className={a.alerts}>
            {alerts.map((i) => (
              <li key={i.key} className={a.alert} data-tone={i.tone}>
                <div className={a.alertHead}>
                  {i.icon}
                  <p className={a.alertTitle}>{i.title}</p>
                </div>
                <p className={a.alertText}>{i.text}</p>
                <div className={a.alertFoot}>
                  <Chip tone={i.tone}>{fmt(i.count)} {i.unit}</Chip>
                  <Link href={i.href} className={a.alertAction}>{i.action} <ArrowRightOutlined /></Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>

      {/* 3. Metrics */}
      <div className={a.sectionLabel}>
        <h2>Library Metrics</h2>
      </div>
      <div className={a.metricGroups}>
        <MetricGroup
          title="Simulations" icon={<ExperimentOutlined />}
          lead={fmt(kpis.totalSimulations)} leadLabel="Total simulations"
          link={<Link href="/simulations" className={a.metricGroupLink}>Browse <ArrowRightOutlined /></Link>}
          rows={[
            { label: 'Active', value: fmt(sims.byStatus.active) },
            { label: 'Draft', value: fmt(sims.byStatus.draft) },
            { label: 'Deprecated', value: fmt(sims.byStatus.deprecated) },
          ]}
        />
        <MetricGroup
          title="Catalogs" icon={<FolderOpenOutlined />}
          lead={fmt(cats.total)} leadLabel="Total catalogs"
          link={<Link href="/simulation-catalogs" className={a.metricGroupLink}>Manage <ArrowRightOutlined /></Link>}
          rows={[
            { label: 'Root catalogs', value: fmt(cats.roots) },
            { label: 'Active', value: fmt(cats.byStatus.active) },
            { label: 'Archived', value: fmt(cats.byStatus.archived) },
            { label: 'Empty', value: fmt(cats.empty), tone: cats.empty > 0 ? 'warning' : undefined },
          ]}
        />
        <MetricGroup
          title="WebGL Builds" icon={<CloudUploadOutlined />}
          lead={fmt(sims.webgl.ready)} leadLabel="Builds ready"
          rows={[
            { label: 'Failed', value: fmt(sims.webgl.failed), tone: sims.webgl.failed > 0 ? 'error' : undefined },
            { label: 'Processing', value: fmt(sims.webgl.processing) },
            { label: 'Total WebGL', value: fmt(sims.webgl.total) },
          ]}
        />
        <MetricGroup
          title="Library Health" icon={<HistoryOutlined />}
          lead={fmt(sims.addedLast30Days)} leadLabel="Added in the last 30 days"
          rows={[
            { label: 'Featured', value: fmt(sims.featured) },
            { label: 'Not in a catalog', value: fmt(sims.uncataloged), tone: sims.uncataloged > 0 ? 'warning' : undefined },
            { label: 'No thumbnail', value: fmt(sims.withoutThumbnail) },
          ]}
        />
      </div>

      {/* 4. Catalogs + simulations */}
      <div className={a.sectionLabel}>
        <h2>Library</h2>
      </div>
      <Row gutter={[16, 0]}>
        <Col xs={24} xl={17}>
          <AdminCard
            id="root-catalogs"
            title="Catalogs"
            icon={<FolderOpenOutlined />}
            helper="Top-level catalogs, with totals across their sub-catalogs"
            extra={<Link href="/simulation-catalogs"><Button size="small" type="link">Manage</Button></Link>}
            flush
          >
            {sections.rootCatalogs.length === 0 ? (
              <StateBlock
                compact
                icon={<FolderOpenOutlined />}
                title="No catalogs yet"
                text="Create a catalog to start organizing simulations."
                actions={<Button type="primary" onClick={() => router.push('/simulation-catalogs')}>New Catalog</Button>}
              />
            ) : (
              <>
                <div className={`${a.desktopOnly} ${a.compactTable}`}>
                  <Table
                    size="small" rowKey="id" pagination={false}
                    dataSource={sections.rootCatalogs}
                    scroll={{ x: 700 }}
                    columns={catalogColumns}
                  />
                </div>
                <ul className={a.mobileList}>
                  {sections.rootCatalogs.map((r) => (
                    <li key={r.id} className={a.mobileItem}>
                      <div className={a.mobileItemHead}>
                        <Link href={`/simulation-catalogs/${r.id}`} className={a.cellTitle}>{r.name}</Link>
                        <StatusChip status={r.status} />
                      </div>
                      <div className={a.mobileMeta}>
                        {fmt(r.simulations)} simulations · {fmt(r.subCatalogs)} sub-catalogs · {VISIBILITY_LABEL[r.visibility] ?? r.visibility}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </AdminCard>

          <AdminCard
            id="recent-simulations"
            title="Recently Updated Simulations"
            icon={<HistoryOutlined />}
            extra={<Link href="/simulations"><Button size="small" type="link">View all</Button></Link>}
            flush
          >
            {sections.recentSimulations.length === 0 ? (
              <StateBlock
                compact
                icon={<ExperimentOutlined />}
                title="No simulations yet"
                text="Upload a WebGL build into a catalog to add the first simulation."
                actions={<Button type="primary" onClick={() => router.push('/simulation-catalogs')}>Open Catalogs</Button>}
              />
            ) : (
              <div className={a.compactTable}>
                <Table
                  size="small" rowKey="id" pagination={false}
                  dataSource={sections.recentSimulations}
                  scroll={{ x: 560 }}
                  columns={recentColumns}
                />
              </div>
            )}
          </AdminCard>
        </Col>

        <Col xs={24} xl={7}>
          <Row gutter={[16, 0]}>
            <Col xs={24} md={12} xl={24}>
              <AdminCard id="sim-issues" title="Simulations to Fix" icon={<WarningOutlined />}>
                {sections.needsAttention.length === 0 ? (
                  <span className={a.healthLabel} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircleFilled style={{ color: '#059669' }} /> Nothing to fix.
                  </span>
                ) : (
                  <ul className={a.kvList}>
                    {sections.needsAttention.map((s) => (
                      <li key={s.id} className={a.kvRow}>
                        <span className={a.kvLabel}>
                          <Link href={simHref(s)} style={{ fontWeight: 600, color: '#111827' }}>{s.title}</Link>
                          <span className={a.cellSub}>{s.catalogName ?? 'No catalog'}</span>
                        </span>
                        <Chip tone={ISSUE[s.issue].tone}>{ISSUE[s.issue].label}</Chip>
                      </li>
                    ))}
                  </ul>
                )}
              </AdminCard>
            </Col>

            <Col xs={24} md={12} xl={24}>
              <AdminCard id="sim-visibility" title="Visibility" icon={<EyeOutlined />}>
                <ul className={a.kvList}>
                  {(Object.keys(sims.byVisibility) as (keyof typeof sims.byVisibility)[]).map((k) => (
                    <li key={k} className={a.kvRow}>
                      <span className={a.kvLabel}>{VISIBILITY_LABEL[k] ?? k}</span>
                      <span className={a.kvValue}>{fmt(sims.byVisibility[k])}</span>
                    </li>
                  ))}
                </ul>
                <div className={a.cardFoot}>
                  <Button block icon={<AppstoreAddOutlined />} onClick={() => router.push('/simulation-catalogs')}>Manage Catalogs</Button>
                </div>
              </AdminCard>
            </Col>
          </Row>
        </Col>
      </Row>
    </div>
  );
}

type ContentSections = ContentDashboard['sections'];
