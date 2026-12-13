import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Filter, MapPin } from 'lucide-react';
import {
  BHOPAL_CENTER,
  BHOPAL_WARDS,
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type ComplaintCategory,
  type ComplaintStatus,
  type PublicComplaintRecord,
} from '../shared/civicLogic';

interface CityMapProps {
  mode: 'view' | 'pick';
  complaints?: PublicComplaintRecord[];
  selectedLocation?: { lat: number; lng: number };
  onLocationChange?: (coords: { lat: number; lng: number; ward?: string }) => void;
  onSelectComplaint?: (complaint: PublicComplaintRecord) => void;
  heightClass?: string;
}

const CATEGORY_COLORS: Record<ComplaintCategory, string> = {
  garbage: '#0d9488',
  pothole: '#d97706',
  water_leakage: '#2563eb',
  streetlight: '#4f46e5',
  drainage: '#0891b2',
  traffic_infrastructure: '#dc2626',
  public_property_damage: '#7c3aed',
  other: '#475569',
};

const CATEGORY_GLYPHS: Record<ComplaintCategory, string> = {
  garbage: 'G',
  pothole: 'P',
  water_leakage: 'W',
  streetlight: 'L',
  drainage: 'D',
  traffic_infrastructure: 'T',
  public_property_damage: 'B',
  other: 'O',
};

