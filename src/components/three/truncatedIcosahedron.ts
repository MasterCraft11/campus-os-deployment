import * as THREE from "three";

export interface TruncatedFace {
  index: number;
  type: "pentagon" | "hexagon";
  vertexIndices: number[];
  edgeIndices: number[];
  center: THREE.Vector3;
  normal: THREE.Vector3;
  geometry: THREE.BufferGeometry;
}

export interface TruncatedIcosahedronData {
  vertices: THREE.Vector3[];
  edges: Array<[number, number]>;
  faces: TruncatedFace[];
  vertexToFaces: number[][];
  edgeToFaces: number[][];
  edgesGeometry: THREE.BufferGeometry;
}

function sortIndicesCCW(
  indices: number[],
  vertices: THREE.Vector3[],
  center: THREE.Vector3,
  normal: THREE.Vector3
): number[] {
  const refUp =
    Math.abs(normal.y) < 0.9
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0);
  const uAxis = new THREE.Vector3().crossVectors(refUp, normal).normalize();
  const vAxis = new THREE.Vector3().crossVectors(normal, uAxis).normalize();

  return [...indices].sort((a, b) => {
    const da = vertices[a].clone().sub(center);
    const db = vertices[b].clone().sub(center);
    const angA = Math.atan2(da.dot(vAxis), da.dot(uAxis));
    const angB = Math.atan2(db.dot(vAxis), db.dot(uAxis));
    return angA - angB;
  });
}

