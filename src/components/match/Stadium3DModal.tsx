import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Eye, Layers, RotateCcw, X } from 'lucide-react';
import type { BallEvent, Scorecard } from '../../types';
import type { ThemeMode } from '../../hooks/useTheme';
import { BallChip } from './BallChip';

interface Stadium3DModalProps {
  open: boolean;
  onClose: () => void;
  scorecard: Scorecard;
  balls: BallEvent[];
  theme?: ThemeMode;
}

type CameraPreset = 'broadcast' | 'aerial' | 'crease' | 'bowler';

interface ProjectedLabel {
  id: string;
  text: string;
  sub?: string;
  x: number;
  y: number;
  visible: boolean;
  tone: 'batter' | 'nonstriker' | 'bowler' | 'landing';
}

const ZONE_ANGLES_DEG: Record<string, number> = {
  'straight down the ground': 180,
  'over long-on': 148,
  'deep mid-wicket': 112,
  'square leg': 80,
  'fine leg': 34,
  'third man': 326,
  'backward point': 278,
  'extra cover': 224,
};

const FIELD_POSITIONS: Array<{ id: string; label: string; x: number; z: number; isWK?: boolean }> = [
  { id: 'wk', label: 'WK', x: 0, z: -13.4, isWK: true },
  { id: 'slip', label: 'Slip', x: -5.4, z: -14.2 },
  { id: 'point', label: 'Point', x: -18.5, z: -4.2 },
  { id: 'cover', label: 'Cover', x: -20.5, z: 12 },
  { id: 'midoff', label: 'Mid-off', x: -9.5, z: 22.5 },
  { id: 'midon', label: 'Mid-on', x: 9.5, z: 22.5 },
  { id: 'midwkt', label: 'Mid-wkt', x: 20.5, z: 8 },
  { id: 'sqleg', label: 'Sq leg', x: 17.5, z: -5.2 },
  { id: 'fineleg', label: 'Fine leg', x: 14, z: -25.5 },
  { id: 'longon', label: 'Long-on', x: 19, z: 33.5 },
];

const GROUND_RADIUS = 44;
const PITCH_HALF_LEN = 9.2;
const STRIKER_POS = new THREE.Vector3(0.45, 0, -8.2);
const NON_STRIKER_POS = new THREE.Vector3(1.15, 0, 7.6);
const BOWLER_BASE_POS = new THREE.Vector3(-0.65, 0, 15.2);

function getTeamJerseyColor(code?: string, isBatting = false): number {
  const c = (code || '').toUpperCase();
  if (c === 'IND') return 0x1d4ed8; // Royal India blue
  if (c === 'AUS') return 0xd4a017; // Australia gold
  if (c === 'ENG') return 0xb91c1c; // England red
  return isBatting ? 0x0b5d44 : 0xc9a44c;
}

function getShotEndpoint(ball: BallEvent): THREE.Vector3 {
  const baseDeg = ZONE_ANGLES_DEG[ball.shotZone || ''] ?? 170;
  const jitter = ((ball.seq * 13) % 14) - 7;
  const rad = ((baseDeg + jitter) * Math.PI) / 180;

  let dist = 16;
  if (ball.runsBatter === 6) dist = 46;
  else if (ball.runsBatter === 4) dist = 39.2;
  else if (ball.runsBatter === 3) dist = 30.5;
  else if (ball.runsBatter === 2) dist = 24;
  else if (ball.runsBatter === 1) dist = 17.5;
  else if (ball.isWicket) dist = 12;
  else dist = 7;

  return new THREE.Vector3(
    Math.sin(rad) * dist,
    ball.runsBatter === 6 ? 2.8 : 0.45,
    -Math.cos(rad) * dist
  );
}

function getArcHeight(ball: BallEvent): number {
  if (ball.runsBatter === 6) return 20.5;
  if (ball.runsBatter === 4) return 3.4;
  if (ball.isWicket) return 7.8;
  if (ball.runsBatter >= 2) return 4.6;
  return 2.2;
}

function getArcColor(ball: BallEvent): number {
  if (ball.isWicket) return 0xc81e3f;
  if (ball.runsBatter === 6) return 0xe5bc4c;
  if (ball.runsBatter === 4) return 0xf6f3ec;
  return 0xb7d9c4;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  broadcast: { pos: [28, 25, 48], target: [0, 2, 1] },
  aerial: { pos: [0, 74, 6], target: [0, 0, 0] },
  crease: { pos: [-3.8, 4.6, -21], target: [0, 2.2, 11] },
  bowler: { pos: [-1.4, 5.2, 26], target: [0.3, 1.8, -8] },
};

