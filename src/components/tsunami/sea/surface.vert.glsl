varying vec3 vPoint;
varying vec2 vBase;
varying vec3 vLongNormal;
varying float vCrest;
void main(){
  vec2 base=position.xz;
  vBase=base;
  vec3 p=displaced(base);
  vec2 dx=vec2(.065,0.),dz=dx.yx;
  float east=largeHeight(p.xz+dx),west=largeHeight(p.xz-dx);
  float north=largeHeight(p.xz+dz),south=largeHeight(p.xz-dz);
  vec2 grad=vec2(east-west,north-south)/.13;
  vLongNormal=normalize(vec3(-grad.x,1.,-grad.y));
  float curvature=(4.*largeHeight(p.xz)-east-west-north-south)/.004225;
  vCrest=smoothstep(.03,.38,curvature*.93+max(p.y,0.)*.064);
  vPoint=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