function buildFaceGeometry(
  vertexIndices: number[],
  vertices: THREE.Vector3[],
  center: THREE.Vector3,
  normal: THREE.Vector3
): THREE.BufferGeometry {
  const refUp =
    Math.abs(normal.y) < 0.9
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0);
  const uAxis = new THREE.Vector3().crossVectors(refUp, normal).normalize();
  const vAxis = new THREE.Vector3().crossVectors(normal, uAxis).normalize();

  // Slightly inset vertices toward center to prevent z-fighting with wireframe edges
  const ring = vertexIndices.map((idx) =>
    vertices[idx].clone().lerp(center, 0.004)
  );
  const maxR = Math.max(
    ...ring.map((p) => p.distanceTo(center)),
    0.001
  );

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const p1 = ring[i];
    const p2 = ring[(i + 1) % n];

    const d1 = p1.clone().sub(center);
    const d2 = p2.clone().sub(center);

    // Triangle: center -> p1 -> p2 (CCW around outward normal)
    positions.push(
      center.x,
      center.y,
      center.z,
      p1.x,
      p1.y,
      p1.z,
      p2.x,
      p2.y,
      p2.z
    );

    for (let k = 0; k < 3; k++) {
      normals.push(normal.x, normal.y, normal.z);
    }

    uvs.push(
      0.5,
      0.5,
      0.5 + d1.dot(uAxis) / (maxR * 2),
      0.5 + d1.dot(vAxis) / (maxR * 2),
      0.5 + d2.dot(uAxis) / (maxR * 2),
      0.5 + d2.dot(vAxis) / (maxR * 2)
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Generates an exact Truncated Icosahedron (12 pentagons, 20 hexagons,
 * 60 vertices, 90 edges) with zero internal triangulation lines.
 */
export function createTruncatedIcosahedronData(
  radius = 2.05
): TruncatedIcosahedronData {
  const phi = (1 + Math.sqrt(5)) / 2;

  const icoVerts: THREE.Vector3[] = [];
  for (const s1 of [-1, 1]) {
    for (const s2 of [-1, 1]) {
      icoVerts.push(new THREE.Vector3(0, s1, s2 * phi));
      icoVerts.push(new THREE.Vector3(s1, s2 * phi, 0));
      icoVerts.push(new THREE.Vector3(s2 * phi, 0, s1));
    }
  }

  // Adjacency in base icosahedron (edge length = 2.0)
  const neighbors: number[][] = Array.from({ length: 12 }, () => []);
  const edgeSet = new Set<string>();
  for (let i = 0; i < 12; i++) {
    for (let j = i + 1; j < 12; j++) {
      if (icoVerts[i].distanceTo(icoVerts[j]) < 2.5) {
        neighbors[i].push(j);
        neighbors[j].push(i);
        edgeSet.add(`${i}-${j}`);
      }
    }
  }

  // Create 60 truncated vertices P(u -> v) = (2u + v) / 3, scaled to sphere radius
  const vertices: THREE.Vector3[] = [];
  const directedMap = new Map<string, number>();

  const getTruncatedVertex = (from: number, to: number): number => {
    const key = `${from}->${to}`;
    const existing = directedMap.get(key);
    if (existing !== undefined) return existing;

    const pt = icoVerts[from]
      .clone()
      .multiplyScalar(2 / 3)
      .add(icoVerts[to].clone().multiplyScalar(1 / 3))
      .normalize()
      .multiplyScalar(radius);

    const idx = vertices.length;
    vertices.push(pt);
    directedMap.set(key, idx);
    return idx;
  };

  const rawFaces: Array<{ type: "pentagon" | "hexagon"; rawIndices: number[] }> = [];

  // 12 Pentagons (one around each icosahedron vertex)
  for (let i = 0; i < 12; i++) {
    rawFaces.push({
      type: "pentagon",
      rawIndices: neighbors[i].map((n) => getTruncatedVertex(i, n)),
    });
  }

  // 20 Hexagons (one for each icosahedron triangle)
  const hasIcoEdge = (a: number, b: number) =>
    a < b ? edgeSet.has(`${a}-${b}`) : edgeSet.has(`${b}-${a}`);

  for (let a = 0; a < 12; a++) {
    for (let b = a + 1; b < 12; b++) {
      if (!hasIcoEdge(a, b)) continue;
      for (let c = b + 1; c < 12; c++) {
        if (hasIcoEdge(b, c) && hasIcoEdge(a, c)) {
          rawFaces.push({
            type: "hexagon",
            rawIndices: [
              getTruncatedVertex(a, b),
              getTruncatedVertex(b, a),
              getTruncatedVertex(b, c),
              getTruncatedVertex(c, b),
              getTruncatedVertex(c, a),
              getTruncatedVertex(a, c),
            ],
          });
        }
      }
    }
  }

  const edges: Array<[number, number]> = [];
  const edgeIndexMap = new Map<string, number>();
  const edgeToFaces: number[][] = [];
  const vertexToFaces: number[][] = Array.from({ length: vertices.length }, () => []);

  const faces: TruncatedFace[] = rawFaces.map((rf, faceIndex) => {
    const center = rf.rawIndices
      .reduce((acc, idx) => acc.add(vertices[idx]), new THREE.Vector3())
      .divideScalar(rf.rawIndices.length);
    const normal = center.clone().normalize();
    const vertexIndices = sortIndicesCCW(rf.rawIndices, vertices, center, normal);

    const edgeIndices: number[] = [];
    for (let i = 0; i < vertexIndices.length; i++) {
      const a = vertexIndices[i];
      const b = vertexIndices[(i + 1) % vertexIndices.length];
      vertexToFaces[a].push(faceIndex);

      const minV = Math.min(a, b);
      const maxV = Math.max(a, b);
      const key = `${minV}-${maxV}`;
      let eIdx = edgeIndexMap.get(key);
      if (eIdx === undefined) {
        eIdx = edges.length;
        edges.push([minV, maxV]);
        edgeIndexMap.set(key, eIdx);
        edgeToFaces.push([]);
      }
      edgeToFaces[eIdx].push(faceIndex);
      edgeIndices.push(eIdx);
    }

    return {
      index: faceIndex,
      type: rf.type,
      vertexIndices,
      edgeIndices,
      center,
      normal,
      geometry: buildFaceGeometry(vertexIndices, vertices, center, normal),
    };
  });

  // Build single LineSegments BufferGeometry for all 90 clean edges (RGBA vertex colors)
  const edgePositions = new Float32Array(edges.length * 6);
  const edgeColors = new Float32Array(edges.length * 8);
  const baseColor = new THREE.Color("#0D0D0D");

  edges.forEach(([a, b], i) => {
    const va = vertices[a];
    const vb = vertices[b];
    const posBase = i * 6;
    edgePositions[posBase] = va.x;
    edgePositions[posBase + 1] = va.y;
    edgePositions[posBase + 2] = va.z;
    edgePositions[posBase + 3] = vb.x;
    edgePositions[posBase + 4] = vb.y;
    edgePositions[posBase + 5] = vb.z;

    const colBase = i * 8;
    edgeColors[colBase] = baseColor.r;
    edgeColors[colBase + 1] = baseColor.g;
    edgeColors[colBase + 2] = baseColor.b;
    edgeColors[colBase + 3] = 0.85;
    edgeColors[colBase + 4] = baseColor.r;
    edgeColors[colBase + 5] = baseColor.g;
    edgeColors[colBase + 6] = baseColor.b;
    edgeColors[colBase + 7] = 0.85;
  });

  const edgesGeometry = new THREE.BufferGeometry();
  edgesGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(edgePositions, 3)
  );
  edgesGeometry.setAttribute(
    "color",
    new THREE.BufferAttribute(edgeColors, 4)
  );

  return {
    vertices,
    edges,
    faces,
    vertexToFaces,
    edgeToFaces,
    edgesGeometry,
  };
}
