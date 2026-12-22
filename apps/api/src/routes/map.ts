import { Hono } from 'hono';
import { haversineDistanceKm } from '@cleanloop/shared';
import type { AppVariables, Env } from '../types';

export const mapRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

const PUBLIC_REPORT_STATUSES = `'verified','assigned','in_progress','evidence_submitted','completed','rechecked','closed','reopened'`;

mapRoutes.get('/heatmap', async (c) => {
  const wasteType = c.req.query('wasteType');
  const days = Number(c.req.query('days') ?? '90');
  const area = c.req.query('q')?.trim();
  const nearLat = c.req.query('lat') ? Number(c.req.query('lat')) : null;
  const nearLng = c.req.query('lng') ? Number(c.req.query('lng')) : null;

  let sql = `
    SELECT
      coarse_cell_id AS cellId,
      coarse_lat AS lat,
      coarse_lng AS lng,
      MAX(area_label) AS areaLabel,
      COUNT(*) AS totalReports,
      SUM(CASE WHEN status IN ('verified','assigned','in_progress','evidence_submitted','reopened') THEN 1 ELSE 0 END) AS activeHotspots,
      SUM(CASE WHEN status IN ('completed','rechecked','closed') THEN 1 ELSE 0 END) AS resolvedCount,
      SUM(CASE WHEN status = 'reopened' THEN 1 ELSE 0 END) AS reopenedCount,
      MAX(waste_type) AS primaryWasteType,
      MAX(created_at) AS latestAt
    FROM waste_reports
    WHERE status IN (${PUBLIC_REPORT_STATUSES})
  `;
  const binds: unknown[] = [];

  if (wasteType && wasteType !== 'all') {
    sql += ` AND waste_type = ?`;
    binds.push(wasteType);
  }
  if (Number.isFinite(days) && days > 0 && days < 3650) {
    sql += ` AND created_at >= datetime('now', ?)`;
    binds.push(`-${Math.floor(days)} days`);
  }
  if (area) {
    sql += ` AND area_label LIKE ?`;
    binds.push(`%${area}%`);
  }

  sql += ` GROUP BY coarse_cell_id, coarse_lat, coarse_lng ORDER BY activeHotspots DESC, totalReports DESC LIMIT 200`;

  const rows = await c.env.DB.prepare(sql)
    .bind(...binds)
    .all<{
      cellId: string;
      lat: number;
      lng: number;
      areaLabel: string;
      totalReports: number;
      activeHotspots: number;
      resolvedCount: number;
      reopenedCount: number;
      primaryWasteType: string;
      latestAt: string;
    }>();

  const hotspots = rows.results.map((r) => ({
    ...r,
    isRecurring: r.reopenedCount > 0 || r.totalReports >= 3,
    distanceKm:
      nearLat !== null && nearLng !== null && Number.isFinite(nearLat) && Number.isFinite(nearLng)
        ? haversineDistanceKm(nearLat, nearLng, r.lat, r.lng)
        : null,
  }));

  if (nearLat !== null && nearLng !== null) {
    hotspots.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }

  return c.json({
    privacyNote: 'Coordinates are snapped to ~400m public grid cells. Exact pins and reporter identities are never exposed.',
    hotspots,
  });
});

mapRoutes.get('/bins', async (c) => {
  const area = c.req.query('q')?.trim();
  const binType = c.req.query('binType');
  const nearLat = c.req.query('lat') ? Number(c.req.query('lat')) : null;
  const nearLng = c.req.query('lng') ? Number(c.req.query('lng')) : null;

  let sql = `
    SELECT b.id, b.bin_code AS binCode, b.name, b.bin_type AS binType, b.capacity_liters AS capacityLiters,
           b.lat, b.lng, b.area_label AS areaLabel, b.maintenance_party AS maintenanceParty,
           b.status, b.last_inspected_at AS lastInspectedAt, c.name AS collegeName
    FROM public_bins b
    JOIN colleges c ON c.id = b.college_id
    WHERE b.status IN ('installed', 'needs_maintenance')
  `;
  const binds: unknown[] = [];

  if (binType && binType !== 'all') {
    sql += ` AND b.bin_type = ?`;
    binds.push(binType);
  }
  if (area) {
    sql += ` AND (b.area_label LIKE ? OR b.name LIKE ? OR b.bin_code LIKE ?)`;
    const pat = `%${area}%`;
    binds.push(pat, pat, pat);
  }
  sql += ` ORDER BY b.created_at DESC LIMIT 200`;

  const rows = await c.env.DB.prepare(sql)
    .bind(...binds)
    .all<{
      id: string;
      binCode: string;
      name: string;
      binType: string;
      capacityLiters: number;
      lat: number;
      lng: number;
      areaLabel: string;
      maintenanceParty: string;
      status: string;
      lastInspectedAt: string | null;
      collegeName: string;
    }>();

  const bins = rows.results.map((b) => ({
    ...b,
    distanceKm:
      nearLat !== null && nearLng !== null && Number.isFinite(nearLat) && Number.isFinite(nearLng)
        ? haversineDistanceKm(nearLat, nearLng, b.lat, b.lng)
        : null,
  }));

  if (nearLat !== null && nearLng !== null) {
    bins.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }

  return c.json({ bins });
});

