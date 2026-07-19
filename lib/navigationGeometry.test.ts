import test from "node:test";
import assert from "node:assert/strict";
import { exactRouteCoordinates, gateNodesFromStored } from "./navigationGeometry";

test("stored gates become validated, traceable approach destinations", () => {
  const nodes = gateNodesFromStored("venue-1", [
    { ref: "North Gate", latitude: 40.1, longitude: -74.2 },
    { ref: "Invalid", latitude: 120, longitude: 10 },
  ]);
  assert.equal(nodes.length, 1);
  assert.deepEqual(nodes[0], {
    id: "stored-gate:venue-1:0", label: "North Gate", kind: "entrance",
    latitude: 40.1, longitude: -74.2, level: null, accessible: true,
    metadata: { source: "stored-venue-gate" },
  });
});

test("route geometry follows surveyed edge polylines and reverses traversal", () => {
  const coordinates = exactRouteCoordinates(["c", "b", "a"], [
    { fromNodeId: "b", geometryGeojson: { type: "LineString", coordinates: [[1, 1], [2, 2], [3, 3]] } },
    { fromNodeId: "a", geometryGeojson: { type: "LineString", coordinates: [[0, 0], [1, 1]] } },
  ]);
  assert.deepEqual(coordinates, [[3, 3], [2, 2], [1, 1], [0, 0]]);
});

test("route geometry is unavailable when any edge lacks a surveyed line", () => {
  assert.equal(exactRouteCoordinates(["a", "b"], [{ fromNodeId: "a", geometryGeojson: null }]), null);
});