export function CityMap({
  mode,
  complaints = [],
  selectedLocation,
  onLocationChange,
  onSelectComplaint,
  heightClass = 'h-[400px]',
}: CityMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const pickMarkerRef = useRef<L.Marker | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'all' | ComplaintCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unresolved' | 'resolved'>('all');
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [locating, setLocating] = useState(false);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      if (c.status === 'rejected_spam') return false;
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (statusFilter === 'unresolved' && c.status === 'resolved') return false;
      if (statusFilter === 'resolved' && c.status !== 'resolved') return false;
      return true;
    });
  }, [complaints, categoryFilter, statusFilter]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = selectedLocation?.lat ?? BHOPAL_CENTER.lat;
    const initialLng = selectedLocation?.lng ?? BHOPAL_CENTER.lng;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: mode === 'pick' ? 14 : 12,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = layerGroup;
    mapRef.current = map;

    if (mode === 'pick') {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onLocationChange?.({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      pickMarkerRef.current = null;
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update pick pin marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== 'pick' || !selectedLocation) return;

    const icon = L.divIcon({
      className: 'civicpulse-pick-pin',
      html: `<div style="width:28px;height:28px;border-radius:9999px;background:#1d63ed;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.4);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px;">+</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    if (pickMarkerRef.current) {
      pickMarkerRef.current.setLatLng([selectedLocation.lat, selectedLocation.lng]);
    } else {
      pickMarkerRef.current = L.marker([selectedLocation.lat, selectedLocation.lng], {
        icon,
        draggable: true,
      }).addTo(map);
      pickMarkerRef.current.on('dragend', () => {
        const pos = pickMarkerRef.current?.getLatLng();
        if (pos) {
          onLocationChange?.({ lat: pos.lat, lng: pos.lng });
        }
      });
    }
    map.panTo([selectedLocation.lat, selectedLocation.lng], { animate: true });
  }, [mode, selectedLocation, onLocationChange]);

  // Render public complaint markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const item of filteredComplaints) {
      const color = item.status === 'resolved' ? '#0f766e' : CATEGORY_COLORS[item.category] || '#2563eb';
      const glyph = item.status === 'resolved' ? '✓' : CATEGORY_GLYPHS[item.category] || '!';
      const borderStyle = item.status === 'resolved' ? '2px dashed #ffffff' : '2px solid #ffffff';

      const icon = L.divIcon({
        className: 'civicpulse-issue-pin',
        html: `<div title="${item.title.replace(/"/g, '&quot;')}" style="width:26px;height:26px;border-radius:8px;background:${color};border:${borderStyle};box-shadow:0 3px 10px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:700;font-size:11px;font-family:JetBrains Mono,monospace;">${glyph}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });

      const marker = L.marker([item.lat, item.lng], { icon });

      const popupEl = document.createElement('div');
      popupEl.className = 'text-xs space-y-1 min-w-[200px]';
      const titleEl = document.createElement('p');
      titleEl.className = 'font-semibold text-slate-900 text-sm';
      titleEl.textContent = item.title;
      const metaEl = document.createElement('p');
      metaEl.className = 'text-slate-600';
      metaEl.textContent = `${CATEGORY_LABELS[item.category]} · ${STATUS_LABELS[item.status as ComplaintStatus]}`;
      const locEl = document.createElement('p');
      locEl.className = 'text-slate-500';
      locEl.textContent = `${item.ward} · Priority: ${PRIORITY_LABELS[item.priority]}`;
      popupEl.appendChild(titleEl);
      popupEl.appendChild(metaEl);
      popupEl.appendChild(locEl);

      if (onSelectComplaint) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mt-1.5 px-2.5 py-1 rounded bg-blue-600 text-white text-xs font-medium';
        btn.textContent = 'View Issue Details';
        btn.onclick = () => onSelectComplaint(item);
        popupEl.appendChild(btn);
      }

      marker.bindPopup(popupEl);
      marker.addTo(layer);
    }
  }, [filteredComplaints, onSelectComplaint]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is unavailable in this browser. Pick a Bhopal ward or click the map.');
      return;
    }
    setLocating(true);
    setGpsStatus('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setGpsStatus('Current GPS location applied.');
        onLocationChange?.({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        setLocating(false);
        setGpsStatus('Location permission denied or unavailable. Select a Bhopal ward or click on the map.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {mode === 'view' ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Filter className="w-3.5 h-3.5" />
              Filters:
            </span>
            <select
              aria-label="Filter map by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | ComplaintCategory)}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800"
            >
              <option value="all">All Categories</option>
              {(Object.keys(CATEGORY_LABELS) as ComplaintCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter map by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'unresolved' | 'resolved')}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800"
            >
              <option value="all">All Statuses</option>
              <option value="unresolved">Unresolved Only</option>
              <option value="resolved">Resolved Only</option>
            </select>
            <span className="text-xs text-slate-500 tabular-nums">
              {filteredComplaints.length} mapped {filteredComplaints.length === 1 ? 'issue' : 'issues'}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 w-full justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={locating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {locating ? 'Locating...' : 'Use Current GPS Location'}
              </button>
              <select
                aria-label="Jump to Bhopal Ward"
                defaultValue=""
                onChange={(e) => {
                  const ward = BHOPAL_WARDS.find((w) => w.id === e.target.value);
                  if (ward) {
                    onLocationChange?.({ lat: ward.lat, lng: ward.lng, ward: ward.name });
                    setGpsStatus(`Centered on ${ward.name}. Click map or drag pin to fine-tune.`);
                  }
                }}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800"
              >
                <option value="" disabled>
                  Quick Jump: Bhopal Ward...
                </option>
                {BHOPAL_WARDS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            {selectedLocation && (
              <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-slate-600">
                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                {selectedLocation.lat.toFixed(4)}, {selectedLocation.lng.toFixed(4)}
              </span>
            )}
          </div>
        )}
      </div>

      {gpsStatus && <p className="text-xs text-slate-600">{gpsStatus}</p>}

      <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 bg-slate-100`}>
        <div ref={containerRef} className="w-full h-full" data-testid="bhopal-city-map" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          Map data &copy; OpenStreetMap contributors · Sanitized public coordinates only (private contact details hidden).
        </span>
        {mode === 'view' && (
          <div className="flex flex-wrap items-center gap-3">
            <span>G: Garbage</span>
            <span>P: Pothole</span>
            <span>W: Water</span>
            <span>L: Streetlight</span>
            <span>D: Drainage</span>
            <span>✓: Resolved</span>
          </div>
        )}
      </div>
    </div>
  );
}
