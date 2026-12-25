// RGB channels mask the two lines of type and their arcs. The key light,
// bevels, dispersion and wind-driven breakup are functions of the same
// scene time as the water and the actual fork in the sky.
uniform sampler2D inkMap, stormGrain;
uniform vec4 printBox;
uniform vec3 baselines;
uniform vec2 canvasPixels;
uniform float clockAge, returnStroke;

float stop01(float v){return clamp(v,0.,1.);}
float sq(float v){return v*v;}
vec3 plate(vec2 p,float lod) {
  vec2 inside=step(vec2(0.),p)*step(p,vec2(1.));
  return textureLod(inkMap,vec2(p.x,1.-p.y),lod).rgb*inside.x*inside.y;
}
float halo(vec2 p, float level){
  return dot(plate(p,level),vec3(1.,1.,.5));
}
vec3 thunderclap(vec3 scene,vec2 st){
  if(clockAge<-.74 || clockAge>3.55)return scene;
  vec2 uv=vec2(st.x,1.-st.y);
  float t=clockAge;
  float hit=returnStroke;
  float aspect=canvasPixels.x/canvasPixels.y;
  float pulse=exp(-max(0.,t)*3.3)*smoothstep(-.118,-.014,t);
  vec2 c=printBox.xy;
  vec2 z=(uv-c)/printBox.zw;
  vec2 pixel=1./canvasPixels;
  float lead=baselines.x;
  float rest=1.-smoothstep(2.26,3.13,t);
  vec2 noiseAt=uv*vec2(aspect,1.);
  vec3 grain=texture2D(stormGrain,noiseAt*1.3+vec2(t*.029,-t*.046)).rgb;
  vec3 mist=texture2D(stormGrain,noiseAt*.4+grain.rg*.031+vec2(t*.039,-t*.007)).rgb;
  float fray=(grain.b-.5)*.58+(mist.b-.5)*.79+(grain.g-.5)*.42;
  float erosion=1.-smoothstep(2.26,3.09,t+fray*.77+(uv.x-.5)*.40);
  float scuff=texture2D(stormGrain,noiseAt*vec2(4.9,1.27)).r;
  float fine=noise(gl_FragCoord.xy);
  vec3 result=scene;

  // The electrical leader arrives before the lettering.
  float pre=(1.-smoothstep(-.27,-.014,t));
  float attack=smoothstep(-.121,-.012,t);
  float burn=pow(1.-smoothstep(-.10,.204,t),3.);
  float lift=.050*smoothstep(.02,.71,t)*min(1.,aspect);
  uv.y+=lift;
  z.y+=lift/printBox.w;
  float field=exp(-sq(z.y*1.35)-pow(abs(z.x)*1.32,4.));
  float shade=field*.704+.112;
  result*=1.-shade*smoothstep(-.25,-.022,t)*rest;
  float width=1.-.043*burn-.011*pulse+.012*smoothstep(.35,2.93,t);
  vec2 p=c+(uv-c)*width;
  p+=vec2(.044,-.023)*(grain.rg-.5)*smoothstep(2.3,3.13,t);
  vec3 m=plate(p,.0);
  vec3 near=plate(p,2.14);
  vec3 mid=plate(p,4.08);
  vec3 far=plate(p,5.72);
  vec2 axis=pixel*vec2(.42,1.81);
  vec3 lp=plate(p-axis,0.),rp=plate(p+axis,0.);
  float b=(rp.g-lp.g)*.53;
  float ink=stop01(m.r+m.g);
  float border=stop01(near.g-m.g);
  float narrowLight=exp(-abs(uv.y-lead)*canvasPixels.y*.13);
  float dy=(p.y-baselines.y)/baselines.z;
  float grade=.969-.148*dy;
  float streak=exp(-sq((dy+.26+.15*z.x-.72*pulse)*14.));
  float fleck=smoothstep(.72,.96,scuff+.16*grain.r+.06*grain.g);
  vec3 silver=mix(vec3(.65,.80,.94),vec3(1.,1.,1.),stop01(.62-dy*.76));
  silver*=grade+.07*fray+.045*(fine-.5)-.37*fleck+.077*streak+b;
  silver=mix(silver,vec3(.95,.98,1.),m.r*.91);
  vec3 electric=vec3(.37,.72,1.);
  float bloom=near.g*.066+mid.g*.13+far.g*.215+far.r*.34+mid.r*.11;
  float entryGlow=smoothstep(-.17,-.025,t)*rest;
  float contact=pow(abs(z.x),1.3);
  result+=electric*(bloom+border*.32)*(.319+1.01*pulse)*entryGlow;
  result+=vec3(.44,.68,1.)*field*(.032*pulse+.024*hit);
  float fork=stop01(m.b*1.5+near.b*.8);
  float charge=smoothstep(-.31,-.08,t)*(1.-smoothstep(.19,1.79,t));
  // The faint leader races across the horizon. A single stroke
  // energises the entire path when it reaches the words.
  float gate=smoothstep(-.169,-.078,t+.331*contact);
  result+=electric*(.64+1.13*pulse)*(fork+near.b*.51+mid.b*.54)*charge*gate;
  result+=electric*narrowLight*.095*(.41+pulse)*gate*charge*(1.-m.r);
  float echo=exp(-abs(uv.y-lead)*28.)*pre*gate*.275;
  result+=electric*(echo+field*pulse*.01);
  float blur=0.;
  if(burn>.01){
    for(int i=1;i<=6;i++){
      blur+=halo(c+(p-c)*(1.-(float(i)-fine)*burn*.018),2.72)*.054;
    }
  }
  result+=electric*blur*attack;
  result=mix(result,silver+vec3(.125,.186,.22)*pulse,ink*attack*erosion);
  return result;
}
