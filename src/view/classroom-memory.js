import * as THREE from 'three';
import atBoard from '../assets/classroom/blackboard.webp?inline';
import teacherCalls from '../assets/classroom/teacher-calls.webp?inline';
import sharingEarphones from '../assets/classroom/sharing-earphones.webp?inline';
import earphonesOff from '../assets/classroom/earphones-off.webp?inline';

export async function createClassroomMemory(scene, teacher) {
  const loader = new THREE.TextureLoader();
  const textures = await Promise.all(
    [atBoard, teacherCalls, sharingEarphones, earphonesOff].map(url => loader.loadAsync(url))
  );
  for (const texture of textures) texture.colorSpace = THREE.SRGBColorSpace;
  const [front, called, listening, unplugged] = textures;
  const settings = { toneMapped: false, depthWrite: false };
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ ...settings, map: front }));
  const desk = new THREE.Mesh(board.geometry, new THREE.MeshBasicMaterial({ ...settings, map: listening, transparent: true }));
  board.position.z = 5;
  desk.position.z = 5.1;
  board.renderOrder = 7;
  desk.renderOrder = 8;
  scene.add(board, desk);

  const draw = (state, aspect, crouch) => {
    // The class occupies only the memory portion of the screen. Keep both faces and the phone
    // near its centre as the live performance continues on the right.
    const ratio = 840 / 600;
    const height = Math.max(8.82, 8.82 * aspect / ratio);
    board.scale.set(height * ratio, height, 1);
    desk.scale.copy(board.scale);
    board.material.map = ['called', 'answered'].includes(state.teacherPhase) ? called : front;
    desk.material.map = state.headphonesOn ? listening : unplugged;
    teacher.visible = false;
    desk.visible = crouch > .002;
    desk.material.opacity = crouch;
    board.position.y = crouch * .24;
    desk.position.y = (1 - crouch) * -.32;
  };
  draw.dispose = () => {
    board.material.map = null;
    desk.material.map = null;
    textures.forEach(texture => texture.dispose());
  };
  return draw;
}
