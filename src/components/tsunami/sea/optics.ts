import * as T from 'three';
import strike from '../thunderclap/strike.glsl?raw';

/** Half-float scene color keeps luminous windows and reflected highlights
 * above diffuse white until the final optical pass. */
export function makeLens(samples: number, headline: Record<string, T.IUniform>) {
  const type = T.HalfFloatType;
  const sceneColor = new T.WebGLRenderTarget(1, 1, { type, samples });
  const mips = Array.from({ length: 5 }, () => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false }));
  const screen = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const input = { value: sceneColor.texture };
  const texel = { value: new T.Vector2(1, 1) };
  const vertexShader = `
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
  `;
  const down = new T.ShaderMaterial({
    vertexShader,
    uniforms: { source: input, texel, threshold: { value: 0 } },
    depthTest: false,
    depthWrite: false,
    fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D source;
    uniform vec2 texel;
    uniform float threshold;
    void main(){
      vec2 t=texel;
      vec3 a=texture2D(source,vUv).rgb*4.;
      a+=texture2D(source,vUv+t).rgb+texture2D(source,vUv-t).rgb;
      a+=texture2D(source,vUv+vec2(-t.x,t.y)).rgb+texture2D(source,vUv+vec2(t.x,-t.y)).rgb;
      a*=.125;
      float level=max(a.r,max(a.g,a.b));
      a*=smoothstep(threshold*.32,threshold+.0001,level);
      gl_FragColor=vec4(a,1.);
    }`,
  });
  const finish = new T.ShaderMaterial({
    vertexShader,
    uniforms: {
      ...headline,
      frame: { value: sceneColor.texture },
      texel,
      b0: { value: mips[0].texture },
      b1: { value: mips[1].texture },
      b2: { value: mips[2].texture },
      b3: { value: mips[3].texture },
      b4: { value: mips[4].texture },
    },
    depthTest: false,
    depthWrite: false,
    fragmentShader: `
    varying vec2 vUv;
    uniform vec2 texel;
    uniform sampler2D frame,b0,b1,b2,b3,b4;
    float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005838))));}
    ${strike}
    void main(){
      vec3 scene=texture2D(frame,vUv).rgb;
      vec3 blur=texture2D(b0,vUv).rgb*.10+texture2D(b1,vUv).rgb*.18+texture2D(b2,vUv).rgb*.24+
        texture2D(b3,vUv).rgb*.24+texture2D(b4,vUv).rgb*.24;
      vec3 color=scene+blur*.31;
      vec2 lens=(vUv-.5)*vec2(1.,1.);
      float corner=dot(lens,lens);
      color*=1.-.57*corner;
      gl_FragColor=vec4(max(color,vec3(.0)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 rgb=gl_FragColor.rgb;
      float l=dot(rgb,vec3(.24,.66,.10));
      rgb=mix(vec3(l),rgb,.84);
      gl_FragColor.rgb=thunderclap(rgb*.99+vec3(.004,.009,.013)+.008*(noise(gl_FragCoord.xy)-.5),vUv);
    }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), down);
  quad.frustumCulled = false;
  screen.add(quad);
  const size = new T.Vector2();
  return {
    render(gl: T.WebGLRenderer, scene: T.Scene, cam: T.Camera) {
      gl.getDrawingBufferSize(size);
      const width = size.x,
        height = size.y;
      if (width !== sceneColor.width || height !== sceneColor.height) {
        sceneColor.setSize(width, height);
        for (let i = 0; i < mips.length; i++)
          mips[i].setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1)));
      }
      gl.setRenderTarget(sceneColor);
      gl.render(scene, cam);
      quad.material = down;
      let prev = sceneColor;
      for (const level of mips) {
        input.value = prev.texture;
        texel.value.set(1.28 / prev.width, 1.28 / prev.height);
        down.uniforms.threshold.value = prev === sceneColor ? 0.54 : 0;
        gl.setRenderTarget(level);
        gl.render(screen, camera);
        prev = level;
      }
      texel.value.set(1 / width, 1 / height);
      quad.material = finish;
      gl.setRenderTarget(null);
      gl.render(screen, camera);
    },
    dispose() {
      for (const r of [sceneColor, ...mips, quad.geometry, down, finish]) r.dispose();
    },
  };
}

export function makeMirror(uniforms: {
  uMirrorProjection: { value: T.Matrix4 };
  uMirror: { value: T.Texture | null };
}) {
  const target = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType });
  const virtual = new T.PerspectiveCamera();
  virtual.layers.set(2);
  const direction = new T.Vector3(),
    up = new T.Vector3();
  const clear = new T.Color();
  uniforms.uMirror.value = target.texture;
  return {
    render(gl: T.WebGLRenderer, scene: T.Scene, cam: T.Camera, h: number) {
      // Mirror around the instantaneous support height, preserving the true rig's parallax.
      virtual.projectionMatrix.copy(cam.projectionMatrix);
      virtual.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      virtual.position.copy(cam.position);
      virtual.position.y = 2 * h - cam.position.y;
      cam.getWorldDirection(direction);
      direction.y *= -1;
      up.set(0, 1, 0).applyQuaternion(cam.quaternion);
      up.y *= -1;
      virtual.up.copy(up);
      virtual.lookAt(direction.add(virtual.position));
      virtual.updateMatrixWorld(true);
      uniforms.uMirrorProjection.value.multiplyMatrices(virtual.projectionMatrix, virtual.matrixWorldInverse);
      const background = scene.background,
        alpha = gl.getClearAlpha(),
        auto = gl.shadowMap.autoUpdate;
      gl.getClearColor(clear);
      const previousTarget = gl.getRenderTarget();
      try {
        scene.background = null;
        gl.setClearColor(0, 0);
        gl.setRenderTarget(target);
        gl.shadowMap.autoUpdate = false;
        gl.render(scene, virtual);
      } finally {
        scene.background = background;
        gl.setClearColor(clear, alpha);
        gl.shadowMap.autoUpdate = auto;
        gl.setRenderTarget(previousTarget);
      }
    },
    dispose() {
      target.dispose();
    },
  };
}
