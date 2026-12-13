export type ComplaintCategory =
  | 'garbage'
  | 'pothole'
  | 'water_leakage'
  | 'streetlight'
  | 'drainage'
  | 'traffic_infrastructure'
  | 'public_property_damage'
  | 'other';

export type ComplaintPriority = 'critical' | 'high' | 'medium' | 'low';

export type ComplaintStatus =
  | 'submitted'
  | 'assigned'
  | 'in_progress'
  | 'completion_requested'
  | 'resolved'
  | 'disputed'
  | 'rejected_spam';

export type UserRole = 'citizen' | 'worker' | 'admin';

export interface DepartmentDef {
  departmentId: string;
  name: string;
  description: string;
  slaHours: number;
  categories: ComplaintCategory[];
}

export interface BhopalWard {
  id: string;
  name: string;
  areaLabel: string;
  lat: number;
  lng: number;
}

export interface AiAnalysisResult {
  detectedCategory: ComplaintCategory;
  shortDescription: string;
  estimatedSeverity: ComplaintPriority;
  confidenceScore: number;
  suggestedDepartment: string;
  recommendedAction: string;
  analyzedAt?: string;
}

export interface ComplaintLocation {
  lat: number;
  lng: number;
  address: string;
  ward: string;
}

export interface PublicComplaintRecord {
  complaintId: string;
  title: string;
  category: ComplaintCategory;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  priorityScore: number;
  departmentId: string;
  ward: string;
  areaLabel: string;
  lat: number;
  lng: number;
  isDemo: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  resolvedAtMs?: number;
}

export interface FullComplaintRecord {
  complaintId: string;
  citizenId: string;
  citizenName: string;
  contactPhone?: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  preferredLanguage: 'en' | 'hi';
  location: ComplaintLocation;
  imagePath?: string;
  imageUrl?: string;
  afterImagePath?: string;
  afterImageUrl?: string;
  aiAnalysis?: AiAnalysisResult;
  priority: ComplaintPriority;
  priorityScore: number;
  priorityReasons: string[];
  status: ComplaintStatus;
  citizenVerification: 'pending' | 'confirmed' | 'disputed';
  departmentId: string;
  assignedWorkerId: string;
  assignedWorkerName?: string;
  resolutionNotes?: string;
  rejectionReason?: string;
  disputeReason?: string;
  isDemo: boolean;
  assignedAtMs?: number;
  targetResolutionAtMs?: number;
  resolvedAtMs?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  garbage: 'Garbage & Waste',
  pothole: 'Potholes & Roads',
  water_leakage: 'Water Pipeline Leakage',
  streetlight: 'Broken Streetlights',
  drainage: 'Drainage & Sewage',
  traffic_infrastructure: 'Traffic Infrastructure',
  public_property_damage: 'Public Property Damage',
  other: 'Other Civic Issue',
};

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  submitted: 'Submitted',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  completion_requested: 'Pending Review',
  resolved: 'Resolved',
  disputed: 'Disputed',
  rejected_spam: 'Rejected',
};

export const PRIORITY_LABELS: Record<ComplaintPriority, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const DEPARTMENTS: DepartmentDef[] = [
  {
    departmentId: 'sanitation',
    name: 'Sanitation Department',
    description: 'Solid waste collection, bin clearance, and street sweeping across Bhopal wards.',
    slaHours: 24,
    categories: ['garbage'],
  },
  {
    departmentId: 'road_maintenance',
    name: 'Road Maintenance Department',
    description: 'Asphalt resurfacing, pothole patching, and footpath structural repair.',
    slaHours: 48,
    categories: ['pothole'],
  },
  {
    departmentId: 'water_supply',
    name: 'Water Supply Department',
    description: 'Drinking water pipeline bursts, valve leaks, and distribution pressure repairs.',
    slaHours: 12,
    categories: ['water_leakage'],
  },
  {
    departmentId: 'electrical_maintenance',
    name: 'Electrical Maintenance Department',
    description: 'Streetlight poles, LED luminaires, timer panels, and public lighting wiring.',
    slaHours: 36,
    categories: ['streetlight'],
  },
  {
    departmentId: 'drainage',
    name: 'Drainage Department',
    description: 'Stormwater drains, sewer blockages, manhole covers, and waterlogging mitigation.',
    slaHours: 24,
    categories: ['drainage'],
  },
  {
    departmentId: 'traffic_infrastructure',
    name: 'Traffic/Civic Infrastructure Department',
    description: 'Traffic signals, road signage, medians, and pedestrian crossing safety.',
    slaHours: 24,
    categories: ['traffic_infrastructure'],
  },
  {
    departmentId: 'public_works',
    name: 'Public Works Department',
    description: 'Parks, boundary walls, bus shelters, and municipal public assets.',
    slaHours: 72,
    categories: ['public_property_damage'],
  },
  {
    departmentId: 'general_municipal',
    name: 'General Municipal Department',
    description: 'Cross-departmental civic grievances and general urban maintenance requests.',
    slaHours: 72,
    categories: ['other'],
  },
];

