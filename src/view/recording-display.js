import * as THREE from 'three';

// The waveform is measured from the same recording and offset used by the chart.
export function recordingDisplay(samples, step, duration) {
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=480;
  const g=canvas.getContext('2d');
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const material=new THREE.MeshBasicMaterial({map:texture});
  let lastFrame=-1;
  return {material, update(time) {
    const frame=Math.floor(time*12);
    if(frame===lastFrame)return;
    lastFrame=frame;
    g.fillStyle='#0f1d2b';g.fillRect(0,0,1024,480);
    g.fillStyle='#b3efdf';g.font='bold 35px monospace';g.fillText('SERATO RECORDING 1',38,58);
    g.textAlign='right';g.font='26px monospace';g.fillText(Math.floor(time/60)+':'+String(Math.floor(time%60)).padStart(2,'0'),980,56);g.textAlign='left';
    for(let row=0;row<3;row++){
      const cy=129+row*102;g.fillStyle='#2b3d4b';g.fillRect(30,cy,962,2);
      for(let i=0;i<160;i++){
        const sample=samples[Math.floor(time/step)+i-44];if(!sample)continue;
        const h=3+sample[row]/255*43;g.fillStyle=['#f9b079','#72d3c2','#c39be5'][row];
        g.fillRect(32+i*6,cy-h,4,2*h);
      }
    }
    g.fillStyle='#ffdf91';g.fillRect(296,88,3,300);g.fillRect(32,424,Math.max(4,960*time/duration),5);
    texture.needsUpdate=true;
  }};
}
