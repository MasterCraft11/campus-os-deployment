"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { createTruncatedIcosahedronData } from "./truncatedIcosahedron";

function HalfPolyhedronMesh({
  animationsEnabled,
  isDark,
}: {
  animationsEnabled: boolean;
  isDark: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(() => createTruncatedIcosahedronData(2.2), []);
  const sphereGeo = useMemo(() => new THREE.SphereGeometry(0.038, 8, 8), []);

  useEffect(() => {
    const inst = instancedRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    data.vertices.forEach((pos, idx) => {
      dummy.position.copy(pos);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
  }, [data.vertices]);

  useEffect(() => {
    return () => {
      data.edgesGeometry.dispose();
      data.faces.forEach((f) => f.geometry.dispose());
      sphereGeo.dispose();
    };
  }, [data, sphereGeo]);

  useFrame((_, rawDelta) => {
    if (!animationsEnabled || !groupRef.current) return;
    const delta = Math.min(rawDelta, 0.05);
    groupRef.current.rotation.y += delta * 0.16;
  });

  const edgeColor = isDark ? "#A855F7" : "#0D0D0D";
  const dotColor = isDark ? "#C084FC" : "#0D0D0D";

  return (
    <group ref={groupRef} position={[0, -1.65, 0]} rotation={[0.18, 0.3, 0]}>
      <lineSegments geometry={data.edgesGeometry}>
        <lineBasicMaterial color={edgeColor} transparent opacity={0.82} />
      </lineSegments>
      <instancedMesh
        ref={instancedRef}
        args={[sphereGeo, undefined, data.vertices.length]}
      >
        <meshBasicMaterial color={dotColor} />
      </instancedMesh>
    </group>
  );
}

export default function FooterPolyhedron({
  theme = "light",
}: {
  theme?: "light" | "dark";
}) {
  const { animationsEnabled } = useAppPreferences();
  const [webglOk, setWebglOk] = useState(true);
  const [hasEntered, setHasEntered] = useState(false);
  const [inView, setInView] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const hostRef = useRef<HTMLDivElement>(null);
  const isDark = theme === "dark";

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setHasEntered(true);
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setInView(entry.isIntersecting);
        if (entry.isIntersecting) {
          setHasEntered(true);
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl") || c.getContext("experimental-webgl");
      if (!gl) setWebglOk(false);
    } catch {
      setWebglOk(false);
    }
  }, []);

  const strokeColor = isDark ? "#A855F7" : "#0D0D0D";
  const dotColor = isDark ? "#C084FC" : "#0D0D0D";

  if (!webglOk || !animationsEnabled || !hasEntered) {
    return (
      <div ref={hostRef} className="flex h-44 w-full max-w-md items-center justify-center">
        <svg
          viewBox="0 0 360 160"
          fill="none"
          aria-hidden="true"
          className="h-44 w-80 opacity-85"
        >
          <polygon
            points="180,14 115,52 95,120 265,120 245,52"
            stroke={strokeColor}
            strokeWidth="1"
          />
          <line x1="180" y1="14" x2="180" y2="95" stroke={strokeColor} strokeWidth="1" />
          <line x1="115" y1="52" x2="180" y2="95" stroke={strokeColor} strokeWidth="1" />
          <line x1="245" y1="52" x2="180" y2="95" stroke={strokeColor} strokeWidth="1" />
          <circle cx="180" cy="14" r="3" fill={dotColor} />
          <circle cx="245" cy="52" r="3" fill={isDark ? "#E879F9" : "#F4382F"} />
          <circle cx="180" cy="95" r="3.5" fill={dotColor} />
        </svg>
      </div>
    );
  }

  return (
    <div ref={hostRef} className="h-44 w-full max-w-md">
      <Canvas
        frameloop={inView && tabVisible ? "always" : "never"}
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.2, 4.2], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: "default" }}
      >
        <HalfPolyhedronMesh animationsEnabled={animationsEnabled} isDark={isDark} />
      </Canvas>
    </div>
  );
}