mapRoutes.get('/bins/:binCode', async (c) => {
  const binCode = c.req.param('binCode');
  const bin = await c.env.DB.prepare(
    `SELECT b.id, b.bin_code AS binCode, b.name, b.bin_type AS binType, b.capacity_liters AS capacityLiters,
            b.lat, b.lng, b.area_label AS areaLabel, b.maintenance_party AS maintenanceParty,
            b.status, b.last_inspected_at AS lastInspectedAt, c.name AS collegeName
     FROM public_bins b
     JOIN colleges c ON c.id = b.college_id
     WHERE b.bin_code = ? AND b.status IN ('installed', 'needs_maintenance')`
  )
    .bind(binCode)
    .first();

  if (!bin) {
    return c.json({ error: 'NOT_FOUND', message: 'Confirmed public bin not found.' }, 404);
  }
  return c.json({ bin });
});

mapRoutes.get('/impact', async (c) => {
  const days = Number(c.req.query('days') ?? '0');
  const area = c.req.query('area')?.trim();

  let reportWhere = `WHERE status IN (${PUBLIC_REPORT_STATUSES})`;
  const binds: unknown[] = [];

  if (Number.isFinite(days) && days > 0) {
    reportWhere += ` AND created_at >= datetime('now', ?)`;
    binds.push(`-${Math.floor(days)} days`);
  }
  if (area) {
    reportWhere += ` AND area_label LIKE ?`;
    binds.push(`%${area}%`);
  }

  const [reportCounts, collegeCount, binCount, innovationCount, wasteBreakdown, areaSummaries] =
    await Promise.all([
      c.env.DB.prepare(
        `SELECT
           COUNT(*) AS verifiedReports,
           SUM(CASE WHEN status IN ('completed', 'rechecked', 'closed') THEN 1 ELSE 0 END) AS completedCleanups,
           SUM(CASE WHEN status = 'reopened' THEN 1 ELSE 0 END) AS reopenedHotspots,
           COUNT(DISTINCT area_label) AS supportedCommunities
         FROM waste_reports ${reportWhere}`
      )
        .bind(...binds)
        .first<{
          verifiedReports: number;
          completedCleanups: number;
          reopenedHotspots: number;
          supportedCommunities: number;
        }>(),
      c.env.DB.prepare(`SELECT COUNT(*) AS count FROM colleges WHERE status = 'active'`).first<{
        count: number;
      }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM public_bins WHERE status IN ('installed', 'needs_maintenance')`
      ).first<{ count: number }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM innovations WHERE status = 'approved' AND published_to_showcase = 1 AND admin_moderated = 'approved'`
      ).first<{ count: number }>(),
      c.env.DB.prepare(
        `SELECT waste_type AS wasteType, COUNT(*) AS count
         FROM waste_reports ${reportWhere}
         GROUP BY waste_type ORDER BY count DESC`
      )
        .bind(...binds)
        .all<{ wasteType: string; count: number }>(),
      c.env.DB.prepare(
        `SELECT area_label AS areaLabel, waste_type AS wasteType, public_completion_summary AS summary, completed_at AS completedAt
         FROM waste_reports
         WHERE status IN ('completed', 'rechecked', 'closed') AND public_completion_summary != ''
         ORDER BY completed_at DESC LIMIT 8`
      ).all(),
    ]);

  return c.json({
    metrics: {
      verifiedReports: reportCounts?.verifiedReports ?? 0,
      completedCleanups: reportCounts?.completedCleanups ?? 0,
      reopenedHotspots: reportCounts?.reopenedHotspots ?? 0,
      supportedCommunities: reportCounts?.supportedCommunities ?? 0,
      activeCollegeUnits: collegeCount?.count ?? 0,
      confirmedBins: binCount?.count ?? 0,
      publishedInnovations: innovationCount?.count ?? 0,
    },
    wasteBreakdown: wasteBreakdown.results,
    recentCompletionSummaries: areaSummaries.results,
    methodologyNote:
      'Figures reflect verified CleanLoop database records only. CleanLoop does not extrapolate unverified outcomes, claim statistical causation, or issue official volunteer hour certificates.',
  });
});