export const BHOPAL_CENTER = { lat: 23.2599, lng: 77.4126 };

export const BHOPAL_WARDS: BhopalWard[] = [
  { id: 'ward-45', name: 'Ward 45 · Arera Colony', areaLabel: 'Arera Colony E-4', lat: 23.2145, lng: 77.4344 },
  { id: 'ward-43', name: 'Ward 43 · MP Nagar', areaLabel: 'MP Nagar Zone II', lat: 23.2313, lng: 77.4326 },
  { id: 'ward-28', name: 'Ward 28 · TT Nagar', areaLabel: 'New Market / TT Nagar', lat: 23.2367, lng: 77.4018 },
  { id: 'ward-80', name: 'Ward 80 · Kolar Road', areaLabel: 'Kolar Road Sector B', lat: 23.1825, lng: 77.4201 },
  { id: 'ward-47', name: 'Ward 47 · Habibganj', areaLabel: 'Habibganj / Rani Kamalapati', lat: 23.2295, lng: 77.4388 },
  { id: 'ward-49', name: 'Ward 49 · Shahpura', areaLabel: 'Shahpura Lakefront', lat: 23.2041, lng: 77.4275 },
  { id: 'ward-04', name: 'Ward 04 · Bairagarh', areaLabel: 'Sant Hirdaram Nagar', lat: 23.2718, lng: 77.3396 },
  { id: 'ward-15', name: 'Ward 15 · Chowk Bazaar', areaLabel: 'Old Bhopal / Chowk', lat: 23.2572, lng: 77.4034 },
  { id: 'ward-09', name: 'Ward 09 · Kohefiza', areaLabel: 'VIP Road / Kohefiza', lat: 23.2654, lng: 77.3812 },
  { id: 'ward-60', name: 'Ward 60 · Govindpura', areaLabel: 'BHEL / Govindpura', lat: 23.2491, lng: 77.4605 },
];

export function mapCategoryToDepartment(category: ComplaintCategory): DepartmentDef {
  const found = DEPARTMENTS.find((d) => d.categories.includes(category));
  return found ?? DEPARTMENTS[DEPARTMENTS.length - 1];
}

export function getDepartmentById(departmentId: string): DepartmentDef {
  return DEPARTMENTS.find((d) => d.departmentId === departmentId) ?? DEPARTMENTS[DEPARTMENTS.length - 1];
}

export function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'with',
  'from', 'near', 'has', 'been', 'this', 'that', 'are', 'was', 'there', 'here', 'area', 'road',
]);

