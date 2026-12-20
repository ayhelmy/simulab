/**
 * Dashboard API helpers — GET /api/v1/dashboard/{me,platform,institution,
 * department,instructor,ta,student}. One shared envelope shape, different
 * kpis/sections payload per role. See types/index.ts DashboardEnvelope<>.
 */

import { api } from './api';
import type {
  DashboardEnvelope, PlatformKpis, PlatformSections, InstitutionOverviewRow, CatalogAssignmentOverview,
  InstitutionKpis, InstitutionSections, DepartmentKpis, DepartmentSections,
  TeachingKpis, TeachingSections, StudentKpis, StudentSections,
} from '@/types';

export type PlatformDashboard = DashboardEnvelope<PlatformKpis, PlatformSections>;
export type InstitutionDashboard = DashboardEnvelope<InstitutionKpis, InstitutionSections>;
export type DepartmentDashboard = DashboardEnvelope<DepartmentKpis, DepartmentSections>;
export type TeachingDashboard = DashboardEnvelope<TeachingKpis, TeachingSections>;
export type StudentDashboard = DashboardEnvelope<StudentKpis, StudentSections>;
export type AnyDashboard = DashboardEnvelope;

export async function getMyDashboard(): Promise<AnyDashboard> {
  const res = await api.get<AnyDashboard>('/dashboard/me');
  return res.data;
}

export async function getPlatformDashboard(): Promise<PlatformDashboard> {
  const res = await api.get<PlatformDashboard>('/dashboard/platform');
  return res.data;
}

export async function getInstitutionDashboard(): Promise<InstitutionDashboard> {
  const res = await api.get<InstitutionDashboard>('/dashboard/institution');
  return res.data;
}

export async function getDepartmentDashboard(): Promise<DepartmentDashboard> {
  const res = await api.get<DepartmentDashboard>('/dashboard/department');
  return res.data;
}

export async function getInstructorDashboard(): Promise<TeachingDashboard> {
  const res = await api.get<TeachingDashboard>('/dashboard/instructor');
  return res.data;
}

export async function getTaDashboard(): Promise<TeachingDashboard> {
  const res = await api.get<TeachingDashboard>('/dashboard/ta');
  return res.data;
}

export async function getStudentDashboard(): Promise<StudentDashboard> {
  const res = await api.get<StudentDashboard>('/dashboard/student');
  return res.data;
}

// ── Content manager — GET /dashboard/content ─────────────────────────────────

export interface ContentKpis {
  totalSimulations: number;
  activeSimulations: number;
  draftSimulations: number;
  totalCatalogs: number;
  rootCatalogs: number;
  emptyCatalogs: number;
  webglBuildsReady: number;
  webglBuildsFailed: number;
  webglBuildsProcessing: number;
  uncatalogedSimulations: number;
  simulationsWithoutThumbnail: number;
  featuredSimulations: number;
  simulationsAddedLast30Days: number;
}

export interface ContentSimulationRow {
  id: string;
  title: string;
  status: 'draft' | 'active' | 'deprecated';
  visibility: 'private' | 'institution' | 'demo_public' | 'demo_and_institution';
  launchType: string | null;
  buildStatus: 'ready' | 'failed' | 'processing' | null;
  thumbnailUrl: string | null;
  isFeatured: boolean;
  catalogId: string | null;
  catalogName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContentSections {
  simulations: {
    total: number;
    byStatus: { active: number; draft: number; deprecated: number };
    byVisibility: { private: number; institution: number; demo_public: number; demo_and_institution: number };
    webgl: { total: number; ready: number; failed: number; processing: number };
    featured: number;
    withoutThumbnail: number;
    uncataloged: number;
    addedLast30Days: number;
  };
  catalogs: {
    total: number;
    roots: number;
    byStatus: { active: number; draft: number; archived: number };
    empty: number;
    maxLevels: number;
  };
  rootCatalogs: {
    id: string;
    name: string;
    status: string;
    visibility: string;
    subCatalogs: number;
    simulations: number;
    updatedAt: string;
  }[];
  recentSimulations: ContentSimulationRow[];
  needsAttention: (ContentSimulationRow & { issue: 'build_failed' | 'uncataloged' | 'no_thumbnail' })[];
}

export type ContentDashboard = DashboardEnvelope<ContentKpis, ContentSections>;

export async function getContentDashboard(): Promise<ContentDashboard> {
  const res = await api.get<ContentDashboard>('/dashboard/content');
  return res.data;
}

// ── Platform viewer — GET /dashboard/viewer ──────────────────────────────────

export interface ViewerKpis {
  totalInstitutions: number;
  activeInstitutions: number;
  suspendedInstitutions: number;
  totalUsers: number;
  activeUsers: number;
  pendingUsers: number;
  suspendedUsers: number;
  newUsersLast30Days: number;
  totalSimulations: number;
  activeSimulations: number;
  totalCatalogs: number;
  webglBuildsFailed: number;
  sessionsLast30Days: number;
  auditEventsLast7Days: number;
}

export interface ViewerSections {
  users: {
    byRole: { role: string; label: string; total: number }[];
    newLast30Days: number;
    activeLast7Days: number;
    activeLast30Days: number;
  };
  institutionOverview: InstitutionOverviewRow[];
  simulations: ContentSections['simulations'];
  catalogs: ContentSections['catalogs'];
  rootCatalogs: ContentSections['rootCatalogs'];
  simulationsNeedingAttention: ContentSections['needsAttention'];
  catalogAssignment: CatalogAssignmentOverview;
  usage: {
    sessionsLast30Days: number;
    completedLast30Days: number;
    completionRatePct: number | null;
    learnersLast30Days: number;
    avgScorePct: number | null;
    daily: { day: string; sessions: number }[];
    topSimulations: { id: string; title: string; sessions: number; learners: number; completed: number }[];
  };
  audit: {
    eventsLast7Days: number;
    byAction: { action: string; total: number }[];
  };
}

export type ViewerDashboard = DashboardEnvelope<ViewerKpis, ViewerSections>;

export async function getViewerDashboard(): Promise<ViewerDashboard> {
  const res = await api.get<ViewerDashboard>('/dashboard/viewer');
  return res.data;
}
