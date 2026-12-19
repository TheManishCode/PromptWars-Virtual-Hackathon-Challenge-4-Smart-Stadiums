"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

type Node = { id: string; label: string; kind: string; latitude: number | null; longitude: number | null; accessible: boolean; level: string | null };
type Context = { venue: { id: string; canonicalName: string; latitude: number; longitude: number; boundaryGeojson: GeoJSON.Geometry | null; imageUrl: string | null }; nodes: Node[]; indoorDataState: "surveyed" | "not-published" };
type Start = { latitude: number; longitude: number } | { nodeId: string };

/* Route Confidence copy — honest about what this venue's data actually
   supports, never a fabricated "verified by operator" claim. Keyed by the
   dataQuality the real navigation API returns (lib/server/navigation.ts). */
const CONFIDENCE_COPY: Record<string, { label: string; detail: string }> = {
  surveyed: { label: "Verified", detail: "Indoor and outdoor geometry are both surveyed for this venue." },
  hybrid: { label: "Partially verified", detail: "The outdoor leg follows real streets; part of the indoor leg is estimated, not surveyed." },
  "outdoor-only": { label: "Outdoor only", detail: "Indoor geometry hasn't been published for this venue yet — this route ends at the entrance." },
  "outdoor-plus-indoor-directions": { label: "Partially verified", detail: "The outdoor leg follows real streets; the indoor leg has directions only, no surveyed geometry." },
  "directions-only": { label: "Directions only", detail: "No mapped geometry for this leg — only turn-by-turn text is available, not a drawn path." },
};

/* Route panel needs to be reachable from the Accessibility panel's "plan a
   wheelchair route" shortcut — same module-level bridge pattern used by the
   old RouteFinderPanel this component replaces. */
let externalSetMode: ((m: string) => void) | null = null;
export function requestWheelchairRoute() {
  externalSetMode?.("wheelchair");
  document.getElementById("route-panel")?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    block: "start",
  });
}

/* Last-resort fallback so the map is never simply blank: only used when
   neither a focused fixture nor any of the 16 real WC26 venues has resolved
   in the DB yet (e.g. a fresh deployment before first enrichment completes).
   Real, public coordinates for MetLife Stadium — not fabricated data, just
   not the live-resolved answer. */
const DEMO_VENUE = { id: "demo-metlife", canonicalName: "MetLife Stadium", latitude: 40.8135, longitude: -74.0745 };

