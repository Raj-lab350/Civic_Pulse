import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePriorityScore,
  computeCityIntelligence,
  computeTransparencyMetrics,
  findPotentialDuplicates,
  isComplaintOverdue,
  mapCategoryToDepartment,
  sanitizePublicProjection,
  validateUploadedImageMeta,
  type FullComplaintRecord,
  type PublicComplaintRecord,
} from './civicLogic';

test('mapCategoryToDepartment maps all civic categories to correct departments', () => {
  assert.equal(mapCategoryToDepartment('garbage').departmentId, 'sanitation');
  assert.equal(mapCategoryToDepartment('pothole').departmentId, 'road_maintenance');
  assert.equal(mapCategoryToDepartment('water_leakage').departmentId, 'water_supply');
  assert.equal(mapCategoryToDepartment('streetlight').departmentId, 'electrical_maintenance');
  assert.equal(mapCategoryToDepartment('drainage').departmentId, 'drainage');
  assert.equal(mapCategoryToDepartment('traffic_infrastructure').departmentId, 'traffic_infrastructure');
  assert.equal(mapCategoryToDepartment('public_property_damage').departmentId, 'public_works');
  assert.equal(mapCategoryToDepartment('other').departmentId, 'general_municipal');
});

test('calculatePriorityScore produces explainable critical vs low priority scores', () => {
  const highRisk = calculatePriorityScore({
    category: 'water_leakage',
    title: 'Main pipe burst flooding school road',
    description: 'Major pipeline burst causing flooding near hospital junction.',
    aiSeverity: 'critical',
    affectedEstimate: 'high',
    unresolvedHours: 48,
  });
  assert.equal(highRisk.priority, 'critical');
  assert.ok(highRisk.score >= 78);
  assert.ok(highRisk.reasons.length >= 2);

  const minorIssue = calculatePriorityScore({
    category: 'other',
    title: 'Loose park bench bolt',
    description: 'A single bench bolt is slightly loose in the corner.',
    affectedEstimate: 'low',
  });
  assert.equal(minorIssue.priority, 'low');
  assert.ok(minorIssue.score < 45);
});

test('findPotentialDuplicates detects nearby matching unresolved complaints and ignores resolved ones', () => {
  const now = 1_700_000_000_000;
  const existing: PublicComplaintRecord[] = [
    {
      complaintId: 'c1',
      title: 'Overflowing garbage bins at MP Nagar Zone II',
      category: 'garbage',
      status: 'submitted',
      priority: 'medium',
      priorityScore: 45,
      departmentId: 'sanitation',
      ward: 'Ward 43 · MP Nagar',
      areaLabel: 'MP Nagar Zone II',
      lat: 23.2314,
      lng: 77.4327,
      isDemo: false,
      createdAtMs: now - 3600_000,
      updatedAtMs: now - 3600_000,
    },
    {
      complaintId: 'c2',
      title: 'Overflowing garbage bins at MP Nagar Zone II',
      category: 'garbage',
      status: 'resolved',
      priority: 'medium',
      priorityScore: 45,
      departmentId: 'sanitation',
      ward: 'Ward 43 · MP Nagar',
      areaLabel: 'MP Nagar Zone II',
      lat: 23.2314,
      lng: 77.4327,
      isDemo: false,
      createdAtMs: now - 3600_000,
      updatedAtMs: now - 1000,
      resolvedAtMs: now - 1000,
    },
  ];

  const matches = findPotentialDuplicates(
    {
      title: 'Garbage bin overflow MP Nagar',
      description: 'Garbage has not been picked up in MP Nagar Zone II',
      category: 'garbage',
      lat: 23.2316,
      lng: 77.4329,
      nowMs: now,
    },
    existing
  );

  assert.equal(matches.length, 1);
  assert.equal(matches[0].complaint.complaintId, 'c1');
  assert.ok(matches[0].distanceMeters < 100);
});

test('sanitizePublicProjection strips PII and private photo URLs', () => {
  const full: FullComplaintRecord = {
    complaintId: 'comp-1',
    citizenId: 'secret-uid-123',
    citizenName: 'Aarav Sharma',
    contactPhone: '+91-9876543210',
    title: 'Broken streetlight near Arera Colony',
    description: 'Pole 14 lamp is dark near House 42.',
    category: 'streetlight',
    preferredLanguage: 'en',
    location: {
      lat: 23.2145123,
      lng: 77.4344987,
      address: 'House 42, Lane 3, Arera Colony E-4',
      ward: 'Ward 45 · Arera Colony',
    },
    imageUrl: 'https://storage.example.com/private/img.jpg',
    priority: 'medium',
    priorityScore: 45,
    priorityReasons: ['Baseline'],
    status: 'submitted',
    citizenVerification: 'pending',
    departmentId: 'electrical_maintenance',
    assignedWorkerId: 'worker-uid-9',
    assignedWorkerName: 'Ramesh Verma',
    isDemo: false,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  };

  const pub = sanitizePublicProjection(full) as unknown as Record<string, unknown>;
  assert.equal(pub.citizenId, undefined);
  assert.equal(pub.citizenName, undefined);
  assert.equal(pub.contactPhone, undefined);
  assert.equal(pub.imageUrl, undefined);
  assert.equal(pub.assignedWorkerId, undefined);
  assert.equal(pub.ward, 'Ward 45 · Arera Colony');
  assert.equal(pub.areaLabel, 'Arera Colony');
});

test('computeCityIntelligence requires >= 5 historical records before projecting hotspots', () => {
  const few: PublicComplaintRecord[] = [
    {
      complaintId: '1',
      title: 'Pothole',
      category: 'pothole',
      status: 'submitted',
      priority: 'high',
      priorityScore: 60,
      departmentId: 'road_maintenance',
      ward: 'Ward 43 · MP Nagar',
      areaLabel: 'MP Nagar',
      lat: 23.23,
      lng: 77.43,
      isDemo: true,
      createdAtMs: 1000,
      updatedAtMs: 1000,
    },
  ];
  const insufficient = computeCityIntelligence(few);
  assert.equal(insufficient.hasSufficientData, false);
  assert.equal(insufficient.hotspots.length, 0);

  const many = Array.from({ length: 6 }, (_, i) => ({
    ...few[0],
    complaintId: String(i + 1),
    status: (i < 2 ? 'resolved' : 'submitted') as 'resolved' | 'submitted',
    resolvedAtMs: i < 2 ? 1000 + 12 * 3600_000 : undefined,
  }));
  const sufficient = computeCityIntelligence(many);
  assert.equal(sufficient.hasSufficientData, true);
  assert.equal(sufficient.sampleSize, 6);
  assert.ok(sufficient.hotspots.length >= 1);

  const metrics = computeTransparencyMetrics(many);
  assert.equal(metrics.totalComplaints, 6);
  assert.equal(metrics.resolvedComplaints, 2);
  assert.equal(metrics.averageResolutionHours, 12);
});

test('validateUploadedImageMeta and isComplaintOverdue enforce constraints', () => {
  assert.equal(validateUploadedImageMeta('image/jpeg', 1024).valid, true);
  assert.equal(validateUploadedImageMeta('image/svg+xml', 1024).valid, false);
  assert.equal(validateUploadedImageMeta('image/png', 10 * 1024 * 1024).valid, false);
  assert.equal(isComplaintOverdue({ status: 'in_progress', targetResolutionAtMs: 1000 }, 2000), true);
  assert.equal(isComplaintOverdue({ status: 'resolved', targetResolutionAtMs: 1000 }, 2000), false);
});
