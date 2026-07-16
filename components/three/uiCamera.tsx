"use client";

import { useLayoutEffect } from "react";
import { invalidate, useThree } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";

/* Pins an R3F camera to CSS-pixel space: world units equal CSS pixels
   on the z = 0 plane, and the CSS perspective drei's <Html transform>
   derives from it (projectionMatrix[5] * heightHalf) comes out at
   exactly CAMERA_DIST px — 700, the perspective(700px) every tilt
   card used in the original stylesheet. */

export const CAMERA_DIST = 700;

export function UiCamera() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  useLayoutEffect(() => {
    camera.fov = (2 * Math.atan(size.height / 2 / CAMERA_DIST) * 180) / Math.PI;
    camera.near = 10;
    camera.far = 4000;
    camera.position.set(0, 0, CAMERA_DIST);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size]);
  return null;
}