export function StadiumMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [context, setContext] = useState<Context | null>(null);
  const [start, setStart] = useState<Start | null>(null);
  const [destination, setDestination] = useState<string>("");
  const [mode, setMode] = useState("fastest");
  const [steps, setSteps] = useState<{ instruction: string; distanceM: number; indoor: boolean }[]>([]);
  const [status, setStatus] = useState("Finding the current venue…");
  const [quality, setQuality] = useState("");
  const [demoFallback, setDemoFallback] = useState(false);

  useEffect(() => {
    externalSetMode = setMode;
    return () => {
      externalSetMode = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const focusResponse = await fetch("/api/focus");
        const focus = await focusResponse.json();
        let venueId = focus.primary?.venue?.id as string | undefined;
        if (!venueId) {
          // No fixture currently in focus — fall back to any of the 16 real
          // World Cup venues already resolved in the DB (this also kicks off
          // background enrichment for whichever aren't resolved yet).
          const venuesResponse = await fetch("/api/navigation/venues");
          const venuesData = await venuesResponse.json();
          venueId = venuesData.venues?.[0]?.id as string | undefined;
        }
        if (!venueId) {
          // Last resort: nothing has resolved yet (fresh deployment, DB not
          // seeded, or both lookups failed) — show a real venue's location
          // so the map isn't simply blank, and say plainly that it's a demo.
          if (!cancelled) {
            setContext({ venue: { id: DEMO_VENUE.id, canonicalName: DEMO_VENUE.canonicalName, latitude: DEMO_VENUE.latitude, longitude: DEMO_VENUE.longitude, boundaryGeojson: null, imageUrl: null }, nodes: [], indoorDataState: "not-published" });
            setDemoFallback(true);
            setStatus("Showing a demo venue — live venue data hasn't resolved yet. Routing is unavailable until it does.");
          }
          return;
        }
        const response = await fetch(`/api/navigation/context?venueId=${encodeURIComponent(venueId)}`);
        if (!response.ok) throw new Error("Venue navigation data is unavailable");
        const data = await response.json() as Context;
        if (!cancelled) {
          setContext(data);
          setDestination(data.nodes.find((node) => node.kind === "entrance")?.id ?? "");
          setStatus(data.indoorDataState === "surveyed" ? "Tap the map or use your location, then choose a destination." : "Outdoor routing is ready. Indoor paths appear after the venue publishes a surveyed graph.");
        }
      } catch (error) { if (!cancelled) setStatus(error instanceof Error ? error.message : "Map unavailable"); }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!context || !containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({ container: containerRef.current, style: "https://tiles.openfreemap.org/styles/positron", center: [context.venue.longitude, context.venue.latitude], zoom: 16.4, maxZoom: 20, attributionControl: {} });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.on("load", () => {
      map.addSource("stadium-radius", { type: "geojson", data: circle(context.venue.longitude, context.venue.latitude, 500) });
      map.addLayer({ id: "stadium-radius-fill", type: "fill", source: "stadium-radius", paint: { "fill-color": "#c8f03f", "fill-opacity": 0.04 } });
      map.addLayer({ id: "stadium-radius-line", type: "line", source: "stadium-radius", paint: { "line-color": "#70891f", "line-dasharray": [3, 3], "line-width": 1.5 } });
      if (context.venue.boundaryGeojson) {
        map.addSource("venue-boundary", { type: "geojson", data: { type: "Feature", properties: {}, geometry: context.venue.boundaryGeojson } });
        map.addLayer({ id: "venue-boundary", type: "line", source: "venue-boundary", paint: { "line-color": "#b2d936", "line-width": 3 } });
      }
      const points = context.nodes.filter((node) => node.latitude != null && node.longitude != null).map((node) => ({ type: "Feature" as const, properties: { id: node.id, label: node.label, kind: node.kind, accessible: node.accessible }, geometry: { type: "Point" as const, coordinates: [node.longitude!, node.latitude!] } }));
      map.addSource("venue-points", { type: "geojson", data: { type: "FeatureCollection", features: points } });
      map.addLayer({ id: "venue-points", type: "circle", source: "venue-points", paint: { "circle-radius": ["case", ["==", ["get", "kind"], "entrance"], 7, 5], "circle-color": ["case", ["get", "accessible"], "#37a873", "#e8b33c"], "circle-stroke-width": 2, "circle-stroke-color": "#ffffff" } });
      map.addSource("active-route", { type: "geojson", data: emptyLine() });
      map.addLayer({ id: "active-route-halo", type: "line", source: "active-route", paint: { "line-color": "#ffffff", "line-width": 8, "line-opacity": 0.85 } });
      map.addLayer({ id: "active-route", type: "line", source: "active-route", paint: { "line-color": "#2375e1", "line-width": 5 } });
      map.resize();
    });
    map.on("click", (event) => { setStart({ latitude: event.lngLat.lat, longitude: event.lngLat.lng }); setStatus("Start point set from the map."); });
    // The map is created as soon as `context` resolves, but the grid cell it
    // lives in keeps growing afterwards (the 3D scene, fonts and the taller
    // control column all settle later). MapLibre caches the container size at
    // init and won't repaint into new space on its own, so without this the
    // canvas stays stuck at its initial (short) height and most of the panel
    // renders black. Re-sizing on every container resize keeps it filled.
    const container = containerRef.current;
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(container);
    return () => { resizeObserver.disconnect(); map.remove(); mapRef.current = null; };
  }, [context]);

  const useLocation = useCallback(() => {
    if (!navigator.geolocation) { setStatus("Location is not supported. Tap your start point on the map."); return; }
    setStatus("Requesting your location…");
    navigator.geolocation.getCurrentPosition(
      (position) => { const point = { latitude: position.coords.latitude, longitude: position.coords.longitude }; setStart(point); setStatus(`Location set (accuracy about ${Math.round(position.coords.accuracy)} m).`); mapRef.current?.flyTo({ center: [point.longitude, point.latitude], zoom: 17 }); },
      () => setStatus("Location permission was not granted. Tap your start point on the map."),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 },
    );
  }, []);

  async function findRoute() {
    if (!context || !start) { setStatus("Set a start point first."); return; }
    setStatus("Calculating a walkable route…"); setSteps([]);
    try {
      const response = await fetch("/api/navigation/route", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ venueId: context.venue.id, from: start, toNodeId: destination || null, mode }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Route unavailable");
      setSteps(data.steps ?? []); setQuality(data.dataQuality ?? ""); setStatus(`${Math.round(data.distanceM)} m · about ${Math.max(1, Math.round((data.durationSeconds || data.distanceM / 1.3) / 60))} min`);
      const source = mapRef.current?.getSource("active-route") as GeoJSONSource | undefined;
      source?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: data.coordinates } });
      if (data.coordinates?.length > 1) { const bounds = data.coordinates.reduce((box: maplibregl.LngLatBounds, coordinate: [number, number]) => box.extend(coordinate), new maplibregl.LngLatBounds(data.coordinates[0], data.coordinates[0])); mapRef.current?.fitBounds(bounds, { padding: 70, maxZoom: 18 }); }
    } catch (error) { setStatus(error instanceof Error ? error.message : "Route unavailable"); setQuality(""); }
  }

  return (
    <div className="console overflow-hidden" id="route-panel">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* The map div carries its OWN definite height (h-[440px]/lg:h-[620px])
            rather than inheriting it via `absolute inset-0` from the grid cell.
            The grid stretch left the cell at 0px height at MapLibre init time,
            so the canvas got stuck short and the panel rendered black. A
            self-contained height means MapLibre reads a real size immediately. */}
        <div className="relative bg-surface-2"><div ref={containerRef} className="h-[440px] w-full lg:h-[620px]" aria-label="Interactive stadium and surrounding walking map" />{!context && <div className="absolute inset-0 grid place-items-center p-8 text-center text-muted">{status}</div>}<span className="absolute bottom-3 left-3 z-10 rounded bg-white/95 px-2 py-1 font-mono text-[10px] text-black">500 m venue approach zone</span></div>
        <aside className="flex flex-col border-t border-line bg-surface p-5 lg:border-l lg:border-t-0">
          <span className="agent-tag self-start">Verified wayfinding</span><h3 className="display mt-3 text-3xl">{context?.venue.canonicalName ?? "Venue map"}</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">Real OSM streets are routed by Valhalla. Indoor lines are shown only when the organizer publishes a surveyed venue graph.</p>
          {demoFallback && (
            <div className="mt-3 rounded border border-z-elevated/50 bg-z-elevated/10 p-3 text-[12.5px] leading-relaxed text-z-elevated" role="status">
              Demo venue — live venue data for this deployment hasn&apos;t resolved yet. Routing is disabled until it does; this map is for orientation only.
            </div>
          )}
          <div className="mt-5 grid gap-3">
            <button className="btn btn-ghost" type="button" onClick={useLocation}>Use my location</button>
            <label className="text-[12px] font-semibold" htmlFor="map-start">Or start inside</label>
            <select id="map-start" className="field" value={"nodeId" in (start ?? {}) ? (start as { nodeId: string }).nodeId : ""} onChange={(event) => setStart(event.target.value ? { nodeId: event.target.value } : null)}><option value="">Tap map / current location</option>{context?.nodes.map((node) => <option key={node.id} value={node.id}>{node.label}{node.level ? ` · ${node.level}` : ""}</option>)}</select>
            <label className="text-[12px] font-semibold" htmlFor="map-destination">Destination</label>
            <select id="map-destination" className="field" value={destination} onChange={(event) => setDestination(event.target.value)}><option value="">Venue entrance</option>{context?.nodes.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}</select>
            <label className="text-[12px] font-semibold" htmlFor="map-mode">Route preference</label>
            <select id="map-mode" className="field" value={mode} onChange={(event) => setMode(event.target.value)}><option value="fastest">Fastest walk</option><option value="wheelchair">Step-free / wheelchair</option><option value="least-crowded">Least crowded</option></select>
            <button className="btn btn-volt" type="button" onClick={findRoute} disabled={!context || demoFallback} title={demoFallback ? "Routing needs a resolved venue" : undefined}>Find route</button>
          </div>
          <p className="mt-4 text-[13px] text-muted" role="status" aria-live="polite">{status}</p>
          {quality && (
            <div className="mt-3 rounded border border-line-soft bg-surface-2/70 p-3 text-[12.5px] leading-relaxed">
              <span className="font-mono text-[10px] uppercase tracking-wide text-volt">
                Route confidence: {CONFIDENCE_COPY[quality]?.label ?? quality}
              </span>
              <p className="m-0 mt-1 text-muted">{CONFIDENCE_COPY[quality]?.detail ?? "Confidence data unavailable for this route."}</p>
            </div>
          )}
          {steps.length > 0 && <ol className="mt-4 max-h-56 space-y-2 overflow-auto border-t border-line pt-4 pl-5 text-[13px]">{steps.map((step, index) => <li key={`${step.instruction}-${index}`}>{step.instruction} <span className="text-muted">· {Math.round(step.distanceM)} m · {step.indoor ? "inside" : "outside"}</span></li>)}</ol>}
        </aside>
      </div>
    </div>
  );
}

function emptyLine(): GeoJSON.Feature<GeoJSON.LineString> { return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [] } }; }
function circle(lon: number, lat: number, radiusM: number): GeoJSON.Feature<GeoJSON.Polygon> { const points: [number, number][] = []; const latScale = radiusM / 111_320; const lonScale = radiusM / (111_320 * Math.cos(lat * Math.PI / 180)); for (let i = 0; i <= 64; i++) { const angle = i / 64 * Math.PI * 2; points.push([lon + Math.cos(angle) * lonScale, lat + Math.sin(angle) * latScale]); } return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [points] } }; }
