// ที่มาของ img/studio.webp: ฉากไฟสตูดิโอ อบด้วย PMREMGenerator.fromScene(studio(), .03, .1, 100, { size: 128 })
// แก้แสงที่นี่แล้วต้องอบภาพใหม่ (ไฟล์นี้ไม่ได้ใช้ในหน้าเว็บ)
function studio() {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(100, 60, 100), new THREE.MeshBasicMaterial({ color: '#b3a88f', side: THREE.BackSide }));
  room.position.y = 20; s.add(room);
  const panel = (w, h, p, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .97, .9).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...p); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(90, 90, [0, 49, 0], 1.3); panel(40, 26, [-18, 40, 30], 4.5); panel(10, 44, [-46, 14, 14], 5);
  panel(10, 44, [46, 12, -10], 3.2); panel(36, 16, [8, 10, 48], 2.4);
  return s;
}
