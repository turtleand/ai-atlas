uniform sampler2D uNoise;
varying vec4 vTint;
varying vec3 vKind;
varying vec3 vStreak;
void main(){
  vec2 uv=gl_PointCoord-.5;
  if(vStreak.z>1.001){
    uv=vec2(dot(uv,vStreak.xy),dot(uv,vec2(-vStreak.y,vStreak.x))*vStreak.z);
  }
  float falloff=1.-smoothstep(.016,.249,dot(uv,uv));
  float smoke=1.;
  if(vKind.x>.5){
    float a=vKind.y*6.2832;
    vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*uv;
    vec3 particle=texture2D(uNoise,q*.27+vec2(vKind.y,.073*vKind.z)).rgb;
    smoke=smoothstep(.33,.88,particle.b+.32*particle.r);
    falloff*=falloff;
  }
  gl_FragColor=vec4(vTint.rgb,vTint.a*falloff*smoke*inversesqrt(vStreak.z));
}
