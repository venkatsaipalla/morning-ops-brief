// The poster stays visible until the first animated frame is ready.
const coast = document.getElementById('coast');
const image = document.getElementById('poster');
const canvas = document.getElementById('motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
if (!navigator.connection?.saveData && (!navigator.deviceMemory || navigator.deviceMemory >= 4)) {
  image.decode().then(startScene).catch(() => {});
}

function startScene() {
  if (reduced.matches) return;
  const gl = canvas.getContext('webgl', { alpha:false, antialias:false, powerPreference:'low-power' });
  if (!gl) return;
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, 'attribute vec2 point; varying vec2 uv; void main(){uv=vec2((point.x+1.)*.5,(1.-point.y)*.5);gl_Position=vec4(point,0.,1.);}');
  attach(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec2 uv;
    uniform sampler2D poster;
    uniform vec2 crop;
    uniform float phase, progress;
    void main(){
      vec2 p=(uv-.5)*crop+.5;
      float shore=smoothstep(.57,.99,p.y);
      float palm=smoothstep(.72,.94,p.x)*(1.-smoothstep(.26,.54,p.y));
      float depth=.015+.055*shore+.038*palm;
      p=vec2(.53,.56)+(p-vec2(.53,.56))*(1.-depth*progress);
      float water=smoothstep(.565,.65,p.y)*(1.-smoothstep(.87,1.,p.y));
      p.y+=water*(.0019*sin(p.y*93.-phase*3.)+.0013*sin(phase*2.+p.x*10.));
      p.x+=water*.0015*sin(phase+p.y*70.);
      p.x+=palm*.0035*sin(phase+p.y*3.);
      p.y+=palm*.002*sin(phase*2.+p.x*8.);
      float sky=(1.-smoothstep(.35,.55,p.y))*(1.-palm);
      p.x+=sky*.002*sin(phase+p.y);
      gl_FragColor=texture2D(poster,clamp(p,0.,1.));
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const point = gl.getAttribLocation(program,'point');
  gl.enableVertexAttribArray(point);
  gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  for (const parameter of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,parameter,gl.CLAMP_TO_EDGE);
  for (const parameter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,parameter,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
  const crop = gl.getUniformLocation(program,'crop');
  const phase = gl.getUniformLocation(program,'phase');
  const progress = gl.getUniformLocation(program,'progress');
  const wildlife = document.createElement('canvas');
  wildlife.className = 'wildlife';
  coast.append(wildlife);
  const ctx = wildlife.getContext('2d');
  const dolphin = new Path2D('M-11 2 Q-7 1 -4 -3 Q-1 -7 4 -6 Q8 -6 10 -3 L13 -2 Q13 -1 10 -1 Q6 0 3 1 L1 4 0 1 Q-4 1 -8 4 L-11 7 -11 4 -15 4 Z M-4 -3 L-5 -8 Q-1 -7 1 -5 Z');
  let frame, last = -100, visible = true;
  function draw(ms) {
    if (!visible || reduced.matches || document.hidden || gl.isContextLost()) return;
    frame = requestAnimationFrame(draw);
    if (ms-last < 40) return;
    last = ms;
    const w = coast.clientWidth, h = coast.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = wildlife.width = w;
      canvas.height = wildlife.height = h;
      gl.viewport(0,0,w,h);
    }
    const scale = Math.max(w/image.naturalWidth,h/image.naturalHeight);
    const cy = h/(scale*image.naturalHeight);
    const t = Math.min(1,Math.max(0,scrollY/(h*(w<700?.6:1))));
    const angle = ms%24000/24000*Math.PI*2;
    gl.uniform2f(crop,w/(scale*image.naturalWidth),cy);
    gl.uniform1f(phase,angle);
    gl.uniform1f(progress,t);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    canvas.hidden = false;
    ctx.clearRect(0,0,w,h);
    ctx.strokeStyle='rgba(43,52,49,.67)';
    for (let i=0;i<3;i++) {
      const x=(((ms/42000+i*.023)%1)*1.14-.07)*w;
      const y=h*.20+i*4+Math.sin(angle+i)*2;
      const wing=2.5+1.4*Math.sin(angle*6+i);
      ctx.beginPath();ctx.moveTo(x-5,y-wing);ctx.quadraticCurveTo(x-2,y-wing,x,y);ctx.quadraticCurveTo(x+2,y-wing,x+5,y-wing);ctx.stroke();
    }
    const leap = (t-.32)/.34;
    if (leap>0 && leap<1.22) {
      // Project the waterline into the same cover crop as the photograph.
      const line=h*(.5+.095/cy);
      const x=w*.70+Math.min(1,leap)*43;
      ctx.save();ctx.beginPath();ctx.rect(0,0,w,line);ctx.clip();
      ctx.translate(x,line+4-Math.sin(Math.min(1,leap)*Math.PI)*14);
      ctx.rotate((leap-.5)*1.1);ctx.scale(.68,.68);
      if (leap<1) {ctx.fillStyle='#394f51';ctx.fill(dolphin);}
      ctx.restore();
      if (leap>.84) {
        const f=(leap-.84)/.38;
        ctx.strokeStyle='rgba(245,248,236,'+(1-f)*.75+')';
        ctx.beginPath();ctx.ellipse(x,line,2+f*11,1+f*2,0,0,Math.PI*2);ctx.stroke();
      }
    }
  }
  function resume() {
    cancelAnimationFrame(frame);
    canvas.hidden = wildlife.hidden = reduced.matches || gl.isContextLost();
    if (visible && !document.hidden && !reduced.matches) frame=requestAnimationFrame(draw);
  }
  new IntersectionObserver(([entry]) => {visible=entry.isIntersecting;resume();}).observe(coast);
  reduced.addEventListener('change',resume);
  document.addEventListener('visibilitychange',resume);
  canvas.addEventListener('webglcontextlost',resume);
}
