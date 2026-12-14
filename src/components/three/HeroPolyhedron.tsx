"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createTruncatedIcosahedronData } from "./truncatedIcosahedron";

export interface HeroPolyhedronProps {
  animationsEnabled: boolean;
  theme?: "light" | "dark";
  onFaceHoverChange: (hovering: boolean) => void;
  onRoleCycle: (roleIdx: number) => void;
  onFaceClick: (section?: string) => void;
}

const LIGHT_BASE_COLOR = new THREE.Color("#0D0D0D");
const LIGHT_HOVER_COLOR = new THREE.Color("#F4382F");
const DARK_EDGE_COLOR = new THREE.Color("#A855F7");
const DARK_DOT_COLOR = new THREE.Color("#C084FC");
const DARK_HOVER_COLOR = new THREE.Color("#E879F9");

const FACE_SECTION_MAP = [
  "priorities",
  "attendance",
  "modules",
  "priorities",
  "assignments",
  "announcements",
] as const;

interface FaceCardSpec {
  bg: string;
  accent: string;
  band?: string;
  textColor: string;
  subColor: string;
  tag: string;
  title: string;
  subtitle: string;
}

const FACE_CARD_SPECS: FaceCardSpec[] = [
  {
    bg: "#0D0D0D",
    accent: "#EE3834",
    band: "#304FBB",
    textColor: "#FFFFFF",
    subColor: "#9CA3AF",
    tag: "HIGH // 18H",
    title: "PRIORITY",
    subtitle: "CS501 OS LAB",
  },
  {
    bg: "#EE3834",
    accent: "#0D0D0D",
    band: "#FA4654",
    textColor: "#FFFFFF",
    subColor: "rgba(255,255,255,0.88)",
    tag: "ALERT <75%",
    title: "68%",
    subtitle: "ATTENDANCE",
  },
  {
    bg: "#071A3B",
    accent: "#2976FC",
    band: "#0E336B",
    textColor: "#FFFFFF",
    subColor: "#6795FF",
    tag: "BLUEPRINT",
    title: "01 — 05",
    subtitle: "MODULES MAP",
  },
  {
    bg: "#FDFDFD",
    accent: "#3051A1",
    band: "#3051A1",
    textColor: "#0D0D0D",
    subColor: "#4B5563",
    tag: "CS503 DBMS",
    title: "EXAM 5D",
    subtitle: "UPCOMING TEST",
  },
  {
    bg: "#304FBB",
    accent: "#FA4654",
    band: "#1D368C",
    textColor: "#FFFFFF",
    subColor: "rgba(255,255,255,0.85)",
    tag: "DUE <48H",
    title: "02 TASKS",
    subtitle: "ASSIGNMENTS",
  },
  {
    bg: "#131313",
    accent: "#FA4654",
    band: "#242424",
    textColor: "#FFFFFF",
    subColor: "#9CA3AF",
    tag: "CAMPUS FEED",
    title: "NOTICES",
    subtitle: "FACULTY • ADMIN",
  },
];

/**
 * Generates crisp CampusOS CanvasTextures mapped onto hovered pentagon/hexagon faces.
 */
function createFaceTextures(): THREE.CanvasTexture[] {
  return FACE_CARD_SPECS.map((spec) => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");

    if (ctx) {
      ctx.fillStyle = spec.bg;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle architectural band
      if (spec.band) {
        ctx.fillStyle = spec.band;
        ctx.fillRect(0, 0, 512, 132);
        ctx.fillRect(0, 380, 512, 132);
      }

      // Geometric grid accent lines
      ctx.strokeStyle =
        spec.bg === "#FDFDFD" ? "rgba(13,13,13,0.08)" : "rgba(255,255,255,0.1)";
      ctx.lineWidth = 2;
      for (let x = 64; x < 512; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 512);
        ctx.stroke();
      }

      // Centered pill/badge inside safe inscribed polygon zone
      ctx.fillStyle = spec.accent;
      ctx.fillRect(166, 172, 180, 32);

      ctx.textAlign = "center";
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 17px monospace";
      ctx.fillText(spec.tag, 256, 194);

      ctx.fillStyle = spec.textColor;
      ctx.font = "bold 40px sans-serif";
      ctx.fillText(spec.title, 256, 258);

      ctx.fillStyle = spec.subColor;
      ctx.font = "bold 18px monospace";
      ctx.fillText(spec.subtitle, 256, 300);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  });
}

