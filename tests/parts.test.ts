import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { Part, mergeParts, movePart, partGeometry, vertexNormals } from '../src/render/parts';

/** A squashed ball, as a Three.js geometry and as a part. */
function ball(around: number, down: number): [THREE.BufferGeometry, Part] {
  const geom = new THREE.SphereGeometry(1.3, around, down).scale(1, 0.6, 1.1);
  geom.deleteAttribute('uv');
  const position = (geom.attributes.position.array as Float32Array).slice();
  const color = Float32Array.from(position, (v) => v * 0.5 + 0.5);
  geom.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geom.computeVertexNormals();
  const index = geom.index!.array;
  return [geom, { position, normal: vertexNormals(position, index), color, index }];
}

describe('scenery parts', () => {
  it("come out exactly as Three.js's own geometries do, to the last bit", () => {
    const pairs = [ball(14, 9), ball(8, 5)];
    const moves = [new THREE.Matrix4().makeScale(0.27, 0.27, 0.27), new THREE.Matrix4().makeRotationY(37), new THREE.Matrix4().makeTranslation(-7.5, 3.1, 0.2)];
    for (const [geom, part] of pairs) {
      for (const m of moves) {
        geom.applyMatrix4(m);
        movePart(part, m);
      }
    }
    const theirs = mergeGeometries(pairs.map(([geom]) => geom))!;
    const ours = partGeometry(mergeParts(pairs.map(([, part]) => part)));
    for (const name of ['position', 'normal', 'color']) expect(ours.attributes[name].array).toEqual(theirs.attributes[name].array);
    expect(ours.index!.array).toEqual(theirs.index!.array);
  });
});
