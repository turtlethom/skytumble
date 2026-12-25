// Turntables (Turntable Lab, 2026-12-25): the brass border round a plate, with arrows for the way it turns, and its
// turn button. The plate's own tiles are the board's, moved onto a turning pivot by world.ts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BRASS = 0xd9a441;
const DARK = 0x4a3410;
/** A plate's own floor; kept between levels. */
export const PLATE_STEEL = new THREE.MeshStandardMaterial({ color: 0xaab6c2, metalness: 0.15, roughness: 0.6 });
PLATE_STEEL.userData.keptBetweenLevels = true;
/** Half the border's outside width, just inside the plate's 3×3 so it never touches the tiles around it, and how wide it is. */
const EDGE = 1.49;
const BORDER = 0.2;

/** The square border on a plate's own edge, carried over its gaps, arrows running the plate's way. It turns with the plate. */
export function makeBorder(way: 1 | -1): THREE.Object3D {
  const group = new THREE.Group();
  const inner = EDGE - BORDER;
  const shape = new THREE.Shape([[-EDGE, -EDGE], [EDGE, -EDGE], [EDGE, EDGE], [-EDGE, EDGE]].map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes.push(new THREE.Path([[-inner, -inner], [-inner, inner], [inner, inner], [inner, -inner]].map(([x, y]) => new THREE.Vector2(x, y))));
  const frame = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
  frame.rotateX(-Math.PI / 2);
  const rail = new THREE.Mesh(frame, new THREE.MeshStandardMaterial({ color: BRASS, metalness: 0.35, roughness: 0.45 }));
  // Its top just proud of the floor, so it reads on tiles and over gaps alike.
  rail.position.y = -0.075;
  rail.receiveShadow = true;
  const heads: THREE.BufferGeometry[] = [];
  for (let side = 0; side < 4; side++) {
    for (const along of [-0.75, 0, 0.75]) {
      const head = new THREE.BufferGeometry();
      // Pointing along +x, inside the border's width; the base is notched like a chevron.
      head.setAttribute('position', new THREE.Float32BufferAttribute([0.19, 0, 0, -0.15, 0, -0.085, -0.07, 0, 0, 0.19, 0, 0, -0.07, 0, 0, -0.15, 0, 0.085], 3));
      head.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      // On the north side, clockwise from above runs east.
      if (way < 0) head.rotateY(Math.PI);
      head.translate(along, 0, -(EDGE - BORDER / 2));
      head.rotateY((side * Math.PI) / 2);
      heads.push(head);
    }
  }
  const arrows = new THREE.Mesh(mergeGeometries(heads), new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.6, side: THREE.DoubleSide }));
  arrows.position.y = 0.032;
  group.add(rail, arrows);
  return group;
}

/** A plate tile's brass underside, in place of the earth other tiles hang from: it's a machine, not ground. */
export function makeUnderside(): THREE.Object3D {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.1, 0.98), new THREE.MeshStandardMaterial({ color: BRASS, metalness: 0.35, roughness: 0.45 }));
  m.position.y = -0.23;
  return m;
}

/** The turn button: a round brass plate, a circling arrow on it running the plate's way. */
export function makeCrankButton(way: 1 | -1): THREE.Object3D {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e2b04e';
  g.fillRect(0, 0, 128, 128);
  // Drawn clockwise; mirrored for a plate that turns the other way.
  if (way < 0) {
    g.translate(128, 0);
    g.scale(-1, 1);
  }
  g.strokeStyle = g.fillStyle = '#3d2a08';
  g.lineWidth = 11;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(64, 64, 31, -Math.PI * 0.85, Math.PI * 0.55);
  g.stroke();
  const [ax, ay] = [64 + 31 * Math.cos(Math.PI * 0.55), 64 + 31 * Math.sin(Math.PI * 0.55)];
  g.beginPath();
  g.moveTo(ax - 22, ay - 3);
  g.lineTo(ax + 4, ay - 19);
  g.lineTo(ax + 4, ay + 17);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.07, 32), new THREE.MeshStandardMaterial({ color: 0x8a6420, metalness: 0.35, roughness: 0.45 }));
  base.position.y = 0.035;
  base.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.34, 32), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.073;
  group.add(base, top);
  return group;
}