interface PolyhedronSceneProps extends HeroPolyhedronProps {
  pointerInsideRef: React.MutableRefObject<boolean>;
}

function PolyhedronMesh({
  animationsEnabled,
  theme = "light",
  onFaceHoverChange,
  onRoleCycle,
  onFaceClick,
  pointerInsideRef,
}: PolyhedronSceneProps) {
  const isDarkRef = useRef(theme === "dark");
  useEffect(() => {
    isDarkRef.current = theme === "dark";
  }, [theme]);
  const onFaceClickRef = useRef(onFaceClick);
  useEffect(() => {
    onFaceClickRef.current = onFaceClick;
  }, [onFaceClick]);
  const groupRef = useRef<THREE.Group>(null);
  const instancedVerticesRef = useRef<THREE.InstancedMesh>(null);
  const faceMeshesRef = useRef<Array<THREE.Mesh | null>>([]);
  const compactFaceMeshesRef = useRef<THREE.Mesh[]>([]);
  const faceMaterialsRef = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  // Smooth inertial angular velocity (rad/s)
  const velocityRef = useRef({ x: 0.055, y: 0.165 });
  const dragRef = useRef<{
    active: boolean;
    lastX: number;
    lastY: number;
    lastTime: number;
    movedPx: number;
  }>({
    active: false,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    movedPx: 0,
  });

  const hoveredFaceRef = useRef<number | null>(null);
  const lastReportedHoverRef = useRef(false);
  const lastSegmentRef = useRef(0);
  const faceIntensitiesRef = useRef<Float32Array>(new Float32Array(32));
  const faceVisibilityRef = useRef<Float32Array>(new Float32Array(32));

  const data = useMemo(() => createTruncatedIcosahedronData(2.05), []);
  const textures = useMemo(() => createFaceTextures(), []);

  // Deterministic face -> texture assignment so adjacent faces show varied cards
  const faceTextureIndices = useMemo(() => {
    return data.faces.map((_, idx) => (idx * 5 + (idx >= 12 ? 1 : 0)) % textures.length);
  }, [data.faces, textures.length]);

  const vertexSphereGeo = useMemo(() => new THREE.SphereGeometry(0.032, 8, 8), []);

  // Reusable scratch math objects (zero allocations inside useFrame)
  const scratch = useMemo(
    () => ({
      dummy: new THREE.Object3D(),
      color: new THREE.Color(),
      worldNormal: new THREE.Vector3(),
      worldCenter: new THREE.Vector3(),
      viewDir: new THREE.Vector3(),
    }),
    []
  );

  // Initialize InstancedMesh positions and base colors
  useEffect(() => {
    const inst = instancedVerticesRef.current;
    if (!inst) return;
    const baseColor = isDarkRef.current ? DARK_DOT_COLOR : LIGHT_BASE_COLOR;
    data.vertices.forEach((pos, idx) => {
      scratch.dummy.position.copy(pos);
      scratch.dummy.scale.setScalar(1);
      scratch.dummy.updateMatrix();
      inst.setMatrixAt(idx, scratch.dummy.matrix);
      inst.setColorAt(idx, baseColor);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, [data.vertices, scratch.dummy]);

  useEffect(() => {
    return () => {
      data.edgesGeometry.dispose();
      data.faces.forEach((f) => f.geometry.dispose());
      textures.forEach((t) => t.dispose());
      vertexSphereGeo.dispose();
    };
  }, [data, textures, vertexSphereGeo]);

  useFrame((state, rawDelta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const delta = Math.min(rawDelta, 0.05);

    // 1. Smooth damped rotation & inertial glide
    if (!dragRef.current.active) {
      const targetIdleY = animationsEnabled ? 0.165 : 0;
      const targetIdleX = animationsEnabled ? 0.055 : 0;

      velocityRef.current.x = THREE.MathUtils.damp(
        velocityRef.current.x,
        targetIdleX,
        2.8,
        delta
      );
      velocityRef.current.y = THREE.MathUtils.damp(
        velocityRef.current.y,
        targetIdleY,
        2.8,
        delta
      );

      grp.rotation.x += velocityRef.current.x * delta;
      grp.rotation.y += velocityRef.current.y * delta;
    }

    // 2. Role tag cycle aligned to sphere rotation
    const normalizedY =
      ((grp.rotation.y % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const segment = Math.floor((normalizedY / (Math.PI * 2)) * 3) % 3;
    if (segment !== lastSegmentRef.current) {
      lastSegmentRef.current = segment;
      onRoleCycle(segment);
    }

    // 3. Compute front-facing visibility (smoothly culls back-side edges/dots) & raycast hovered face
    const faceVis = faceVisibilityRef.current;
    for (let i = 0; i < data.faces.length; i++) {
      const face = data.faces[i];
      scratch.worldNormal.copy(face.normal).applyQuaternion(grp.quaternion);
      scratch.worldCenter
        .copy(face.center)
        .applyQuaternion(grp.quaternion)
        .add(grp.position);
      scratch.viewDir
        .copy(state.camera.position)
        .sub(scratch.worldCenter)
        .normalize();
      const dot = scratch.worldNormal.dot(scratch.viewDir);
      faceVis[i] = THREE.MathUtils.smoothstep(dot, -0.06, 0.14);
    }

    let nextHovered: number | null = null;
    if (pointerInsideRef.current && !dragRef.current.active) {
      state.raycaster.setFromCamera(state.pointer, state.camera);
      if (compactFaceMeshesRef.current.length !== data.faces.length) {
        compactFaceMeshesRef.current = faceMeshesRef.current.filter(
          (m): m is THREE.Mesh => m !== null
        );
      }
      const hits = state.raycaster.intersectObjects(compactFaceMeshesRef.current, false);
      if (hits.length > 0) {
        const hitIdx = hits[0].object.userData.faceIndex as number;
        if ((faceVis[hitIdx] ?? 0) > 0.2) {
          nextHovered = hitIdx;
        }
      }
    }

    hoveredFaceRef.current = nextHovered;
    const isHovering = nextHovered !== null;
    if (isHovering !== lastReportedHoverRef.current) {
      lastReportedHoverRef.current = isHovering;
      onFaceHoverChange(isHovering);
    }

    // 4. Smoothly damp per-face hover intensities (0..1)
    const intensities = faceIntensitiesRef.current;
    for (let i = 0; i < data.faces.length; i++) {
      const target = i === nextHovered ? 1 : 0;
      const prev = intensities[i];
      const next = THREE.MathUtils.damp(prev, target, 11, delta);
      const clamped = next < 0.002 && target === 0 ? 0 : next;
      intensities[i] = clamped;

      const mat = faceMaterialsRef.current[i];
      if (mat) {
        mat.opacity = clamped * 0.96;
      }
    }

    // 5. Update edge colors/alphas & vertex colors/scales smoothly for front-shell clarity
    const isDark = isDarkRef.current;
    const edgeBaseColor = isDark ? DARK_EDGE_COLOR : LIGHT_BASE_COLOR;
    const dotBaseColor = isDark ? DARK_DOT_COLOR : LIGHT_BASE_COLOR;
    const hoverAccentColor = isDark ? DARK_HOVER_COLOR : LIGHT_HOVER_COLOR;

    const colorAttr = data.edgesGeometry.getAttribute(
      "color"
    ) as THREE.BufferAttribute;
    for (let e = 0; e < data.edges.length; e++) {
      const adj = data.edgeToFaces[e];
      const f0 = adj[0];
      const f1 = adj[1];
      const frontAlpha = Math.max(faceVis[f0] ?? 0, faceVis[f1] ?? 0);
      const intensity = Math.max(intensities[f0] ?? 0, intensities[f1] ?? 0);
      scratch.color.copy(edgeBaseColor).lerp(hoverAccentColor, intensity);
      const alpha = frontAlpha * (0.88 + intensity * 0.12);
      const base = e * 2;
      colorAttr.setXYZW(base, scratch.color.r, scratch.color.g, scratch.color.b, alpha);
      colorAttr.setXYZW(
        base + 1,
        scratch.color.r,
        scratch.color.g,
        scratch.color.b,
        alpha
      );
    }
    colorAttr.needsUpdate = true;

    const inst = instancedVerticesRef.current;
    if (inst) {
      for (let v = 0; v < data.vertices.length; v++) {
        const adjFaces = data.vertexToFaces[v];
        let intensity = 0;
        let frontScale = 0;
        for (let k = 0; k < adjFaces.length; k++) {
          const fIdx = adjFaces[k];
          const val = intensities[fIdx] ?? 0;
          if (val > intensity) intensity = val;
          const vis = faceVis[fIdx] ?? 0;
          if (vis > frontScale) frontScale = vis;
        }
        scratch.color.copy(dotBaseColor).lerp(hoverAccentColor, intensity);
        inst.setColorAt(v, scratch.color);

        scratch.dummy.position.copy(data.vertices[v]);
        scratch.dummy.scale.setScalar(frontScale * (1 + intensity * 0.28));
        scratch.dummy.updateMatrix();
        inst.setMatrixAt(v, scratch.dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }
  });

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (!dragRef.current.active || !groupRef.current) return;
      const now = performance.now();
      const dt = Math.max((now - dragRef.current.lastTime) / 1000, 0.012);
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;

      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      dragRef.current.lastTime = now;
      dragRef.current.movedPx += Math.hypot(dx, dy);

      const rotY = dx * 0.0065;
      const rotX = dy * 0.0065;
      groupRef.current.rotation.y += rotY;
      groupRef.current.rotation.x += rotX;

      velocityRef.current = {
        x: THREE.MathUtils.clamp(rotX / dt, -3.5, 3.5),
        y: THREE.MathUtils.clamp(rotY / dt, -3.5, 3.5),
      };
    };

    const handleUp = () => {
      if (!dragRef.current.active) return;
      const wasClick = dragRef.current.movedPx < 6;
      dragRef.current.active = false;
      if (wasClick && hoveredFaceRef.current !== null) {
        const texIdx = faceTextureIndices[hoveredFaceRef.current] ?? 0;
        onFaceClickRef.current(FACE_SECTION_MAP[texIdx]);
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [faceTextureIndices]);

  return (
    <group
      ref={groupRef}
      rotation={[0.25, -0.4, 0]}
      onPointerDown={(e) => {
        e.stopPropagation();
        dragRef.current = {
          active: true,
          lastX: e.clientX,
          lastY: e.clientY,
          lastTime: performance.now(),
          movedPx: 0,
        };
      }}
    >
      {/* 32 interactive planar faces (12 pentagons + 20 hexagons) */}
      {data.faces.map((face, i) => (
        <mesh
          key={face.index}
          ref={(el) => {
            faceMeshesRef.current[i] = el;
          }}
          geometry={face.geometry}
          userData={{ faceIndex: i }}
          renderOrder={1}
        >
          <meshBasicMaterial
            ref={(el) => {
              faceMaterialsRef.current[i] = el;
            }}
            map={textures[faceTextureIndices[i]]}
            transparent
            opacity={0}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
            side={THREE.FrontSide}
          />
        </mesh>
      ))}

      {/* 90 clean wireframe edges (zero internal triangle lines) */}
      <lineSegments geometry={data.edgesGeometry} renderOrder={2}>
        <lineBasicMaterial vertexColors transparent />
      </lineSegments>

      {/* 60 vertex spheres with smooth color & scale highlight */}
      <instancedMesh
        ref={instancedVerticesRef}
        args={[vertexSphereGeo, undefined, data.vertices.length]}
        renderOrder={3}
      >
        <meshBasicMaterial />
      </instancedMesh>
    </group>
  );
}

export function StaticPolyhedronFallback({
  onClick,
  theme = "light",
}: {
  onClick?: () => void;
  theme?: "light" | "dark";
}) {
  const strokeColor = theme === "dark" ? "#A855F7" : "#0D0D0D";
  const dotColor = theme === "dark" ? "#C084FC" : "#0D0D0D";
  const accentColor = theme === "dark" ? "#E879F9" : "#F4382F";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open CampusOS Portal"
      className="group relative flex size-72 items-center justify-center md:size-96"
    >
      <svg viewBox="0 0 320 320" fill="none" className="size-full">
        <polygon points="160,24 265,86 285,198 205,286 115,286 35,198 55,86" stroke={strokeColor} strokeWidth="1.2" />
        <polygon points="160,64 230,115 210,210 110,210 90,115" stroke={strokeColor} strokeWidth="1" />
        <polygon points="160,92 212,130 192,196 128,196 108,130" fill={theme === "dark" ? "#3B0764" : "#304FBB"} stroke={strokeColor} strokeWidth="1.5" />
        <text x="160" y="152" textAnchor="middle" fill="#FFFFFF" fontFamily="monospace" fontWeight="bold" fontSize="13">
          PRIORITY
        </text>
        <text x="160" y="170" textAnchor="middle" fill={theme === "dark" ? "#E879F9" : "#FA4654"} fontFamily="monospace" fontWeight="bold" fontSize="11">
          ENGINE V1
        </text>
        <line x1="160" y1="24" x2="160" y2="64" stroke={strokeColor} strokeWidth="1" />
        <line x1="265" y1="86" x2="230" y2="115" stroke={strokeColor} strokeWidth="1" />
        <line x1="55" y1="86" x2="90" y2="115" stroke={strokeColor} strokeWidth="1" />
        <line x1="205" y1="286" x2="210" y2="210" stroke={strokeColor} strokeWidth="1" />
        <line x1="115" y1="286" x2="110" y2="210" stroke={strokeColor} strokeWidth="1" />
        <circle cx="160" cy="24" r="4" fill={dotColor} />
        <circle cx="230" cy="115" r="4.5" fill={accentColor} />
        <circle cx="90" cy="115" r="4.5" fill={accentColor} />
        <circle cx="210" cy="210" r="4" fill={dotColor} />
        <circle cx="110" cy="210" r="4" fill={dotColor} />
      </svg>
    </button>
  );
}

export default function HeroPolyhedron(props: HeroPolyhedronProps) {
  const [webglOk, setWebglOk] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerInsideRef = useRef(false);

  useEffect(() => {
    setIsMobile(window.innerWidth < 768);
    try {
      const testCanvas = document.createElement("canvas");
      const gl =
        testCanvas.getContext("webgl") ||
        testCanvas.getContext("experimental-webgl");
      if (!gl) setWebglOk(false);
    } catch {
      setWebglOk(false);
    }
  }, []);

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { rootMargin: "100px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [webglOk, isMobile, props.animationsEnabled]);

  if (!webglOk || isMobile || !props.animationsEnabled) {
    return <StaticPolyhedronFallback onClick={props.onFaceClick} theme={props.theme} />;
  }

  const shouldAnimate = inView && tabVisible;

  return (
    <div
      ref={containerRef}
      className="h-[360px] w-full max-w-[460px] cursor-grab active:cursor-grabbing md:h-[440px]"
      onPointerEnter={() => {
        pointerInsideRef.current = true;
      }}
      onPointerMove={() => {
        pointerInsideRef.current = true;
      }}
      onPointerLeave={() => {
        pointerInsideRef.current = false;
      }}
    >
      <Canvas
        frameloop={shouldAnimate ? "always" : "never"}
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 5.95], fov: 42 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "default",
        }}
      >
        <PolyhedronMesh {...props} pointerInsideRef={pointerInsideRef} />
      </Canvas>
    </div>
  );
}
