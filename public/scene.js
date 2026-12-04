// The document and its controls never depend on the animation renderer.
const coast = document.getElementById('coast');
const canvas = document.getElementById('motion');
const toggle = document.getElementById('scene-toggle');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = n => Math.max(0, Math.min(1, n));
let started = false;


const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D coastPhoto;
uniform vec2 crop;
uniform float phase, travel;

void main(){
  // All depth planes converge on the same level horizon.
  vec2 p=uv*crop+(1.-crop)*vec2(.82,.5);
  vec2 horizon=vec2(.76,.56);
  float rock= smoothstep(.91,.99,p.x)*smoothstep(.47,.56,p.y);
  float depth=.012+.095*smoothstep(.56,1.,p.y)*(1.-rock);
  vec2 ground=horizon+(p-horizon)*(1.-travel*depth);
  vec2 sampleUV=ground;

  // A continuous warp keeps every frond attached and avoids compositing seams.
  float canopyWeight=smoothstep(.69,.94,ground.x)*(1.-smoothstep(.27,.48,ground.y));
  float stemDistance=clamp(length((ground-vec2(1.,0.))*vec2(1.5,1.)),0.,1.);
  float breeze=sin(phase*4.+ground.y*7.)+.28*sin(phase*7.+ground.x*19.);
  // The frond above the navigation pivots around its stem and flexes toward its tip.
  vec2 frondStem=vec2(.837,.006);
  vec2 frondOffset=ground-frondStem;
  float frondAlong=clamp(dot(frondOffset,vec2(-.42,.91))/.19,0.,1.);
  float frondDistance=abs(dot(frondOffset,vec2(.91,.42)));
  float frondMask=(1.-smoothstep(.013,.048,frondDistance))*(1.-smoothstep(.17,.225,frondOffset.y));
  float bend=(sin(phase*2.+.55)+.22*sin(phase*3.+1.4))*.044*frondAlong*frondAlong;
  vec2 flex=vec2(-frondOffset.y,frondOffset.x)*bend;
  sampleUV+=mix(canopyWeight*stemDistance*breeze*vec2(.008,.0035),flex,frondMask);
  float sky=(1.-smoothstep(.42,.55,ground.y))*(1.-max(canopyWeight,frondMask));
  float cloudHeight=smoothstep(.12,.36,ground.y);
  float drift=mix(.023*sin(phase*2.),.035*sin(phase),cloudHeight);
  float sunGuard=smoothstep(.035,.13,length((ground-vec2(.756,.516))*vec2(2.,1.)));
  sampleUV.x+=sky*sunGuard*drift;

  // Broad swash pushes the existing photographed foam up the beach and back.
  float beach=.907-.215*ground.x+.012*sin(9.*ground.x);
  float distanceToShore=ground.y-beach;
  float water=smoothstep(.56,.64,ground.y)*(1.-smoothstep(.018,.08,distanceToShore))*(1.-rock);
  float cycle=phase*6.;
  float swash=exp(-abs(distanceToShore)*15.);
  float surge=sin(cycle-ground.x*3.)+.23*sin(cycle*2.-ground.x*6.);
  float swell=sin(54.*ground.y+7.*ground.x-cycle);
  sampleUV.y-=water*(.023*swash*surge+.006*swell);
  sampleUV.x+=water*.002*swell;
  // Fade the deformation before the photo boundary so no edge texel is stretched.
  vec2 edgeDistance=min(ground,1.-ground);
  vec2 sourceFade=smoothstep(vec2(.002),vec2(.085,.055),edgeDistance);
  float edgeFade=sourceFade.x*sourceFade.y*(1.-smoothstep(.91,1.,uv.x));
  vec3 color=texture2D(coastPhoto,mix(ground,sampleUV,edgeFade)).rgb;
  float shimmer=edgeFade*water*swell*sin(ground.y*320.-cycle*2.)*exp(-abs(ground.x-.75)*11.);
  gl_FragColor=vec4(color+vec3(.045,.034,.016)*shimmer,1.);
}`;

function renderer(gl, shore) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, 'attribute vec2 point; varying vec2 uv; void main(){uv=vec2((point.x+1.)*.5,(1.-point.y)*.5);gl_Position=vec4(point,0.,1.);}'],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Scene renderer unavailable');
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const point = gl.getAttribLocation(program,'point');
  gl.enableVertexAttribArray(point);
  gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
  for (const [unit, name, source] of [[0,'coastPhoto',shore]]) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    for (const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.uniform1i(gl.getUniformLocation(program,name),unit);
  }
  const [crop,phase,travel] = ['crop','phase','travel'].map(name=>gl.getUniformLocation(program,name));
  return (cx,cy,angle,progress) => {
    gl.uniform2f(crop,cx,cy);
    gl.uniform1f(phase,angle);
    gl.uniform1f(travel,progress);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  };
}

async function start() {
  if (started || reduced.matches) return;
  started = true;
  const shore = document.getElementById('poster');
  await shore.decode();
  const gl = canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});
  if (!gl) return;
  const paint = renderer(gl,shore);
  const animals = document.createElement('canvas');
  animals.className = 'wildlife';
  coast.append(animals);
  const ctx = animals.getContext('2d');
  const dolphin = new Path2D('M-12 2 Q-7 1 -4 -3 Q-1 -7 4 -6 Q8 -6 10 -3 L13 -2 Q14 -1 10 -1 Q6 0 3 1 L1 4 0 1 Q-4 1 -8 4 L-11 7 -11 4 -16 4 Z M-4 -3 L-5 -8 Q-1 -7 1 -5 Z');
  let paused = false, frame = 0, elapsed = 0, last = null;
  try { paused = localStorage.getItem('shore-motion') === 'paused'; } catch {}
  const signal = document.querySelector('.signal'), trends = document.getElementById('trends');
  const table = document.getElementById('table-section');
  let end = 1, breach = 1;
  function measure() {
    const h = coast.clientHeight;
    const gapMiddle = (signal.getBoundingClientRect().bottom + trends.getBoundingClientRect().top)/2 + scrollY;
    const scale = Math.max(coast.clientWidth/shore.width,h/shore.height);
    const waterline = h*.5 + .05*scale*shore.height + .06*scale*shore.height;
    breach = Math.max(60,gapMiddle-waterline);
    end = Math.max(1,Math.min(document.documentElement.scrollHeight-h,table.getBoundingClientRect().bottom+scrollY-h*.9));
  }
  new ResizeObserver(measure).observe(document.body);
  window.addEventListener('resize',measure);
  document.getElementById('dashboard').addEventListener('change',measure);
  measure();

  function draw(ms) {
    if (document.hidden || reduced.matches || gl.isContextLost()) return;
    if (!paused) frame = requestAnimationFrame(draw);
    if (last !== null && ms-last < 40) return;
    if (last !== null) elapsed += Math.min(ms-last,150);
    last = ms;
    const w=coast.clientWidth, h=coast.clientHeight;
    if (!w || !h) return;
    const resolution=Math.min(devicePixelRatio,2,2560/w,1440/h);
    const width=Math.round(w*resolution), height=Math.round(h*resolution);
    if(canvas.width!==width || canvas.height!==height) {
      canvas.width=animals.width=width;
      canvas.height=animals.height=height;
      gl.viewport(0,0,width,height);
      ctx.setTransform(width/w,0,0,height/h,0,0);
    }
    const scale=Math.max(w/shore.width,h/shore.height);
    const cy=h/(scale*shore.height);
    const t=clamp(scrollY/end);
    const progress=t*t*(3-2*t)*(w<700?.56:1);
    const angle=elapsed%36000/36000*Math.PI*2;
    paint(w/(scale*shore.width),cy,angle,progress);
    canvas.hidden=animals.hidden=false;
    ctx.clearRect(0,0,w,h);
    ctx.strokeStyle='rgba(38,50,48,.74)';
    for(let i=0;i<3;i++){
      const x=(((elapsed/(34000+i*4700)+i*.23)%1)*1.12-.06)*w;
      const y=h*(.18+i*.032)+Math.sin(angle+i)*3;
      const wing=2.5+1.7*Math.sin(angle*13+i);
      ctx.beginPath();ctx.moveTo(x-6,y-wing);ctx.quadraticCurveTo(x-2,y-wing,x,y);ctx.quadraticCurveTo(x+2,y-wing,x+6,y-wing);ctx.stroke();
    }
    const span = Math.min(h*.24,w<700?100:180);
    const leap = .5+(scrollY-breach)/span;
    if(leap>0 && leap<1.24){
      const line=h*(.5+(.11+.002*progress)/cy);
      const x=w*.56+clamp(leap)*48;
      ctx.save();ctx.beginPath();ctx.rect(0,0,w,line);ctx.clip();
      ctx.translate(x,line+6-Math.sin(clamp(leap)*Math.PI)*21);
      ctx.rotate((leap-.5)*1.3);ctx.scale(.85,.85);
      if(leap<1){ctx.fillStyle='#354d50';ctx.fill(dolphin);}
      ctx.restore();
      if(leap>.84){
        const f=clamp((leap-.84)/.4);
        ctx.strokeStyle='rgba(255,250,232,'+(1-f)*.9+')';
        ctx.beginPath();ctx.ellipse(x,line,2+f*14,1+f*2,0,0,Math.PI*2);ctx.stroke();
        for(let j=-2;j<=2;j++){
          ctx.beginPath();ctx.moveTo(x+j*f*5,line-12*Math.sin(f*Math.PI)/(1+Math.abs(j)));ctx.lineTo(x+j*f*5+1,line-12*Math.sin(f*Math.PI)/(1+Math.abs(j))+2);ctx.stroke();
        }
      }
    }
  }
  function sync() {
    cancelAnimationFrame(frame);
    last=null;
    const still=reduced.matches||gl.isContextLost();
    toggle.hidden=still;
    toggle.dataset.paused=String(paused);
    toggle.textContent=paused?'Resume motion':'Pause motion';
    if(still){canvas.hidden=animals.hidden=true;return;}
    if(!document.hidden && (!paused || canvas.hidden)) frame=requestAnimationFrame(draw);
  }
  toggle.onclick=()=>{
    paused=!paused;
    try {localStorage.setItem('shore-motion',paused?'paused':'playing');} catch {}
    sync();
  };
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  canvas.addEventListener('webglcontextlost',sync);
  sync();
}
function initialize(){start().catch(()=>{canvas.hidden=true;toggle.hidden=true;});}
reduced.addEventListener('change',initialize);
initialize();
