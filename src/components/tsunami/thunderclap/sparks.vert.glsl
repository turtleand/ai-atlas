attribute vec4 spark;
uniform float clockAge;
uniform vec4 printBox;
uniform vec2 canvasPixels;
uniform sampler2D inkMap;
varying vec2 point;
varying vec3 shine;

void main(){
  point=position.xy;
  float t=clockAge;
  float a=canvasPixels.x/canvasPixels.y;
  vec2 base=printBox.xy+(spark.xy-.5)*printBox.zw*1.06;
  vec3 m=textureLod(inkMap,vec2(base.x,1.-base.y),.3).rgb;
  float grain=dot(m,vec3(.56,.98,.6));
  float birth=.06+spark.z*spark.z*1.96-.16;
  float age=t-birth;
  float life=.98*(.37+.75*spark.w);
  float alive=clamp(age/life,0.,1.);
  float theta=6.283185307*fract(spark.w*311.2);
  vec2 initial=vec2(cos(theta),sin(theta))*.163*(1.-.47*spark.z);
  vec2 wind=vec2(-.127,.14);
  vec2 gravity=vec2(.0,.19);
  vec2 speed=initial+wind+gravity*age;
  vec2 pos=base+(wind*age+initial*age+gravity*.5*age*age)*vec2(1./a,1.);
  pos.y-=.05*smoothstep(.02,.71,birth)*min(1.,a);
  float vig=grain*smoothstep(0.,.097,alive)*(1.-smoothstep(.18,1.,alive));
  vig*=smoothstep(.23,.77,spark.w);
  vig*=1.-smoothstep(2.5,3.15,t);
  float radius=(.63+spark.w*spark.w*1.63)*clamp(canvasPixels.y/1320.,.6,1.8);
  shine=vec3(.57,1.17,2.05)*vig*(.68+.32*sin(t*12.+spark.x*214.));
  vec2 tangent=normalize(speed+vec2(1e-5));
  vec2 norm=vec2(-tangent.y,tangent.x);
  float run=radius+length(speed)*canvasPixels.y*.022;
  pos+=(tangent*point.x*run+norm*point.y*radius)/canvasPixels;
  gl_Position=vig>.002?vec4(pos.x*2.-1.,1.-pos.y*2.,0.,1.):vec4(2.,2.,2.,1.);
}