// Procedural texture: tiered stadium seating with realistic crowd flecks & aisles
function createSeatingTexture(tierSeed = 0): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Base concrete step tone
  ctx.fillStyle = tierSeed === 0 ? '#153b2e' : '#1b3545';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const rows = 10;
  const rowH = canvas.height / rows;
  const crowdPalette = [
    '#e8e2d3', '#1e4d8c', '#c9a44c', '#b45309', '#9e222b',
    '#f3efe6', '#26634b', '#3b5b7a', '#d6cfc0', '#112240',
  ];

  // Deterministic pseudo-random so texture is crisp & flicker-free
  let seed = 1337 + tierSeed * 97;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    // Step shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(0, y, canvas.width, 4);
    // Concrete riser
    ctx.fillStyle = 'rgba(235,230,218,0.16)';
    ctx.fillRect(0, y + 4, canvas.width, 2);

    // Individual seats / spectators
    for (let x = 0; x < canvas.width; x += 9) {
      // Periodic vertical stone aisles
      if (x % 128 < 12) {
        ctx.fillStyle = '#c8c0ad';
        ctx.fillRect(x, y + 2, 9, rowH - 2);
        continue;
      }
      const occupied = rand() > 0.24;
      if (occupied) {
        ctx.fillStyle = crowdPalette[Math.floor(rand() * crowdPalette.length)];
        ctx.fillRect(x + 1, y + 7, 7, rowH - 10);
        // Tiny head fleck
        ctx.fillStyle = rand() > 0.4 ? '#d4a373' : '#7f5539';
        ctx.beginPath();
        ctx.arc(x + 4.5, y + 6.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = tierSeed === 0 ? '#1b4f3d' : '#24475a';
        ctx.fillRect(x + 1, y + 9, 7, rowH - 11);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural texture: heritage perimeter advertising ribbon
function createPerimeterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0b3d2e';
  ctx.fillRect(0, 0, 1024, 64);

  // Brass top/bottom trim
  ctx.fillStyle = '#c9a44c';
  ctx.fillRect(0, 0, 1024, 4);
  ctx.fillRect(0, 60, 1024, 4);

  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f6f3ec' : '#e6cf8e';
    ctx.fillText('KRIKBUZZ  •  LIVE MATCH CENTRE', i * 256 + 128, 32);
    ctx.fillStyle = 'rgba(201,164,76,0.4)';
    ctx.fillRect(i * 256, 12, 2, 40);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural dynamic scoreboard screen texture
function drawScoreboardCanvas(ctx: CanvasRenderingContext2D, sc: Scorecard) {
  ctx.fillStyle = '#0b2219';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#c9a44c';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = '#c9a44c';
  ctx.font = '600 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${sc.teamA.code}  vs  ${sc.teamB.code}  •  ${sc.format}`, 256, 48);

  const activeInn = sc.innings[sc.activeInnings - 1];
  ctx.fillStyle = '#f6f3ec';
  ctx.font = 'bold 76px Georgia, serif';
  ctx.fillText(`${activeInn.battingTeam.code} ${sc.runs}/${sc.wickets}`, 256, 136);

  ctx.fillStyle = '#e6cf8e';
  ctx.font = '600 28px monospace';
  ctx.fillText(`${sc.overs} OV   •   RR ${sc.runRate.toFixed(2)}`, 256, 188);

  ctx.fillStyle = 'rgba(246,243,236,0.75)';
  ctx.font = '500 17px sans-serif';
  ctx.fillText(sc.statusText.slice(0, 44), 256, 224);
}

interface CricketerRig {
  group: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  batPivot?: THREE.Group;
}

// Articulated stylized 3D humanoid cricket player
function buildCricketer(options: {
  role: 'batter' | 'nonstriker' | 'bowler' | 'keeper' | 'fielder' | 'umpire';
  jerseyColor: number;
  trouserColor: number;
  skinColor?: number;
  helmetColor?: number;
}): CricketerRig {
  const { role, jerseyColor, trouserColor, skinColor = 0xc68652, helmetColor = 0x112240 } = options;
  const g = new THREE.Group();

  const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.65 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: trouserColor, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.6 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.45 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf9fafb, roughness: 0.5 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.35, metalness: 0.25 });
  const willowMat = new THREE.MeshStandardMaterial({ color: 0xd9b37c, roughness: 0.6 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 });

  const isKeeper = role === 'keeper';
  const crouch = isKeeper ? -0.35 : 0;

  // Legs
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 1.05, 8), trouserMat);
    leg.position.set(side * 0.21, 0.62 + crouch * 0.4, 0);
    if (isKeeper) {
      leg.rotation.x = 0.42;
      leg.position.z = 0.15;
    } else if (role === 'bowler') {
      leg.rotation.x = side === 1 ? -0.38 : 0.32;
    }
    leg.castShadow = true;
    g.add(leg);

    // Shoes
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.38), shoeMat);
    shoe.position.set(side * 0.21, 0.08, role === 'bowler' ? (side === 1 ? 0.22 : -0.18) : 0.08);
    shoe.castShadow = true;
    g.add(shoe);

    // White batting/keeper leg pads
    if (role === 'batter' || role === 'nonstriker' || role === 'keeper') {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.16), padMat);
      pad.position.set(side * 0.21, 0.48 + crouch * 0.4, isKeeper ? 0.26 : 0.14);
      pad.castShadow = true;
      g.add(pad);
    }
  }

  // Torso (Jersey)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.29, 0.92, 10), jerseyMat);
  torso.position.set(0, 1.52 + crouch, 0);
  if (isKeeper) torso.rotation.x = 0.35;
  torso.castShadow = true;
  g.add(torso);

  // Shoulders cap
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.2, 0.36), jerseyMat);
  shoulders.position.set(0, 1.9 + crouch, isKeeper ? 0.12 : 0);
  shoulders.castShadow = true;
  g.add(shoulders);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 14), skinMat);
  head.position.set(0, 2.26 + crouch, isKeeper ? 0.2 : 0);
  head.castShadow = true;
  g.add(head);

  // Helmet / Cap / Umpire Sun Hat
  if (role === 'batter' || role === 'nonstriker') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat
    );
    dome.position.set(0, 2.28 + crouch, 0);
    g.add(dome);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.24), helmetMat);
    visor.position.set(0, 2.25 + crouch, 0.22);
    g.add(visor);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.04), new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.7, roughness: 0.3 }));
    grille.position.set(0, 2.13 + crouch, 0.26);
    g.add(grille);
  } else if (role === 'umpire') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.04, 16), padMat);
    brim.position.set(0, 2.42, 0);
    g.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.18, 14), padMat);
    crown.position.set(0, 2.52, 0);
    g.add(crown);
  } else {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      helmetMat
    );
    cap.position.set(0, 2.29 + crouch, isKeeper ? 0.2 : 0);
    g.add(cap);
    const peak = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.2), helmetMat);
    peak.position.set(0, 2.29 + crouch, (isKeeper ? 0.2 : 0) + 0.2);
    g.add(peak);
  }

  // Arms
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.46, 1.88 + crouch, isKeeper ? 0.12 : 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.72, 8), jerseyMat);
    upper.position.y = -0.34;
    upper.castShadow = true;
    pivot.add(upper);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(role === 'batter' || role === 'nonstriker' || role === 'keeper' ? 0.12 : 0.095, 10, 10),
      role === 'batter' || role === 'nonstriker' || role === 'keeper' ? padMat : skinMat
    );
    hand.position.y = -0.7;
    pivot.add(hand);
    g.add(pivot);
    return pivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  let batPivot: THREE.Group | undefined;

  if (role === 'batter' || role === 'nonstriker') {
    batPivot = new THREE.Group();
    batPivot.position.set(0, -0.68, 0.1);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.48, 8), gripMat);
    handle.position.y = -0.22;
    batPivot.add(handle);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.92, 0.075), willowMat);
    blade.position.y = -0.84;
    blade.castShadow = true;
    batPivot.add(blade);
    rightArm.add(batPivot);

    if (role === 'batter') {
      rightArm.rotation.x = -0.65;
      rightArm.rotation.z = -0.15;
      leftArm.rotation.x = -0.75;
      leftArm.rotation.z = 0.25;
      batPivot.rotation.x = 0.35;
    } else {
      rightArm.rotation.x = -0.18;
      batPivot.rotation.x = 0.18;
    }
  } else if (role === 'bowler') {
    // High bowling arm action
    rightArm.rotation.x = -2.5;
    leftArm.rotation.x = 0.55;
  } else if (role === 'keeper') {
    rightArm.rotation.x = -0.95;
    leftArm.rotation.x = -0.95;
    rightArm.rotation.z = -0.22;
    leftArm.rotation.z = 0.22;
  } else {
    rightArm.rotation.x = -0.28;
    leftArm.rotation.x = -0.28;
  }

  return { group: g, rightArm, leftArm, batPivot };
}

