uniform sampler2D uCloud;
uniform sampler2D uAft;
uniform float uOrientation;
uniform sampler2D uNoise;
uniform vec3 uSource;
uniform vec3 uSourceColor;
uniform vec3 uFog;
uniform vec3 uFlashDirection;
uniform float uFlash;
uniform float uTime;
uniform float uGale;
uniform float uUnder;
uniform float uTier;
const float pi=3.14159265359;
float sat(float x){return clamp(x,0.,1.);}
float square(float x){return x*x;}
float positive(float x){return max(0.,x);}
float luminance3(vec3 v){return dot(v,vec3(.2126,.7152,.0722));}
float azimuth(vec3 dir){
  float az=atan(dir.x,-dir.z+.000001)-uOrientation;
  return mod(az+pi,2.*pi)-pi;
}
float hazeAlong(vec3 dir){
  return exp(-max(0.,1.-dot(dir,uSource))*4.);
}
vec3 horizonColor(vec3 d) {
  float sector=azimuth(d)*.567+.530;
  vec2 low=vec2(clamp(sector,.028,.972),.071);
  vec3 clouds=textureLod(uCloud,low,6.35).rgb;
  float fringe=smoothstep(.28,.495,abs(sector-.5));
  return mix(uFog,clouds,(1.-fringe)*.57)+uSourceColor*.013*hazeAlong(d);
}
vec3 radiance(vec3 dir,float bias){
  // The two cylindrical projections overlap in the storm flanks.
  float phi=azimuth(dir);
  float elev=asin(clamp(dir.y,-.99999,.99999));
  float h=max(0.,elev);
  float shift=.019;
  float w=.567;
  float x=phi*w+.530;
  float y=shift+h*w*3.;
  vec2 uv=vec2(clamp(x,.001,.999),clamp(y,.002,.998));
  vec3 color=cloudSample(uCloud,uv,bias).rgb;
  float sides=max(smoothstep(.387,.499,abs(x-.5)),smoothstep(.79,1.,y));
  // A separate leeward bank carries the cloud base through the full orbit.
  // The join in its UVs is hidden deep inside the forward projection.
  float bearing=phi>0.?phi-pi:phi+pi;
  vec2 back=vec2(.5+bearing*.184,.039+min(.944,h*1.22));
  vec3 secondary=textureLod(uAft,back,bias+.075).rgb;
  secondary*=vec3(.038,.074,.13);
  secondary=mix(secondary,uFog*.22,smoothstep(.61,1.24,h));
  color=mix(color,secondary,sides);
  float L=luminance3(color);
  // Extend encoded highlights into the linear lighting range.
  color*=1.24;
  color*=1.+smoothstep(.32,.95,L)*.82;
  float angle=1.-min(dot(dir,uSource),1.);
  float sun=exp(-angle*(4600.));
  float shaft=texture2D(uNoise,dir.xz*vec2(1.68,1.5)+vec2(uTime*.003,0.)).b;
  // The low cloud shelf travels in a layer beneath the light source.
  vec2 scud=dir.xz/(.12+h)*.12+vec2(uTime*.004,-uTime*.006);
  float cloudlet=texture2D(uNoise,scud).b;
  float wrack=smoothstep(.565,.91,cloudlet+.15*texture2D(uNoise,scud*2.9).g);
  color=mix(color,uFog*.21,wrack*(.065+.21*uGale)*smoothstep(.02,.18,h));
  color+=uSourceColor*(1.52*sun+.095*exp(-angle*117.));
  color*=1.18-.29*uGale;
  float rainLayer=(.21+.79*uGale)*smoothstep(.27,.81,shaft);
  float low=exp(-h*24.);
  vec3 air=horizonColor(dir);
  color=mix(color,air,low*(.38+.67*rainLayer));
  float vapour=.012*(shaft-.44);
  color=mix(air,color,smoothstep(-.007,.029,elev+vapour));
  float strike=max(dot(dir,uFlashDirection),0.);
  color+=vec3(.42,.61,.88)*uFlash*(.036+pow(strike,16.)*.28+pow(strike,121.)*.38)*(.32+L*1.8+shaft*.55);
  return color;
}