export function tokenizeNormalized(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

export function computeTextSimilarity(a: string, b: string): number {
  const tokensA = new Set(tokenizeNormalized(a));
  const tokensB = new Set(tokenizeNormalized(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface DuplicateCandidateMatch {
  complaint: PublicComplaintRecord;
  distanceMeters: number;
  textSimilarity: number;
  combinedScore: number;
  reasons: string[];
}

export function findPotentialDuplicates(
  candidate: {
    title: string;
    description: string;
    category: ComplaintCategory;
    lat: number;
    lng: number;
    nowMs?: number;
  },
  existingComplaints: PublicComplaintRecord[],
  options?: { maxDistanceMeters?: number; maxAgeDays?: number }
): DuplicateCandidateMatch[] {
  const maxDist = options?.maxDistanceMeters ?? 400;
  const maxAgeMs = (options?.maxAgeDays ?? 14) * 24 * 60 * 60 * 1000;
  const nowMs = candidate.nowMs ?? Date.now();
  const candidateText = `${candidate.title} ${candidate.description}`;

  const matches: DuplicateCandidateMatch[] = [];

  for (const item of existingComplaints) {
    if (item.status === 'resolved' || item.status === 'rejected_spam') continue;
    if (nowMs - item.createdAtMs > maxAgeMs) continue;

    const distanceMeters = Math.round(
      haversineDistanceMeters(candidate.lat, candidate.lng, item.lat, item.lng)
    );
    if (distanceMeters > maxDist) continue;

    const categoryMatch = item.category === candidate.category;
    const textSimilarity = Number(computeTextSimilarity(candidateText, item.title).toFixed(2));
    const proximityScore = Math.max(0, 1 - distanceMeters / maxDist);
    const combinedScore = Number(
      (
        (categoryMatch ? 0.45 : 0.1) +
        proximityScore * 0.35 +
        textSimilarity * 0.2
      ).toFixed(2)
    );

    if (combinedScore < 0.42 && !(categoryMatch && distanceMeters <= 180)) {
      continue;
    }

    const reasons: string[] = [];
    reasons.push(`${distanceMeters}m away`);
    if (categoryMatch) reasons.push(`Same category (${CATEGORY_LABELS[item.category]})`);
    if (textSimilarity >= 0.25) reasons.push(`${Math.round(textSimilarity * 100)}% keyword overlap`);

    matches.push({
      complaint: item,
      distanceMeters,
      textSimilarity,
      combinedScore,
      reasons,
    });
  }

  return matches.sort((a, b) => b.combinedScore - a.combinedScore).slice(0, 4);
}

export interface PriorityScoringInput {
  category: ComplaintCategory;
  title: string;
  description: string;
  aiSeverity?: ComplaintPriority;
  affectedEstimate?: 'low' | 'medium' | 'high';
  unresolvedHours?: number;
}

export interface PriorityScoringResult {
  priority: ComplaintPriority;
  score: number;
  reasons: string[];
}

export function calculatePriorityScore(input: PriorityScoringInput): PriorityScoringResult {
  const reasons: string[] = [];
  let score = 25;

  // 1. Category public safety baseline
  const categoryBase: Record<ComplaintCategory, number> = {
    water_leakage: 30,
    traffic_infrastructure: 28,
    drainage: 26,
    pothole: 24,
    streetlight: 20,
    garbage: 18,
    public_property_damage: 16,
    other: 12,
  };
  const catPts = categoryBase[input.category] ?? 12;
  score += catPts;
  reasons.push(`${CATEGORY_LABELS[input.category]} baseline safety weight (+${catPts})`);

  // 2. Severity keywords in citizen report
  const combined = `${input.title} ${input.description}`.toLowerCase();
  const criticalKeywords = ['burst', 'flood', 'live wire', 'electric shock', 'collapse', 'accident', 'sinkhole', 'hospital', 'school', 'highway', 'main pipe', 'overflowing sewage'];
  const highKeywords = ['deep', 'blocked', 'dark', 'broken', 'three days', 'days', 'leak', 'danger', 'risk', 'heavy traffic', 'children', 'junction'];

  const matchedCritical = criticalKeywords.filter((k) => combined.includes(k));
  const matchedHigh = highKeywords.filter((k) => combined.includes(k));

  if (matchedCritical.length > 0) {
    const pts = Math.min(28, matchedCritical.length * 14);
    score += pts;
    reasons.push(`High-risk safety indicators detected (${matchedCritical.slice(0, 2).join(', ')}) (+${pts})`);
  } else if (matchedHigh.length > 0) {
    const pts = Math.min(16, matchedHigh.length * 8);
    score += pts;
    reasons.push(`Urgency/impact indicators noted (${matchedHigh.slice(0, 2).join(', ')}) (+${pts})`);
  }

  // 3. AI visual severity advisory factor (advisory, bounded weight)
  if (input.aiSeverity) {
    const aiMap: Record<ComplaintPriority, number> = {
      critical: 18,
      high: 12,
      medium: 6,
      low: 2,
    };
    const aiPts = aiMap[input.aiSeverity];
    score += aiPts;
    reasons.push(`AI visual severity suggestion: ${PRIORITY_LABELS[input.aiSeverity]} (+${aiPts})`);
  }

  // 4. Affected population & duration
  if (input.affectedEstimate === 'high') {
    score += 12;
    reasons.push('High public footfall / arterial corridor impact (+12)');
  } else if (input.affectedEstimate === 'medium') {
    score += 6;
    reasons.push('Neighborhood-level disruption (+6)');
  }

  if (input.unresolvedHours && input.unresolvedHours > 24) {
    const agePts = Math.min(15, Math.floor((input.unresolvedHours - 24) / 24) * 5 + 5);
    score += agePts;
    reasons.push(`Unresolved for ${Math.round(input.unresolvedHours)} hours (+${agePts})`);
  }

  const clampedScore = Math.max(5, Math.min(100, Math.round(score)));
  let priority: ComplaintPriority = 'low';
  if (clampedScore >= 78) priority = 'critical';
  else if (clampedScore >= 58) priority = 'high';
  else if (clampedScore >= 38) priority = 'medium';

  return {
    priority,
    score: clampedScore,
    reasons: reasons.slice(0, 6),
  };
}

export function sanitizePublicProjection(
  c: Pick<
    FullComplaintRecord,
    | 'complaintId'
    | 'title'
    | 'category'
    | 'status'
    | 'priority'
    | 'priorityScore'
    | 'departmentId'
    | 'location'
    | 'isDemo'
    | 'createdAtMs'
    | 'updatedAtMs'
    | 'resolvedAtMs'
  >
): PublicComplaintRecord {
  // Never include citizenId, citizenName, contactPhone, private address, or private photo URLs
  const areaPart = c.location.ward.includes('·')
    ? c.location.ward.split('·')[1].trim()
    : c.location.ward;

  return {
    complaintId: c.complaintId,
    title: c.title.slice(0, 140),
    category: c.category,
    status: c.status,
    priority: c.priority,
    priorityScore: c.priorityScore,
    departmentId: c.departmentId,
    ward: c.location.ward.slice(0, 80),
    areaLabel: areaPart.slice(0, 120),
    lat: Number(c.location.lat.toFixed(4)),
    lng: Number(c.location.lng.toFixed(4)),
    isDemo: c.isDemo,
    createdAtMs: c.createdAtMs,
    updatedAtMs: c.updatedAtMs,
    ...(c.resolvedAtMs !== undefined ? { resolvedAtMs: c.resolvedAtMs } : {}),
  };
}

export interface TransparencyMetrics {
  totalComplaints: number;
  resolvedComplaints: number;
  pendingComplaints: number;
  inProgressComplaints: number;
  criticalComplaints: number;
  averageResolutionHours: number | null;
  resolutionRatePercent: number;
  byCategory: { category: ComplaintCategory; label: string; total: number; resolved: number }[];
  byDepartment: { departmentId: string; name: string; total: number; resolved: number; pending: number; avgHours: number | null }[];
}

export function computeTransparencyMetrics(records: PublicComplaintRecord[]): TransparencyMetrics {
  const activeRecords = records.filter((r) => r.status !== 'rejected_spam');
  const totalComplaints = activeRecords.length;
  const resolvedList = activeRecords.filter((r) => r.status === 'resolved');
  const resolvedComplaints = resolvedList.length;
  const inProgressComplaints = activeRecords.filter(
    (r) => r.status === 'in_progress' || r.status === 'assigned' || r.status === 'completion_requested'
  ).length;
  const pendingComplaints = activeRecords.filter((r) => r.status !== 'resolved').length;
  const criticalComplaints = activeRecords.filter(
    (r) => r.priority === 'critical' && r.status !== 'resolved'
  ).length;

  let totalHours = 0;
  let durationCount = 0;
  for (const r of resolvedList) {
    if (r.resolvedAtMs && r.resolvedAtMs >= r.createdAtMs) {
      totalHours += (r.resolvedAtMs - r.createdAtMs) / (1000 * 60 * 60);
      durationCount++;
    }
  }
  const averageResolutionHours = durationCount > 0 ? Number((totalHours / durationCount).toFixed(1)) : null;
  const resolutionRatePercent = totalComplaints > 0 ? Math.round((resolvedComplaints / totalComplaints) * 100) : 0;

  const byCategory = (Object.keys(CATEGORY_LABELS) as ComplaintCategory[]).map((category) => {
    const items = activeRecords.filter((r) => r.category === category);
    return {
      category,
      label: CATEGORY_LABELS[category],
      total: items.length,
      resolved: items.filter((r) => r.status === 'resolved').length,
    };
  }).filter((c) => c.total > 0).sort((a, b) => b.total - a.total);

  const byDepartment = DEPARTMENTS.map((dept) => {
    const items = activeRecords.filter((r) => r.departmentId === dept.departmentId);
    const resolved = items.filter((r) => r.status === 'resolved');
    let deptHours = 0;
    let deptDurCount = 0;
    for (const item of resolved) {
      if (item.resolvedAtMs && item.resolvedAtMs >= item.createdAtMs) {
        deptHours += (item.resolvedAtMs - item.createdAtMs) / (1000 * 60 * 60);
        deptDurCount++;
      }
    }
    return {
      departmentId: dept.departmentId,
      name: dept.name,
      total: items.length,
      resolved: resolved.length,
      pending: items.length - resolved.length,
      avgHours: deptDurCount > 0 ? Number((deptHours / deptDurCount).toFixed(1)) : null,
    };
  }).filter((d) => d.total > 0).sort((a, b) => b.total - a.total);

  return {
    totalComplaints,
    resolvedComplaints,
    pendingComplaints,
    inProgressComplaints,
    criticalComplaints,
    averageResolutionHours,
    resolutionRatePercent,
    byCategory,
    byDepartment,
  };
}

export interface CityHotspotSummary {
  ward: string;
  topCategory: ComplaintCategory;
  topCategoryLabel: string;
  incidentCount: number;
  unresolvedCount: number;
  lat: number;
  lng: number;
}

export interface CityIntelligenceSummary {
  sampleSize: number;
  hasSufficientData: boolean;
  minimumRequired: number;
  hotspots: CityHotspotSummary[];
  slowestDepartments: { departmentId: string; name: string; avgHours: number; slaHours: number; openCount: number }[];
  preventiveSuggestions: string[];
}

export function computeCityIntelligence(records: PublicComplaintRecord[]): CityIntelligenceSummary {
  const minimumRequired = 5;
  const activeRecords = records.filter((r) => r.status !== 'rejected_spam');
  const sampleSize = activeRecords.length;

  if (sampleSize < minimumRequired) {
    return {
      sampleSize,
      hasSufficientData: false,
      minimumRequired,
      hotspots: [],
      slowestDepartments: [],
      preventiveSuggestions: [],
    };
  }

  const wardGroups = new Map<string, PublicComplaintRecord[]>();
  for (const r of activeRecords) {
    const list = wardGroups.get(r.ward) ?? [];
    list.push(r);
    wardGroups.set(r.ward, list);
  }

  const hotspots: CityHotspotSummary[] = [];
  for (const [ward, items] of wardGroups.entries()) {
    const catCount = new Map<ComplaintCategory, number>();
    let latSum = 0;
    let lngSum = 0;
    for (const item of items) {
      catCount.set(item.category, (catCount.get(item.category) ?? 0) + 1);
      latSum += item.lat;
      lngSum += item.lng;
    }
    let topCategory: ComplaintCategory = items[0].category;
    let maxCat = 0;
    for (const [cat, cnt] of catCount.entries()) {
      if (cnt > maxCat) {
        maxCat = cnt;
        topCategory = cat;
      }
    }
    hotspots.push({
      ward,
      topCategory,
      topCategoryLabel: CATEGORY_LABELS[topCategory],
      incidentCount: items.length,
      unresolvedCount: items.filter((i) => i.status !== 'resolved').length,
      lat: Number((latSum / items.length).toFixed(4)),
      lng: Number((lngSum / items.length).toFixed(4)),
    });
  }
  hotspots.sort((a, b) => b.incidentCount - a.incidentCount);

  const metrics = computeTransparencyMetrics(activeRecords);
  const slowestDepartments = metrics.byDepartment
    .filter((d) => d.avgHours !== null || d.pending > 0)
    .map((d) => {
      const def = getDepartmentById(d.departmentId);
      return {
        departmentId: d.departmentId,
        name: d.name,
        avgHours: d.avgHours ?? def.slaHours,
        slaHours: def.slaHours,
        openCount: d.pending,
      };
    })
    .sort((a, b) => b.avgHours - a.avgHours)
    .slice(0, 4);

  const preventiveSuggestions: string[] = [];
  for (const h of hotspots.slice(0, 3)) {
    if (h.incidentCount >= 2) {
      preventiveSuggestions.push(
        `Projection based on ${h.incidentCount} historical reports in ${h.ward}: schedule preventive ${h.topCategoryLabel.toLowerCase()} inspection.`
      );
    }
  }
  if (slowestDepartments.length > 0 && slowestDepartments[0].openCount > 0) {
    preventiveSuggestions.push(
      `Resource allocation advisory: ${slowestDepartments[0].name} currently averages ${slowestDepartments[0].avgHours}h resolution with ${slowestDepartments[0].openCount} open items.`
    );
  }

  return {
    sampleSize,
    hasSufficientData: true,
    minimumRequired,
    hotspots: hotspots.slice(0, 6),
    slowestDepartments,
    preventiveSuggestions,
  };
}

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateUploadedImageMeta(mimeType: string, sizeBytes: number): { valid: boolean; error?: string } {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(mimeType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return { valid: false, error: 'Only JPEG, PNG, and WebP images are supported.' };
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_IMAGE_BYTES) {
    return { valid: false, error: 'Image size must be greater than 0 and under 5 MB.' };
  }
  return { valid: true };
}

export function isComplaintOverdue(
  complaint: { status: ComplaintStatus; targetResolutionAtMs?: number },
  nowMs: number = Date.now()
): boolean {
  if (complaint.status === 'resolved' || complaint.status === 'rejected_spam') return false;
  if (!complaint.targetResolutionAtMs) return false;
  return nowMs > complaint.targetResolutionAtMs;
}