export const Stadium3DModal: React.FC<Stadium3DModalProps> = ({
  open,
  onClose,
  scorecard,
  balls,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const containerRef = useRef<HTMLDivElement>(null);
  const [preset, setPreset] = useState<CameraPreset>('broadcast');
  const [showTrail, setShowTrail] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [replayKey, setReplayKey] = useState(0);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [webglError, setWebglError] = useState<string | null>(null);

  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const autoOrbitRef = useRef(true);
  autoOrbitRef.current = autoOrbit;
  const shotGroupRef = useRef<THREE.Group | null>(null);
  const landingRingRef = useRef<THREE.Mesh | null>(null);
  const ballMeshRef = useRef<THREE.Mesh | null>(null);
  const strikerRigRef = useRef<CricketerRig | null>(null);
  const bowlerRigRef = useRef<CricketerRig | null>(null);
  const scoreCanvasRef = useRef<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture } | null>(null);

  const animStateRef = useRef<{
    start: number;
    activeBall: BallEvent | null;
    deliveryCurve: THREE.QuadraticBezierCurve3 | null;
    shotCurve: THREE.QuadraticBezierCurve3 | null;
  }>({
    start: performance.now(),
    activeBall: null,
    deliveryCurve: null,
    shotCurve: null,
  });

  const ballsRef = useRef(balls);
  const scorecardRef = useRef(scorecard);
  const showTrailRef = useRef(showTrail);

  ballsRef.current = balls;
  scorecardRef.current = scorecard;
  showTrailRef.current = showTrail;

  const latestBall = balls[0] || null;
  const activeBattingCode = scorecard.innings[scorecard.activeInnings - 1]?.battingTeam.code || '';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    const p = CAMERA_PRESETS[preset];
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  }, [preset]);

  // Update giant stadium scoreboard screen live as score changes
  useEffect(() => {
    if (!open || !scoreCanvasRef.current) return;
    drawScoreboardCanvas(scoreCanvasRef.current.ctx, scorecard);
    scoreCanvasRef.current.tex.needsUpdate = true;
  }, [open, scorecard.runs, scorecard.wickets, scorecard.overs, scorecard.activeInnings]);

  const rebuildTrajectories = () => {
    const group = shotGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0] as THREE.Mesh;
      group.remove(child);
      child.geometry?.dispose();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material?.dispose();
    }

    const currentBalls = ballsRef.current;
    const list = showTrailRef.current ? currentBalls.slice(0, 10) : currentBalls.slice(0, 1);
    const active = currentBalls[0] || null;

    list.forEach((b) => {
      const isLatest = b.seq === active?.seq;
      if (b.runsBatter === 0 && !b.isWicket && !isLatest) return;

      const end = getShotEndpoint(b);
      const mid = new THREE.Vector3(
        (STRIKER_POS.x + end.x) / 2,
        getArcHeight(b),
        (STRIKER_POS.z + end.z) / 2
      );
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(STRIKER_POS.x, 1.05, STRIKER_POS.z),
        mid,
        end
      );
      const geo = new THREE.TubeGeometry(curve, 40, isLatest ? 0.24 : 0.09, 8, false);
      const mat = new THREE.MeshBasicMaterial({
        color: getArcColor(b),
        transparent: true,
        opacity: isLatest ? 0.96 : 0.28,
      });
      group.add(new THREE.Mesh(geo, mat));

      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(isLatest ? 0.6 : 0.3, 14, 14),
        new THREE.MeshStandardMaterial({
          color: getArcColor(b),
          emissive: getArcColor(b),
          emissiveIntensity: isLatest ? 0.6 : 0.2,
          roughness: 0.3,
        })
      );
      marker.position.set(end.x, Math.max(0.4, end.y), end.z);
      group.add(marker);

      if (isLatest) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.1, 1.85, 32),
          new THREE.MeshBasicMaterial({
            color: getArcColor(b),
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(end.x, 0.25, end.z);
        group.add(ring);
        landingRingRef.current = ring;
      }
    });

    if (active) {
      const deliveryCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(BOWLER_BASE_POS.x, 2.35, 11.2),
        new THREE.Vector3(-0.2, 2.6, 4.5),
        new THREE.Vector3(0.08, 0.2, -2.5)
      );
      const end = getShotEndpoint(active);
      const shotCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(STRIKER_POS.x, 1.05, STRIKER_POS.z),
        new THREE.Vector3(end.x * 0.5, getArcHeight(active), (-8.2 + end.z) * 0.5),
        end
      );
      animStateRef.current = {
        start: performance.now(),
        activeBall: active,
        deliveryCurve,
        shotCurve,
      };
    }
  };

  useEffect(() => {
    if (!open) return;
    rebuildTrajectories();
  }, [open, latestBall?.seq, showTrail, replayKey]);

  useEffect(() => {
    if (!open) return;
    const container = containerRef.current;
    if (!container) return;

    setWebglError(null);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setWebglError('WebGL 3D rendering is not supported in this browser.');
      return;
    }

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 580;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? '#0B1020' : '#E2E7F5');
    scene.fog = new THREE.Fog(isDark ? '#0B1020' : '#E6E9F5', 110, 230);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 360);
    camera.position.set(...CAMERA_PRESETS.broadcast.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 10;
    controls.maxDistance = 115;
    controls.target.set(...CAMERA_PRESETS.broadcast.target);
    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
      autoOrbitRef.current = false;
      setAutoOrbit(false);
    });

    // Dynamic Daylight vs Stadium Floodlight Night atmosphere
    const hemi = new THREE.HemisphereLight(
      isDark ? 0x9eb8ff : 0xf6f9fc,
      isDark ? 0x10211c : 0x264430,
      isDark ? 0.65 : 1.05
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      isDark ? 0xdbeafe : 0xfff1d2,
      isDark ? 1.1 : 1.35
    );
    sun.position.set(42, 66, 36);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 180;
    const sd = 62;
    sun.shadow.camera.left = -sd;
    sun.shadow.camera.right = sd;
    sun.shadow.camera.top = sd;
    sun.shadow.camera.bottom = -sd;
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0xc9dff5, 0.4);
    fill.position.set(-45, 32, -35);
    scene.add(fill);

    // 1. Aerial Photorealistic Ground Turf
    const texLoader = new THREE.TextureLoader();
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x2f5f37, roughness: 0.94 });
    texLoader.load('/images/cricket-field.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      groundMat.map = tex;
      groundMat.color.setHex(0xf2efe8);
      groundMat.needsUpdate = true;
    });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(GROUND_RADIUS + 4, 84), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Outer stadium apron
    const apron = new THREE.Mesh(
      new THREE.RingGeometry(GROUND_RADIUS + 2, GROUND_RADIUS + 28, 84),
      new THREE.MeshStandardMaterial({ color: 0xc2b9a5, roughness: 0.92, side: THREE.DoubleSide })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.08;
    scene.add(apron);

    // 2. Perimeter Advertising Boards (Forest Green + Brass)
    const perimTex = createPerimeterTexture();
    const perim = new THREE.Mesh(
      new THREE.CylinderGeometry(GROUND_RADIUS - 0.8, GROUND_RADIUS - 0.8, 1.35, 84, 1, true),
      new THREE.MeshStandardMaterial({ map: perimTex, side: THREE.DoubleSide, roughness: 0.6 })
    );
    perim.position.y = 0.68;
    scene.add(perim);

    // Boundary Rope
    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(GROUND_RADIUS - 3.6, 0.28, 10, 96),
      new THREE.MeshStandardMaterial({ color: 0xf4efe3, roughness: 0.55 })
    );
    rope.rotation.x = Math.PI / 2;
    rope.position.y = 0.22;
    scene.add(rope);

    // 3. Multi-Tier Sloped Stadium Seating Bowl (LatheGeometry!)
    const seatTex1 = createSeatingTexture(0);
    const seatTex2 = createSeatingTexture(1);

    // Lower tier slope
    const lowerPts = [
      new THREE.Vector2(GROUND_RADIUS + 0.2, 1.2),
      new THREE.Vector2(GROUND_RADIUS + 9.8, 7.6),
    ];
    const lowerTier = new THREE.Mesh(
      new THREE.LatheGeometry(lowerPts, 80),
      new THREE.MeshStandardMaterial({ map: seatTex1, side: THREE.DoubleSide, roughness: 0.82 })
    );
    scene.add(lowerTier);

    // Mid executive concrete fascia / hospitality ribbon + glowing press boxes
    const fascia = new THREE.Mesh(
      new THREE.CylinderGeometry(GROUND_RADIUS + 9.9, GROUND_RADIUS + 9.9, 1.8, 80, 1, true),
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x1e293b : 0xe6dfd0,
        side: THREE.DoubleSide,
        roughness: 0.55,
      })
    );
    fascia.position.y = 8.4;
    scene.add(fascia);

    // 3D Glass Hospitality / Press Box Windows around the mid-tier
    const boxGlassMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0xfbbf24 : 0x60a5fa,
      emissive: isDark ? 0xf59e0b : 0x93c5fd,
      emissiveIntensity: isDark ? 0.65 : 0.18,
      metalness: 0.7,
      roughness: 0.15,
      transparent: true,
      opacity: isDark ? 0.85 : 0.6,
    });
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      if (Math.cos(a) < -0.94) continue; // keep gap behind sight-screen
      const win = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.15, 0.35), boxGlassMat);
      win.position.set(
        Math.sin(a) * (GROUND_RADIUS + 9.75),
        8.45,
        Math.cos(a) * (GROUND_RADIUS + 9.75)
      );
      win.rotation.y = a;
      scene.add(win);
    }

    // Glowing LED Stadium Fascia Ring (adds depth & modern broadcast polish)
    const ledRing = new THREE.Mesh(
      new THREE.TorusGeometry(GROUND_RADIUS + 9.65, 0.18, 8, 96),
      new THREE.MeshBasicMaterial({
        color: isDark ? 0x818cf8 : 0x4338ca,
      })
    );
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = 7.45;
    scene.add(ledRing);

    const upperLedRing = new THREE.Mesh(
      new THREE.TorusGeometry(GROUND_RADIUS + 18.9, 0.22, 8, 96),
      new THREE.MeshBasicMaterial({
        color: isDark ? 0x34d399 : 0x6366f1,
      })
    );
    upperLedRing.rotation.x = Math.PI / 2;
    upperLedRing.position.y = 16.5;
    scene.add(upperLedRing);

    // Upper Grandstand tier
    const upperPts = [
      new THREE.Vector2(GROUND_RADIUS + 9.6, 9.2),
      new THREE.Vector2(GROUND_RADIUS + 18.8, 16.5),
    ];
    const upperTier = new THREE.Mesh(
      new THREE.LatheGeometry(upperPts, 80),
      new THREE.MeshStandardMaterial({ map: seatTex2, side: THREE.DoubleSide, roughness: 0.82 })
    );
    scene.add(upperTier);

    // Outer stadium stone enclosure shell
    const outerWall = new THREE.Mesh(
      new THREE.CylinderGeometry(GROUND_RADIUS + 19.2, GROUND_RADIUS + 19.2, 18, 72, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xdfd8c8, side: THREE.DoubleSide, roughness: 0.8 })
    );
    outerWall.position.y = 8.8;
    scene.add(outerWall);

    // Cantilevered Stadium Roof Canopy (leaving open breeze gap behind north sight-screen)
    const canopyGeo = new THREE.RingGeometry(GROUND_RADIUS + 4.8, GROUND_RADIUS + 20.5, 72, 1, 0.28, Math.PI * 1.72);
    const canopy = new THREE.Mesh(
      canopyGeo,
      new THREE.MeshStandardMaterial({ color: 0xf4f1e8, side: THREE.DoubleSide, roughness: 0.5 })
    );
    canopy.rotation.x = -Math.PI / 2;
    canopy.rotation.z = -Math.PI * 0.36;
    canopy.position.y = 18.4;
    canopy.castShadow = true;
    scene.add(canopy);

    // Structural Roof Ribs + Exterior Steel Buttress Columns (3D silhouette depth)
    const ribMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x334155 : 0x163d30,
      roughness: 0.45,
      metalness: 0.45,
    });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.48, 2.2, 15.8), ribMat);
      rib.position.set(
        Math.sin(a) * (GROUND_RADIUS + 12.6),
        17.3,
        Math.cos(a) * (GROUND_RADIUS + 12.6)
      );
      rib.rotation.y = a;
      scene.add(rib);

      // Sloped exterior structural steel column anchoring roof canopy to ground apron
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, 19.6, 8), ribMat);
      pylon.position.set(
        Math.sin(a) * (GROUND_RADIUS + 20.4),
        9.4,
        Math.cos(a) * (GROUND_RADIUS + 20.4)
      );
      scene.add(pylon);
    }

    // 4. Giant Live Electronic Scoreboard Stand
    const scoreCanvas = document.createElement('canvas');
    scoreCanvas.width = 512;
    scoreCanvas.height = 256;
    const scoreCtx = scoreCanvas.getContext('2d')!;
    drawScoreboardCanvas(scoreCtx, scorecardRef.current);
    const scoreTex = new THREE.CanvasTexture(scoreCanvas);
    scoreTex.colorSpace = THREE.SRGBColorSpace;
    scoreCanvasRef.current = { canvas: scoreCanvas, ctx: scoreCtx, tex: scoreTex };

    const sbFrame = new THREE.Mesh(
      new THREE.BoxGeometry(20.6, 10.6, 1.5),
      new THREE.MeshStandardMaterial({ color: isDark ? 0x1e293b : 0x163d30, roughness: 0.5, metalness: 0.35 })
    );
    sbFrame.position.set(0, 15.5, -(GROUND_RADIUS + 6));
    scene.add(sbFrame);

    // Steel truss legs grounding the giant scoreboard
    for (const sx of [-7.5, 7.5]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.68, 16, 8), ribMat);
      leg.position.set(sx, 7.8, -(GROUND_RADIUS + 6.4));
      scene.add(leg);
    }

    const sbScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(18.6, 8.8),
      new THREE.MeshBasicMaterial({ map: scoreTex })
    );
    sbScreen.position.set(0, 15.5, -(GROUND_RADIUS + 5.2));
    scene.add(sbScreen);

    // 5. Classic White Sight Screens (both ends of pitch)
    const sightMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.7 });
    for (const z of [-GROUND_RADIUS + 2.2, GROUND_RADIUS - 2.2]) {
      const screen = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.6, 0.4), sightMat);
      screen.position.set(0, 2.3, z);
      scene.add(screen);
    }

    // 6. 4 Detailed Floodlight Towers
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.45 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfffdf5,
      emissive: 0xfce7a6,
      emissiveIntensity: 0.9,
    });
    for (const deg of [42, 138, 222, 318]) {
      const a = (deg * Math.PI) / 180;
      const r = GROUND_RADIUS + 18.5;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 34, 8), towerMat);
      pole.position.set(Math.sin(a) * r, 17, Math.cos(a) * r);
      scene.add(pole);

      const head = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.3, 0.9), lampMat);
      head.position.set(Math.sin(a) * r, 34.5, Math.cos(a) * r);
      head.lookAt(0, 0, 0);
      scene.add(head);

      // Soft radial-gradient floodlight glow sprite (no hard sphere edge!)
      const glowCanvas = document.createElement('canvas');
      glowCanvas.width = 128;
      glowCanvas.height = 128;
      const gctx = glowCanvas.getContext('2d')!;
      const grad = gctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      if (isDark) {
        grad.addColorStop(0, 'rgba(255, 250, 224, 0.95)');
        grad.addColorStop(0.28, 'rgba(253, 230, 138, 0.42)');
        grad.addColorStop(0.62, 'rgba(251, 191, 36, 0.12)');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      } else {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
        grad.addColorStop(0.4, 'rgba(255, 252, 235, 0.22)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 128, 128);
      const glowTex = new THREE.CanvasTexture(glowCanvas);
      const haloSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      haloSprite.scale.set(isDark ? 18 : 11, isDark ? 18 : 11, 1);
      haloSprite.position.set(Math.sin(a) * (r - 1.2), 34.4, Math.cos(a) * (r - 1.2));
      scene.add(haloSprite);
    }

    // 7. 22-Yard Clay Pitch + Stumps & Bails
    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.14, PITCH_HALF_LEN * 2),
      new THREE.MeshStandardMaterial({ color: 0xd8c39b, roughness: 0.94 })
    );
    pitch.position.y = 0.07;
    pitch.receiveShadow = true;
    scene.add(pitch);

    const stumpMat = new THREE.MeshStandardMaterial({ color: 0xead8b0, roughness: 0.55 });
    const createStumps = (z: number) => {
      const grp = new THREE.Group();
      for (const x of [-0.28, 0, 0.28]) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.45, 8), stumpMat);
        s.position.set(x, 0.78, z);
        s.castShadow = true;
        grp.add(s);
      }
      const bail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.08), stumpMat);
      bail.position.set(0, 1.54, z);
      grp.add(bail);
      scene.add(grp);
    };
    createStumps(-9.0);
    createStumps(9.0);

    // 8. Articulated 3D Cricketers! (colors strictly match active batting/bowling team)
    const sc0 = scorecardRef.current;
    const activeInn = sc0.innings[sc0.activeInnings - 1];
    const batColor = getTeamJerseyColor(activeInn.battingTeam.code, true);
    const bowlColor = getTeamJerseyColor(activeInn.bowlingTeam.code, false);

    // Ground highlight ring helper
    const addHalo = (x: number, z: number, color: number, radius = 1.25) => {
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.72, radius, 28),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(x, 0.16, z);
      scene.add(halo);
    };

    const striker = buildCricketer({
      role: 'batter',
      jerseyColor: batColor,
      trouserColor: batColor,
      helmetColor: 0x0f172a,
    });
    striker.group.position.copy(STRIKER_POS);
    striker.group.rotation.y = 0; // Facing bowler (+Z)
    scene.add(striker.group);
    strikerRigRef.current = striker;
    addHalo(STRIKER_POS.x, STRIKER_POS.z, 0x10b981, 1.35);

    const nonStriker = buildCricketer({
      role: 'nonstriker',
      jerseyColor: batColor,
      trouserColor: batColor,
      helmetColor: 0x0f172a,
    });
    nonStriker.group.position.copy(NON_STRIKER_POS);
    nonStriker.group.rotation.y = Math.PI; // Facing striker (-Z)
    scene.add(nonStriker.group);
    addHalo(NON_STRIKER_POS.x, NON_STRIKER_POS.z, 0xf6f3ec, 1.05);

    const bowler = buildCricketer({
      role: 'bowler',
      jerseyColor: bowlColor,
      trouserColor: bowlColor,
      helmetColor: bowlColor,
    });
    bowler.group.position.copy(BOWLER_BASE_POS);
    bowler.group.rotation.y = Math.PI; // Running towards batter (-Z)
    scene.add(bowler.group);
    bowlerRigRef.current = bowler;
    addHalo(BOWLER_BASE_POS.x, 12.6, 0xc9a44c, 1.35);

    // Wicketkeeper + 9 Fielders facing striker
    FIELD_POSITIONS.forEach((f) => {
      const rig = buildCricketer({
        role: f.isWK ? 'keeper' : 'fielder',
        jerseyColor: bowlColor,
        trouserColor: bowlColor,
        helmetColor: bowlColor,
      });
      rig.group.position.set(f.x, 0, f.z);
      rig.group.lookAt(STRIKER_POS.x, 0, STRIKER_POS.z);
      scene.add(rig.group);
    });

    // 2 Umpires (bowler's end + square leg)
    const ump1 = buildCricketer({ role: 'umpire', jerseyColor: 0x2563eb, trouserColor: 0x1e293b });
    ump1.group.position.set(0.15, 0, 10.6);
    ump1.group.rotation.y = Math.PI;
    scene.add(ump1.group);

    const ump2 = buildCricketer({ role: 'umpire', jerseyColor: 0x2563eb, trouserColor: 0x1e293b });
    ump2.group.position.set(12.2, 0, -8.2);
    ump2.group.lookAt(STRIKER_POS.x, 0, STRIKER_POS.z);
    scene.add(ump2.group);

    // Shot Trajectory Group
    const shotGroup = new THREE.Group();
    scene.add(shotGroup);
    shotGroupRef.current = shotGroup;

    // Animated Leather Cricket Ball
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xa61f29,
        emissive: 0x5c0e14,
        emissiveIntensity: 0.45,
        roughness: 0.25,
      })
    );
    scene.add(ballMesh);
    ballMeshRef.current = ballMesh;

    rebuildTrajectories();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 580;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Animation loop (ball flight + bowler run-up + batter swing + floating nameplates)
    const tmpVec = new THREE.Vector3();
    let frameId = 0;

    const projectPoint = (
      id: string,
      text: string,
      worldPos: THREE.Vector3,
      yOffset: number,
      tone: ProjectedLabel['tone'],
      sub?: string
    ): ProjectedLabel => {
      tmpVec.copy(worldPos);
      tmpVec.y += yOffset;
      tmpVec.project(camera);
      return {
        id,
        text,
        sub,
        x: (tmpVec.x * 0.5 + 0.5) * container.clientWidth,
        y: (-tmpVec.y * 0.5 + 0.5) * container.clientHeight,
        visible: tmpVec.z >= -1 && tmpVec.z <= 1,
        tone,
      };
    };

    const animate = () => {
      frameId = requestAnimationFrame(animate);

      if (cameraGoalRef.current) {
        camera.position.lerp(cameraGoalRef.current.pos, 0.08);
        controls.target.lerp(cameraGoalRef.current.target, 0.08);
        if (camera.position.distanceTo(cameraGoalRef.current.pos) < 0.2) {
          cameraGoalRef.current = null;
        }
      }

      controls.autoRotate = autoOrbitRef.current && !cameraGoalRef.current;
      controls.autoRotateSpeed = 0.55;
      controls.update();

      // Pulse landing target ring on the ground
      if (landingRingRef.current) {
        const pulse = 1 + Math.sin(performance.now() * 0.0055) * 0.16;
        landingRingRef.current.scale.set(pulse, pulse, 1);
      }

      // Synchronized bowler run-up, batter swing, and leather ball flight (4.4s loop)
      const st = animStateRef.current;
      const elapsed = ((performance.now() - st.start) % 4400) / 1000;

      if (bowlerRigRef.current) {
        const runT = Math.min(1, elapsed / 0.7);
        bowlerRigRef.current.group.position.z = 16.0 - runT * 4.4;
        bowlerRigRef.current.rightArm.rotation.x =
          elapsed < 0.85 ? -2.8 + (elapsed / 0.85) * 3.1 : -0.35;
      }

      if (strikerRigRef.current) {
        let swing = 0;
        if (elapsed > 1.25 && elapsed < 1.9) {
          swing = Math.sin(((elapsed - 1.25) / 0.65) * Math.PI) * 1.15;
        }
        strikerRigRef.current.rightArm.rotation.x = -0.65 - swing;
        strikerRigRef.current.leftArm.rotation.x = -0.75 - swing;
      }

      if (st.deliveryCurve && st.shotCurve && ballMeshRef.current) {
        if (elapsed < 0.6) {
          // Ball in bowler's hand during run-up
          ballMeshRef.current.position.set(
            BOWLER_BASE_POS.x,
            2.3,
            (bowlerRigRef.current?.group.position.z ?? 14) - 0.3
          );
        } else if (elapsed < 1.4) {
          const t = (elapsed - 0.6) / 0.8;
          ballMeshRef.current.position.copy(st.deliveryCurve.getPoint(t));
        } else if (elapsed < 2.75) {
          const t = (elapsed - 1.4) / 1.35;
          ballMeshRef.current.position.copy(st.shotCurve.getPoint(Math.min(1, t)));
        } else {
          ballMeshRef.current.position.copy(st.shotCurve.getPoint(1));
        }
        ballMeshRef.current.visible = true;
      } else if (ballMeshRef.current) {
        ballMeshRef.current.visible = false;
      }

      renderer.render(scene, camera);

      const sc = scorecardRef.current;
      const curBall = ballsRef.current[0];
      const batterName = curBall?.batter || sc.activeBatters[0]?.name || 'Batter';
      const nonStrikerName = curBall?.nonStriker || sc.activeBatters[1]?.name || 'Non-striker';
      const bowlerName = curBall?.bowler || sc.currentBowler.name || 'Bowler';
      const liveBowlerPos = bowlerRigRef.current?.group.position || BOWLER_BASE_POS;

      const nextLabels: ProjectedLabel[] = [
        projectPoint('striker', `${batterName}*`, STRIKER_POS, 3.3, 'batter', 'Batter'),
        projectPoint('nonstriker', nonStrikerName, NON_STRIKER_POS, 3.1, 'nonstriker'),
        projectPoint('bowler', bowlerName, liveBowlerPos, 3.3, 'bowler', 'Bowler'),
      ];

      if (curBall && (curBall.runsBatter > 0 || curBall.isWicket)) {
        const end = getShotEndpoint(curBall);
        nextLabels.push(
          projectPoint(
            'landing',
            curBall.isWicket
              ? `W • ${curBall.dismissedBatter || curBall.batter}`
              : `${curBall.eventCode} • ${curBall.shotZone || 'Shot'}`,
            end,
            1.6,
            'landing'
          )
        );
      }
      setLabels(nextLabels);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      perimTex.dispose();
      seatTex1.dispose();
      seatTex2.dispose();
      scoreTex.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      shotGroupRef.current = null;
      ballMeshRef.current = null;
      strikerRigRef.current = null;
      bowlerRigRef.current = null;
      scoreCanvasRef.current = null;
    };
  }, [open, activeBattingCode, isDark]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0B2219]/72 backdrop-blur-sm p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="3D Interactive Cricket Stadium"
    >
      <div className="relative w-full max-w-[1180px] h-[89vh] max-h-[790px] rounded-3xl overflow-hidden border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] shadow-2xl flex flex-col">
        {/* Top Broadcast Header */}
        <div className="bg-[#312E81] dark:bg-[#111525] border-b border-white/10 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-base sm:text-lg font-extrabold tracking-tight truncate">
              3D Stadium View
            </span>
            <span className="hidden sm:inline text-white/30">•</span>
            <span className="font-mono-num text-xs sm:text-sm text-indigo-200 shrink-0">
              {scorecard.runs}/{scorecard.wickets} ({scorecard.overs} ov)
            </span>
            {latestBall && (
              <BallChip eventCode={latestBall.eventCode} isWicket={latestBall.isWicket} size="sm" />
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
            aria-label="Close 3D Stadium View"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3D Canvas */}
        <div className="relative flex-1 w-full overflow-hidden">
          {webglError ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[#9E222B]">
              {webglError}
            </div>
          ) : (
            <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
          )}

          {/* Crisp Floating Nameplates */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {labels.map((lbl) => {
              if (!lbl.visible) return null;
              const style =
                lbl.tone === 'batter'
                  ? 'bg-[#0B3D2E]/95 text-[#F6F3EC] border-[#D1B262]/85'
                  : lbl.tone === 'bowler'
                    ? 'bg-[#B08D3B]/95 text-white border-[#F6F3EC]/85'
                    : lbl.tone === 'landing'
                      ? 'bg-[#112240]/92 text-[#F6F3EC] border-[#D1B262]/75'
                      : 'bg-[#F6F3EC]/92 text-[#112240] border-[#CFC6B2]';

              return (
                <div
                  key={lbl.id}
                  className={`absolute -translate-x-1/2 -translate-y-full px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap shadow-md backdrop-blur-sm flex items-center gap-1.5 ${style}`}
                  style={{ left: `${lbl.x}px`, top: `${lbl.y}px` }}
                >
                  {lbl.sub && (
                    <span className="text-[9px] uppercase tracking-wider opacity-75">
                      {lbl.sub}
                    </span>
                  )}
                  <span>{lbl.text}</span>
                </div>
              );
            })}
          </div>

          <div className="pointer-events-none absolute top-3 left-4 rounded-full bg-[#F6F3EC]/88 border border-[#D4CBB7] px-3 py-1 text-[10px] font-medium text-[#57534E] backdrop-blur-sm">
            Drag to orbit • Scroll to zoom
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="bg-[var(--kb-surface)] border-t border-[var(--kb-border)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[var(--kb-text-secondary)] min-w-0 truncate">
            {latestBall ? (
              <>
                <span className="font-bold text-[var(--kb-text)]">{latestBall.bowler}</span>
                <span className="mx-1.5 text-[var(--kb-text-muted)]">to</span>
                <span className="font-bold text-[var(--kb-indigo)]">{latestBall.batter}</span>
                <span className="mx-1.5 text-[var(--kb-text-muted)]">→</span>
                <span className="capitalize font-medium">{latestBall.shotZone || 'pitch'}</span>
              </>
            ) : (
              'Waiting for next delivery'
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setReplayKey((k) => k + 1)}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--kb-border)] bg-[var(--kb-surface-muted)] px-3 py-1.5 text-[11px] font-semibold text-[var(--kb-text)] hover:border-[#4F46E5] transition cursor-pointer"
            >
              <RotateCcw className="h-3 w-3 text-[var(--kb-indigo)]" />
              Replay
            </button>

            <button
              type="button"
              onClick={() => setShowTrail((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                showTrail
                  ? 'bg-[#4338CA] dark:bg-[#6366F1] border-transparent text-white'
                  : 'bg-[var(--kb-surface-muted)] border-[var(--kb-border)] text-[var(--kb-text-secondary)]'
              }`}
            >
              <Layers className="h-3 w-3" />
              {showTrail ? 'Last 10' : 'Last Ball'}
            </button>

            <button
              type="button"
              onClick={() => setAutoOrbit((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                autoOrbit
                  ? 'bg-[var(--kb-indigo-soft)] border-[var(--kb-indigo-border)] text-[var(--kb-indigo)]'
                  : 'bg-[var(--kb-surface-muted)] border-[var(--kb-border)] text-[var(--kb-text-secondary)]'
              }`}
              title="Toggle gentle 3D camera orbit"
            >
              {autoOrbit ? 'Orbit On' : 'Orbit Off'}
            </button>

            <div className="inline-flex items-center rounded-full border border-[var(--kb-border)] bg-[var(--kb-surface-muted)] p-0.5">
              {(
                [
                  { id: 'broadcast', label: 'Broadcast' },
                  { id: 'aerial', label: 'Aerial' },
                  { id: 'crease', label: 'Crease' },
                  { id: 'bowler', label: 'Bowler' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold transition cursor-pointer ${
                    preset === p.id
                      ? 'bg-[#4338CA] dark:bg-[#6366F1] text-white'
                      : 'text-[var(--kb-text-muted)] hover:text-[var(--kb-text)]'
                  }`}
                >
                  {p.id === 'broadcast' && <Eye className="h-2.5 w-2.5" />}
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default Stadium3DModal;
