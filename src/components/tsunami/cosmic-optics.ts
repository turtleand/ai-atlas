import * as THREE from 'three';

/** Coordinate-stable grain. Only the mean survives at grazing and distant scales. */
const field = /* glsl */ `
  float alloyHash(vec3 v) {
    v = fract(v * vec3(.1031,.1013,.0973));
    v += dot(v, v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float alloyNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f=f*f*(3.-2.*f);
    vec4 a=vec4(alloyHash(i),alloyHash(i+vec3(1,0,0)),alloyHash(i+vec3(0,1,0)),alloyHash(i+vec3(1,1,0)));
    vec4 b=vec4(alloyHash(i+vec3(0,0,1)),alloyHash(i+vec3(1,0,1)),alloyHash(i+vec3(0,1,1)),alloyHash(i+1.));
    vec4 c=mix(a,b,f.z);
    return mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y);
  }
`;

export function machinery(tier: 4 | 5, clock: THREE.IUniform<number>, rate = 0, phase = 0) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 });
  material.name = 'instrument-hardware';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uInstrumentTime = clock;
    shader.uniforms.uSignalParameters = { value: new THREE.Vector2(rate, phase) };
    shader.uniforms.uWear = { value: 0.55 };
    shader.uniforms.uHorizon = { value: new THREE.Color('#95bdf3') };
    shader.uniforms.uBounce = { value: new THREE.Color(tier === 4 ? '#78ead8' : '#ffb456') };
    shader.uniforms.uSource = { value: new THREE.Vector3(0, tier === 4 ? 3.224 : 4.49, 0) };
    shader.uniforms.uFill = { value: 0.138 };
    shader.vertexShader = /* glsl */ `
      attribute vec3 machining;
      attribute vec3 panel;
      varying vec3 vMachining;
      varying vec3 vPanel;
      varying vec3 vBody;
      varying vec3 vEquipmentPosition;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      /* glsl */ `
      #include <begin_vertex>
      vMachining=machining;
      vPanel=panel;
      vBody=position;
      #ifdef USE_INSTANCING
      vBody=(instanceMatrix*vec4(position,1.)).xyz;
      #endif
      vEquipmentPosition=(modelMatrix*vec4(vBody,1.)).xyz;
    `,
    );
    shader.fragmentShader = /* glsl */ `
      varying vec3 vBody;
      varying vec3 vEquipmentPosition;
      varying vec3 vMachining;
      varying vec3 vPanel;
      uniform float uInstrumentTime;
      uniform float uWear;
      uniform vec3 uHorizon;
      uniform vec3 uBounce;
      uniform vec3 uSource;
      uniform float uFill;
      uniform vec2 uSignalParameters;
      ${field}
      float circleStroke(float d, float width, float pixel) {
        return 1.-smoothstep(width-pixel,width+pixel,d);
      }
      ${shader.fragmentShader}
    `
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
      #include <normal_fragment_maps>
      float px = max(.00001,length(fwidth(vBody))*.5);
      float micro = 1.-smoothstep(.004,.022,px);
      float grime = alloyNoise(vBody*8.33);
      float fleck = alloyNoise(vBody*56.);
      float pitting = smoothstep(.45,.85,grime*.65+fleck*.35)*uWear;
      float brushed = dot(vBody,vec3(79.,241.,-98.))+grime*5.;
      float brush = cos(brushed)*(1.-smoothstep(.5,2.3,fwidth(brushed)));
      float flecks = (fleck-.5)*micro;
      float scaleStreak=alloyNoise(vBody*vec3(64.,10.,64.)+grime*.54);
      float grain=alloyNoise(vBody*163.);
      float deposit=smoothstep(.62,.86,grain*.58+.42*scaleStreak)*micro;
      vec3 metalPigment=diffuseColor.rgb;
      roughnessFactor=clamp(vMachining.y+.16*pitting+.1*flecks+.035*brush,.08,.78);
      metalnessFactor=clamp(vMachining.x-.29*pitting,0.,1.);
      float wet = smoothstep(.46,.76,scaleStreak);
      roughnessFactor = mix(roughnessFactor,.17,wet*.85);
      diffuseColor.rgb *= (1.11-.29*grime+.29*flecks+.085*brush)*(1.-.20*wet);
      diffuseColor.rgb+=deposit*vec3(.182,.171,.15)*uWear;
      roughnessFactor=clamp(roughnessFactor+(.06*grain-.03)*micro+.21*deposit,.11,.92);
      vec3 oxide = metalPigment.r>metalPigment.b*1.52?vec3(.035,.112,.101):vec3(.126,.062,.032);
      diffuseColor.rgb=mix(diffuseColor.rgb,oxide,pitting*metalnessFactor*.85);
      vec2 marks=vPanel.xy;
      vec2 footprint=max(fwidth(marks)*.5,vec2(.0001));
      float screwD=length((abs(marks-vec2(.5,0.))-vec2(.423,.53))*vec2(6.8,1.));
      float hatch=abs(fract(marks.x*24.)-.5);
      float panelRelief=0.;
      if(vPanel.z>.5) {
        float aa=clamp(footprint.x*5.+footprint.y*.8,.001,.9);
        float bolt=circleStroke(screwD,.14,aa);
        float stud=circleStroke(screwD,.082,aa);
        float edgeGap=min(1.-abs(marks.y),6.*(.5-abs(marks.x-.5)));
        float erosion=1.-smoothstep(0.,.22,edgeGap+flecks*.49);
        diffuseColor.rgb*=1.-.59*bolt+.94*stud;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.44,.34),erosion*.38);
        roughnessFactor=max(.13,roughnessFactor-.14*erosion);
        float gap=circleStroke(abs(edgeGap-.11),.029,aa);
        diffuseColor.rgb*=1.-gap*.58;
        panelRelief=stud-.65*gap-.73*bolt;
        if(vPanel.z>2.5) {
          // Deep grooves run around the bearing shoulder. The two bare steel
          // tracks pick up the sky on the outside of the equatorial frame.
          float shoulder=abs(marks.y);
          float track=circleStroke(abs(shoulder-.622),.094,footprint.y);
          float oRing=circleStroke(abs(shoulder-.44),.064,footprint.y);
          float endStop=circleStroke(abs(abs(marks.x-.5)-.30),.012,footprint.x);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.41,.389,.317),track*.42);
          diffuseColor.rgb*=1.-.71*oRing-.34*endStop;
          roughnessFactor=mix(roughnessFactor,.15,track);
          panelRelief+=.8*track-oRing-.4*endStop;
        } else {
          float ticks=circleStroke(hatch,.10,footprint.x*24.)*smoothstep(.26,.42,marks.y);
          diffuseColor.rgb*=1.-.49*ticks;
        }
      }
      // A surface gradient in the actual view plane keeps the wet brushed
      // finish attached even as the three bearings roll over one another.
      float height=(.00057*flecks+.00025*brush+.00047*wet+.00083*panelRelief+.00031*deposit)*(.18+.82*micro);
      vec3 dpdx=dFdx(-vViewPosition), dpdy=dFdy(-vViewPosition);
      vec3 basisX=cross(dpdy,normal),basisY=cross(normal,dpdx);
      float area=dot(dpdx,basisX);
      vec3 slope=sign(area)*(dFdx(height)*basisX+dFdy(height)*basisY);
      normal=normalize(normal-slope/max(abs(area),.0000004));
    `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
      #include <emissivemap_fragment>
      float pulse=.9;
      if(uSignalParameters.x!=0. && vMachining.z>0.) {
        float advance=uInstrumentTime*uSignalParameters.x+uSignalParameters.y;
        float signalWave = abs(uSignalParameters.x)>1.5 ? cos(vBody.y*2.7-advance)
          : dot(normalize(vBody.xy+vec2(.00001)),vec2(cos(advance),sin(advance)));
        pulse=.55+.76*smoothstep(.52,.995,signalWave);
      }
      totalEmissiveRadiance=metalPigment*vMachining.z*pulse;
      if(vMachining.z>5.) {
        float facing=max(0.,dot(normal,normalize(vViewPosition)));
        if(vMachining.z<7.) {
          float edge=smoothstep(.06,.99,facing);
          totalEmissiveRadiance=metalPigment*(.29+edge*1.11)*(.68+.34*pulse);
          diffuseColor.rgb*=.29;
        } else {
          // Collector gas behind a smoked, reflective sleeve. The helical
          // eddies climb the riser towards the external lightning rod.
          float azimuth=atan(vBody.z,vBody.x);
          float heightPhase=vBody.y*19.-uInstrumentTime*.67;
          float gas=alloyNoise(vBody*8.5+vec3(0.,-uInstrumentTime*.36,0.));
          float eddy=.5+.5*sin(azimuth*3.-heightPhase+gas*3.);
          float glint=pow(eddy,6.)*.82+.35*gas;
          totalEmissiveRadiance=vec3(1.,.43,.105)*(.08+pow(facing,.73)*(glint+gas+.75));
          totalEmissiveRadiance+=vec3(1.,.86,.48)*glint*pow(facing,3.);
          diffuseColor.rgb*=.31;
        }
      }
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
      // Represent the reflected area of the large optic and the broad,
      // rain-softened sky. Both lobes follow the machined surface normals.
      vec3 skyN=inverseTransformDirection(normal,viewMatrix);
      vec3 eyeDir=normalize(cameraPosition-vEquipmentPosition);
      vec3 mirrorDir=reflect(-eyeDir,skyN);
      vec3 toSource=uSource-vEquipmentPosition;
      float range2=max(.01,dot(toSource,toSource));
      vec3 sourceDir=toSource*inversesqrt(range2);
      float ndl=max(0.,dot(skyN,sourceDir));
      float streak=pow(max(0.,dot(mirrorDir,sourceDir)),9.+31.*(1.-roughnessFactor));
      float centerIllum=(.19*ndl+.94*streak)/(1.+range2*.63);
      float rim=pow(1.-clamp(dot(eyeDir,skyN),0.,1.),3.);
      float vertical=.5+.5*skyN.y;
      vec3 patina=sqrt(max(diffuseColor.rgb,vec3(.002)));
      vec3 fieldLight=uHorizon*uFill*(.61+.52*vertical)*(patina+.17*rim);
      vec3 reflectedInstrument=uBounce*centerIllum*(patina+.24*streak);
      outgoingLight+=(fieldLight+reflectedInstrument)*(.89+.24*flecks);
      #include <opaque_fragment>
    `,
      );
  };
  material.customProgramCacheKey = () => 'storm-instrument-v1';
  return material;
}

/** View-dependent light transport through a thick pressure lens. The observer
 * moves past an inner luminous volume, with the exterior still reflecting sky. */
export function energyLens(tier: 4 | 5, clock: THREE.IUniform<number>) {
  const material = new THREE.MeshStandardMaterial({ metalness: 0.15, roughness: 0.125, color: '#172221' });
  material.name = 'shielded pressure lens';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uInstrumentTime = clock;
    shader.uniforms.uPlasma = { value: new THREE.Color(tier === 4 ? '#2dddcd' : '#ffa341') };
    shader.uniforms.uWhiteHot = { value: new THREE.Color(tier === 4 ? '#c5fff4' : '#fff3bf') };
    shader.vertexShader = /* glsl */ `
      varying vec3 vCrystal;
      varying vec3 vEyeLocal;
      ${shader.vertexShader}
    `.replace(
      '#include <project_vertex>',
      /* glsl */ `
      #include <project_vertex>
      vCrystal = position;
      vEyeLocal = transpose(normalMatrix)*(-mvPosition.xyz);
    `,
    );
    shader.fragmentShader = /* glsl */ `
      uniform float uInstrumentTime;
      uniform vec3 uPlasma;
      uniform vec3 uWhiteHot;
      varying vec3 vCrystal;
      varying vec3 vEyeLocal;
      ${field}
      ${shader.fragmentShader}
    `.replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `
      #include <emissivemap_fragment>
      vec3 start=normalize(vCrystal);
      vec3 ray=refract(-normalize(vEyeLocal),start,.82);
      float closest=-dot(start,ray);
      vec3 axis=start+ray*closest;
      float radialDist=length(axis);
      float t=uInstrumentTime*.32;
      float charge=0.;
      // Rays pass through nested moving pressure bands. The stationary seals,
      // plate rims and counterbores occlude them through actual depth testing.
      for(int i=0; i<6; i++) {
        vec3 q=axis+ray*((float(i)-2.5)*.23);
        float s=sin(q.y*2.5+t),c=cos(q.y*2.5+t);
        q.xz=mat2(c,s,-s,c)*q.xz;
        float cell=alloyNoise(q*5.5+vec3(.4,-t,2.));
        float channel=exp(-abs(length(q)-.52+(cell-.5)*.5)*22.);
        charge+=channel*(.28+.72*cell);
      }
      float inner=exp(-radialDist*radialDist*9.);
      float depth=smoothstep(.12,.92,closest);
      float vein=exp(-abs(radialDist-.38)*20.);
      vec3 plasma=uPlasma*(.19+charge*1.32+.64*vein);
      plasma+=uWhiteHot*(.12*charge*charge+3.1*inner*inner);
      totalEmissiveRadiance=plasma*depth*(.91+.07*sin(t*2.54));
    `,
    );
  };
  material.customProgramCacheKey = () => 'storm-pressure-lens-v1';
  return material;
}
